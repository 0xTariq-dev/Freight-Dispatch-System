import * as oidc from "openid-client";
import { type Request, type Response, type NextFunction } from "express";
import type { AuthUser } from "@workspace/api-zod";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  clearSession,
  getOidcConfig,
  getSessionId,
  getSession,
  updateSession,
  type SessionData,
} from "../lib/auth";
import { getEffectivePermissions } from "../lib/access-control";
import { getTrustedOrigin } from "../lib/auth-redirects";
import { shouldUseStaffSession } from "../lib/portal-security";

declare global {
  namespace Express {
    interface User extends AuthUser {}

    interface Request {
      isAuthenticated(): this is AuthedRequest;

      user?: User | undefined;
    }

    export interface AuthedRequest {
      user: User;
    }
  }
}

async function refreshIfExpired(
  sid: string,
  session: SessionData,
): Promise<SessionData | null> {
  const now = Math.floor(Date.now() / 1000);
  if (!session.expires_at || now <= session.expires_at) return session;

  if (!session.refresh_token) return null;

  try {
    const config = await getOidcConfig();
    const tokens = await oidc.refreshTokenGrant(
      config,
      session.refresh_token,
    );
    session.access_token = tokens.access_token;
    session.refresh_token = tokens.refresh_token ?? session.refresh_token;
    session.expires_at = tokens.expiresIn()
      ? now + tokens.expiresIn()!
      : session.expires_at;
    await updateSession(sid, session);
    return session;
  } catch {
    return null;
  }
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  req.isAuthenticated = function (this: Request) {
    return this.user != null;
  } as Request["isAuthenticated"];

  try {
    const hostname = new URL(getTrustedOrigin(req.headers)).hostname;
    if (!shouldUseStaffSession(hostname, process.env, req.path)) {
      next();
      return;
    }
  } catch {
    // The downstream route/auth checks report untrusted hosts.
  }

  const sid = getSessionId(req);
  if (!sid) {
    next();
    return;
  }

  const session = await getSession(sid);
  if (!session?.user?.id) {
    await clearSession(res, sid, req);
    next();
    return;
  }

  const refreshed = await refreshIfExpired(sid, session);
  if (!refreshed) {
    await clearSession(res, sid, req);
    next();
    return;
  }

  const [storedUser] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, refreshed.user.id))
    .limit(1);
  if (!storedUser || !storedUser.isActive) {
    await clearSession(res, sid, req);
    next();
    return;
  }
  const role = storedUser.role === "user" ? "operations" : storedUser.role;
  const permissions = await getEffectivePermissions(storedUser.id, role);
  refreshed.user = {
    ...refreshed.user,
    id: storedUser.id,
    email: storedUser.email,
    firstName: storedUser.firstName,
    lastName: storedUser.lastName,
    profileImageUrl: storedUser.profileImageUrl,
    role,
    permissions,
  };
  req.user = refreshed.user;
  next();
}
