import {
  getPortalHost,
  isTrustedWebOrigin,
  type PortalName,
} from "./auth-redirects";

function isWithinPath(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

function normalizeApiPath(path: string): string {
  const withoutApiPrefix = path.startsWith("/api/") ? path.slice(4) : path;
  return withoutApiPrefix.replace(/\/+$/, "") || "/";
}

export function getApiRequestPortal(
  hostname: string,
  path: string,
  env: NodeJS.ProcessEnv = process.env,
): PortalName {
  const hostPortal = getPortalHost(hostname, env);
  if (hostPortal) return hostPortal;

  const normalizedPath = normalizeApiPath(path);
  if (isWithinPath(normalizedPath, "/customer-portal")) return "customers";
  if (isWithinPath(normalizedPath, "/driver")) return "drivers";
  return "app";
}

export function isPortalApiPathAllowed(
  portal: PortalName | null,
  path: string,
): boolean {
  const normalizedPath = normalizeApiPath(path);
  const isAuth = normalizedPath === "/login"
    || normalizedPath === "/callback"
    || normalizedPath === "/logout"
    || isWithinPath(normalizedPath, "/auth")
    || isWithinPath(normalizedPath, "/mobile-auth");
  const isDriverAssignment = normalizedPath === "/driver/assignments"
    || normalizedPath === "/driver/eligible-users";

  if (normalizedPath === "/healthz") return true;
  if (portal === null) return false;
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
  requestPath?: string,
): boolean {
  const hostPortal = getPortalHost(hostname, env);
  if (hostPortal === "customers") return false;
  if (
    hostPortal === null
    && requestPath
    && isWithinPath(normalizeApiPath(requestPath), "/customer-portal")
  ) return false;
  return true;
}
