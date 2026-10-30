const INTERNAL_RETURN_BASE = new URL("https://global-express.invalid");
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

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

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  const header = Array.isArray(value) ? value[0] : value;
  return header?.split(",")[0]?.trim();
}

function getConfiguredHosts(env: NodeJS.ProcessEnv): Set<string> {
  const configuredDomains = [
    ...(env.REPLIT_DOMAINS ?? "").split(/[,\s;]+/),
    env.REPLIT_DEV_DOMAIN ?? "",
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

export function getSafeReturnTo(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    value !== value.trim() ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    CONTROL_CHARACTERS.test(value)
  ) {
    return "/";
  }

  try {
    const target = new URL(value, INTERNAL_RETURN_BASE);
    if (
      target.origin !== INTERNAL_RETURN_BASE.origin ||
      target.pathname.startsWith("//") ||
      target.username ||
      target.password
    ) {
      return "/";
    }

    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return "/";
  }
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
