import * as oidc from "openid-client";
import bcrypt from "bcryptjs";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  GetCurrentAuthUserResponse,
  ExchangeMobileAuthorizationCodeBody,
  ExchangeMobileAuthorizationCodeResponse,
  LogoutMobileSessionResponse,
  LocalLoginBody,
} from "@workspace/api-zod";
import { db, usersTable } from "@workspace/db";
import { eq, or, sql } from "drizzle-orm";
import {
  clearSession,
  getOidcConfig,
  getSessionId,
  createSession,
  deleteSession,
  SESSION_COOKIE,
  SESSION_TTL,
  ISSUER_URL,
  type SessionData,
} from "../lib/auth";
import {
  getTrustedOrigin,
  getPortalCookieDomainForHost,
  getPortalHost,
  getSiblingPortalOrigin,
  getValidatedOidcRedirect,
} from "../lib/auth-redirects";
import { getEffectivePermissions } from "../lib/access-control";

const OIDC_COOKIE_TTL = 10 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;
const localLoginAttempts = new Map<string, { count: number; resetAt: number }>();

const router: IRouter = Router();

function getRequestOrigin(req: Request, res: Response): string | null {
  try {
    return getTrustedOrigin(req.headers);
  } catch {
    res.status(400).json({ error: "Invalid host" });
    return null;
  }
}

function setSessionCookie(res: Response, sid: string, hostname: string) {
  const domain = getPortalCookieDomainForHost(hostname);
  res.cookie(SESSION_COOKIE, sid, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL,
    ...(domain ? { domain } : {}),
  });
}

function setOidcCookie(res: Response, name: string, value: string) {
  res.cookie(name, value, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: OIDC_COOKIE_TTL,
  });
}

async function upsertUser(claims: Record<string, unknown>) {
  const subject = typeof claims.sub === "string" ? claims.sub : "";
  if (!subject) throw new Error("Missing OIDC subject");
  const verifiedEmail = claims.email_verified === true;
  const email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : null;
  const userData = {
    email,
    firstName: (claims.first_name as string) || null,
    lastName: (claims.last_name as string) || null,
    profileImageUrl: (claims.profile_image_url || claims.picture) as
      | string
      | null,
  };

  const [bySubject] = await db.select().from(usersTable)
    .where(eq(usersTable.replitSubject, subject)).limit(1);
  if (bySubject) {
    const [updated] = await db.update(usersTable).set({
      ...userData,
      email: verifiedEmail ? email : bySubject.email,
      role: bySubject.role === "user" ? "operations" : bySubject.role,
      updatedAt: new Date(),
    }).where(eq(usersTable.id, bySubject.id)).returning();
    return updated;
  }

  const [legacySubjectUser] = await db.select().from(usersTable)
    .where(eq(usersTable.id, subject)).limit(1);
  if (legacySubjectUser) {
    const [updated] = await db.update(usersTable).set({
      ...userData,
      email: verifiedEmail ? email : legacySubjectUser.email,
      replitSubject: subject,
      role: legacySubjectUser.role === "user" ? "operations" : legacySubjectUser.role,
      updatedAt: new Date(),
    }).where(eq(usersTable.id, legacySubjectUser.id)).returning();
    return updated;
  }

  if (verifiedEmail && email) {
    const [preProvisionedUser] = await db.select().from(usersTable)
      .where(eq(sql`lower(${usersTable.email})`, email.toLowerCase())).limit(1);
    if (preProvisionedUser) {
      const [linked] = await db.update(usersTable).set({
        ...userData,
        replitSubject: subject,
        role: preProvisionedUser.role === "user" ? "operations" : preProvisionedUser.role,
        updatedAt: new Date(),
      }).where(eq(usersTable.id, preProvisionedUser.id)).returning();
      return linked;
    }
  }

  const [created] = await db.insert(usersTable).values({
    id: subject,
    replitSubject: subject,
    ...userData,
    role: "operations",
  }).returning();
  return created;
}

