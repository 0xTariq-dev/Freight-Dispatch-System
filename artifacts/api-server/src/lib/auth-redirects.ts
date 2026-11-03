const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

export type PortalName = "app" | "drivers" | "customers";
export const STAFF_SESSION_COOKIE_PATH = "/api";

function parseHost(value: string): URL | null {
  const candidate = value.trim();
  if (!candidate || CONTROL_CHARACTERS.test(candidate)) return null;

  try {
    const url = new URL(candidate.includes("://") ? candidate : `https://${candidate}`);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function getPortalRootDomain(env: NodeJS.ProcessEnv): string | null {
  const configured = env.PORTAL_ROOT_DOMAIN?.trim();
  if (!configured) return null;
  const parsed = parseHost(configured);
  if (!parsed || parsed.port || parsed.hostname.includes(":") || parsed.hostname.split(".").length < 2) {
    throw new Error("PORTAL_ROOT_DOMAIN must be a registrable root domain without a scheme or port");
  }
  return parsed.hostname.toLowerCase();
}

export function getPortalCookieDomain(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const rootDomain = getPortalRootDomain(env);
  return rootDomain ? `.${rootDomain}` : undefined;
}

export function getPortalCookieDomainForHost(
  hostname: string,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const portal = getPortalHost(hostname, env);
  return portal === "app" || portal === "drivers"
    ? getPortalCookieDomain(env)
    : undefined;
}

export function getPortalHost(
  hostname: string,
  env: NodeJS.ProcessEnv = process.env,
): PortalName | null {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!getConfiguredHosts(env).has(host)) return null;
  const portal = host.split(".")[0];
  return portal === "app" || portal === "drivers" || portal === "customers"
    ? portal
    : null;
}

export function getPortalOrigin(
  portal: PortalName,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const rootDomain = getPortalRootDomain(env);
  return rootDomain ? `https://${portal}.${rootDomain}` : null;
}

export function getOidcCallbackUrl(origin: string): string {
  return new URL("/api/callback", origin).href;
}

export function getRoleLandingPortal(role: string): PortalName {
  return role === "driver" ? "drivers" : "app";
}

export function getRoleLandingPath(
  role: string,
  hostname: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (getPortalHost(hostname, env) !== null) return "/";
  return role === "driver" ? "/driver" : "/";
}

export function getStaffSessionCookieOptions(
  hostname: string,
  maxAge: number,
  env: NodeJS.ProcessEnv = process.env,
) {
  const domain = getPortalCookieDomainForHost(hostname, env);
  return {
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    path: STAFF_SESSION_COOKIE_PATH,
    maxAge,
    ...(domain ? { domain } : {}),
  };
}

export function getSiblingPortalOrigin(
  portal: PortalName,
  currentOrigin: string,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const current = parseHost(currentOrigin);
  if (!current || current.protocol !== "https:") return null;
  if (getPortalHost(current.hostname, env) === null) return null;

  const configuredOrigin = getPortalOrigin(portal, env);
  if (configuredOrigin) return configuredOrigin;

  const labels = current.hostname.toLowerCase().split(".");
  if (!["app", "drivers", "customers"].includes(labels[0] ?? "")) return null;
  labels[0] = portal;
  const candidate = `https://${labels.join(".")}${current.port ? `:${current.port}` : ""}`;
  try {
    return getTrustedOrigin({ host: new URL(candidate).host }, env) === candidate
      ? candidate
      : null;
  } catch {
    return null;
  }
}

function getPortalHosts(env: NodeJS.ProcessEnv): string[] {
  const rootDomain = getPortalRootDomain(env);
  return rootDomain
    ? (["app", "drivers", "customers"] as const).map((portal) => `${portal}.${rootDomain}`)
    : [];
}

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  const header = Array.isArray(value) ? value[0] : value;
  return header?.split(",")[0]?.trim();
}

function getConfiguredHosts(env: NodeJS.ProcessEnv): Set<string> {
  const configuredDomains = [
    ...(env.REPLIT_DOMAINS ?? "").split(/[,\s;]+/),
    env.REPLIT_DEV_DOMAIN ?? "",
    ...getPortalHosts(env),
  ];

  return new Set(
    configuredDomains
      .map((domain) => parseHost(domain)?.host.toLowerCase())
      .filter((host): host is string => Boolean(host)),
  );
}

export function getTrustedOrigin(
  headers: {
    host?: string | string[];
    "x-forwarded-host"?: string | string[];
  },
  env: NodeJS.ProcessEnv = process.env,
): string {
  const allowedHosts = getConfiguredHosts(env);
  const candidates = [
    firstHeaderValue(headers["x-forwarded-host"]),
    firstHeaderValue(headers.host),
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    const url = parseHost(candidate);
    if (!url) continue;

    const host = url.host.toLowerCase();
    if (allowedHosts.has(host)) return `https://${host}`;

    if (
      env.NODE_ENV !== "production" &&
      LOCAL_HOSTNAMES.has(url.hostname.toLowerCase())
    ) {
      return `http://${host}`;
    }
  }

  throw new Error("Request host is not an allowed application domain");
}

export function isTrustedWebOrigin(
  value: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const parsed = parseHost(value);
  if (!parsed || parsed.origin !== value || parsed.username || parsed.password) return false;
  if (
    env.NODE_ENV !== "production" &&
    parsed.protocol === "http:" &&
    LOCAL_HOSTNAMES.has(parsed.hostname.toLowerCase())
  ) return true;
  const trustedHosts = getConfiguredHosts(env);
  if (!trustedHosts.has(parsed.host.toLowerCase())) return false;
  if (parsed.protocol === "https:") return true;
  return env.NODE_ENV !== "production" && parsed.protocol === "http:"
    && LOCAL_HOSTNAMES.has(parsed.hostname.toLowerCase());
}

export function getValidatedOidcRedirect(
  target: URL,
  expectedEndpoint: string | undefined,
): string {
  if (!expectedEndpoint) {
    throw new Error("OIDC provider did not advertise the expected endpoint");
  }

  const endpoint = new URL(expectedEndpoint);
  if (
    endpoint.protocol !== "https:" ||
    endpoint.username ||
    endpoint.password ||
    endpoint.hash ||
    target.protocol !== endpoint.protocol ||
    target.origin !== endpoint.origin ||
    target.pathname !== endpoint.pathname ||
    target.username ||
    target.password ||
    target.hash
  ) {
    throw new Error("OIDC redirect did not match the provider endpoint");
  }

  return target.href;
}
