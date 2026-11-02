import {
  getPortalHost,
  isTrustedWebOrigin,
  type PortalName,
} from "./auth-redirects";

function isWithinPath(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

export function isPortalApiPathAllowed(
  portal: PortalName | null,
  path: string,
): boolean {
  const normalizedPath = path.replace(/\/+$/, "") || "/";
  const isAuth = normalizedPath === "/login"
    || normalizedPath === "/callback"
    || normalizedPath === "/logout"
    || isWithinPath(normalizedPath, "/auth")
    || isWithinPath(normalizedPath, "/mobile-auth");
  const isDriverAssignment = normalizedPath === "/driver/assignments"
    || normalizedPath === "/driver/eligible-users";

  if (portal === null || normalizedPath === "/healthz") return true;
  if (portal === "customers") {
    return isWithinPath(normalizedPath, "/customer-portal");
  }
  if (isAuth) return true;
  if (portal === "drivers") {
    return isWithinPath(normalizedPath, "/driver");
  }
  return !isWithinPath(normalizedPath, "/customer-portal")
    && (!isWithinPath(normalizedPath, "/driver") || isDriverAssignment);
}

export function shouldRejectUntrustedUnsafeApiRequest(
  method: string,
  path: string,
  origin: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const hasUnsafeMethod = ["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase());
  return path.startsWith("/api/")
    && hasUnsafeMethod
    && Boolean(origin)
    && !isTrustedWebOrigin(origin!, env);
}

export function shouldUseStaffSession(
  hostname: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return getPortalHost(hostname, env) !== "customers";
}