router.get("/auth/user", async (req: Request, res: Response) => {
  const currentUser = req.isAuthenticated() ? req.user : null;
  const [storedUser] = currentUser
    ? await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.id, currentUser.id))
    : [];
  res.json(
    GetCurrentAuthUserResponse.parse({
      user: currentUser ? { ...currentUser, role: storedUser?.role ?? "operations" } : null,
    }),
  );
});

router.get("/login", async (req: Request, res: Response) => {
  const origin = getRequestOrigin(req, res);
  if (!origin) return;

  const config = await getOidcConfig();
  const callbackUrl = `${origin}/api/callback`;

  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);

  const redirectTo = oidc.buildAuthorizationUrl(config, {
    redirect_uri: callbackUrl,
    scope: "openid email profile offline_access",
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "login consent",
    state,
    nonce,
  });

  setOidcCookie(res, "code_verifier", codeVerifier);
  setOidcCookie(res, "nonce", nonce);
  setOidcCookie(res, "state", state);

  res.redirect(
    getValidatedOidcRedirect(
      redirectTo,
      config.serverMetadata().authorization_endpoint,
    ),
  );
});

// Query params are not validated because the OIDC provider may include
// parameters not expressed in the schema.
router.get("/callback", async (req: Request, res: Response) => {
  const origin = getRequestOrigin(req, res);
  if (!origin) return;

  const config = await getOidcConfig();
  const callbackUrl = `${origin}/api/callback`;

  const codeVerifier = req.cookies?.code_verifier;
  const nonce = req.cookies?.nonce;
  const expectedState = req.cookies?.state;

  if (!codeVerifier || !expectedState) {
    res.redirect("/api/login");
    return;
  }

  const currentUrl = new URL(callbackUrl);
  currentUrl.search = new URL(req.originalUrl, "http://localhost").search;

  let tokens: oidc.TokenEndpointResponse & oidc.TokenEndpointResponseHelpers;
  try {
    tokens = await oidc.authorizationCodeGrant(config, currentUrl, {
      pkceCodeVerifier: codeVerifier,
      expectedNonce: nonce,
      expectedState,
      idTokenExpected: true,
    });
  } catch {
    res.redirect("/api/login");
    return;
  }

  res.clearCookie("code_verifier", { path: "/" });
  res.clearCookie("nonce", { path: "/" });
  res.clearCookie("state", { path: "/" });

  const claims = tokens.claims();
  if (!claims) {
    res.redirect("/api/login");
    return;
  }

  const dbUser = await upsertUser(
    claims as unknown as Record<string, unknown>,
  );
  if (!dbUser || !dbUser.isActive) {
    res.status(403).send("This account is disabled.");
    return;
  }
  const permissions = await getEffectivePermissions(dbUser.id, dbUser.role);

  const now = Math.floor(Date.now() / 1000);
  const sessionData: SessionData = {
    user: {
      id: dbUser.id,
      email: dbUser.email,
      firstName: dbUser.firstName,
      lastName: dbUser.lastName,
      profileImageUrl: dbUser.profileImageUrl,
      role: dbUser.role,
      permissions,
    },
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: tokens.expiresIn() ? now + tokens.expiresIn()! : claims.exp,
  };

  const sid = await createSession(sessionData);
  setSessionCookie(res, sid, new URL(origin).hostname);
  const currentPortal = getPortalHost(new URL(origin).hostname);
  const landingPortal = dbUser.role === "driver" ? "drivers" : "app";
  const landingOrigin = getSiblingPortalOrigin(landingPortal, origin);
  if (landingOrigin && currentPortal && currentPortal !== landingPortal) {
    res.redirect(303, `${landingOrigin}/`);
  } else {
    res.redirect(303, "/");
  }
});

router.get("/logout", async (req: Request, res: Response) => {
  const origin = getRequestOrigin(req, res);
  if (!origin) return;

  const config = await getOidcConfig();

  const sid = getSessionId(req);
  await clearSession(res, sid, req);

  const endSessionUrl = oidc.buildEndSessionUrl(config, {
    client_id: process.env.REPL_ID!,
    post_logout_redirect_uri: origin,
  });

  res.redirect(
    getValidatedOidcRedirect(
      endSessionUrl,
      config.serverMetadata().end_session_endpoint,
    ),
  );
});

router.post(
  "/mobile-auth/token-exchange",
  async (req: Request, res: Response) => {
    const parsed = ExchangeMobileAuthorizationCodeBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Missing or invalid required parameters" });
      return;
    }

    const { code, code_verifier, redirect_uri, state, nonce } = parsed.data;

    try {
      const config = await getOidcConfig();

      const callbackUrl = new URL(redirect_uri);
      callbackUrl.searchParams.set("code", code);
      callbackUrl.searchParams.set("state", state);
      callbackUrl.searchParams.set("iss", ISSUER_URL);

      const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
        pkceCodeVerifier: code_verifier,
        expectedNonce: nonce ?? undefined,
        expectedState: state,
        idTokenExpected: true,
      });

      const claims = tokens.claims();
      if (!claims) {
        res.status(401).json({ error: "No claims in ID token" });
        return;
      }

      const dbUser = await upsertUser(
        claims as unknown as Record<string, unknown>,
      );

      const now = Math.floor(Date.now() / 1000);
      const sessionData: SessionData = {
        user: {
          id: dbUser.id,
          email: dbUser.email,
          firstName: dbUser.firstName,
          lastName: dbUser.lastName,
          profileImageUrl: dbUser.profileImageUrl,
          role: dbUser.role,
          permissions: await getEffectivePermissions(dbUser.id, dbUser.role),
        },
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expires_at: tokens.expiresIn() ? now + tokens.expiresIn()! : claims.exp,
      };

      const sid = await createSession(sessionData);
      res.json(ExchangeMobileAuthorizationCodeResponse.parse({ token: sid }));
    } catch (err) {
      req.log.error({ err }, "Mobile token exchange error");
      res.status(500).json({ error: "Token exchange failed" });
    }
  },
);

router.post("/mobile-auth/logout", async (req: Request, res: Response) => {
  const sid = getSessionId(req);
  if (sid) {
    await deleteSession(sid);
  }
  res.json(LogoutMobileSessionResponse.parse({ success: true }));
});

router.post("/auth/local/login", async (req: Request, res: Response) => {
  const origin = getRequestOrigin(req, res);
  if (!origin) return;
  const remoteKey = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const currentLimit = localLoginAttempts.get(remoteKey);
  if (currentLimit && currentLimit.resetAt > now && currentLimit.count >= LOGIN_MAX_ATTEMPTS) {
    res.setHeader("Retry-After", String(Math.ceil((currentLimit.resetAt - now) / 1000)));
    res.status(429).json({ error: "Too many login attempts. Try again later." });
    return;
  }
  if (!currentLimit || currentLimit.resetAt <= now) {
    localLoginAttempts.set(remoteKey, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    currentLimit.count += 1;
  }
  if (localLoginAttempts.size > 5000) {
    for (const [key, value] of localLoginAttempts) {
      if (value.resetAt <= now) localLoginAttempts.delete(key);
    }
  }

  const parsed = LocalLoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "بيانات غير صالحة" });
    return;
  }

  const { identifier, password } = parsed.data;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(or(
      eq(usersTable.username, identifier),
      eq(sql`lower(${usersTable.email})`, identifier.toLowerCase()),
    ))
    .limit(1);

  if (!user?.passwordHash || !user.isActive) {
    res.status(401).json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة" });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة" });
    return;
  }
  localLoginAttempts.delete(remoteKey);
  const role = user.role === "user" ? "operations" : user.role;
  const permissions = await getEffectivePermissions(user.id, role);

  const sessionData: SessionData = {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName ?? user.username,
      lastName: user.lastName,
      profileImageUrl: user.profileImageUrl,
      role,
      permissions,
    },
    access_token: user.id,
  };

  const sid = await createSession(sessionData);
  setSessionCookie(res, sid, new URL(origin).hostname);
  res.json({ user: sessionData.user });
});

export default router;
