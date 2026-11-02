import assert from "node:assert/strict";
import http from "node:http";
import { after, before, test } from "node:test";
import express, { type Request } from "express";
import {
  getPortalCookieDomainForHost,
  getPortalHost,
  getTrustedOrigin,
  isTrustedWebOrigin,
} from "../src/lib/auth-redirects";
import {
  CUSTOMER_PORTAL_COOKIE,
  getCustomerPortalCookieOptions,
} from "../src/lib/customer-portal-session";
import {
  isPortalApiPathAllowed,
  shouldRejectUntrustedUnsafeApiRequest,
  shouldUseStaffSession,
} from "../src/lib/portal-security";

const testEnv: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  PORTAL_ROOT_DOMAIN: "example.test",
  REPLIT_DOMAINS: "app.example.test,drivers.example.test,customers.example.test",
};

Object.assign(process.env, testEnv);

const { default: app } = await import("../src/app");
const { default: router } = await import("../src/routes");
let server: http.Server;
let roleProbeServer: http.Server;
let port: number;
let roleProbePort: number;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  const roleProbeApp = express();
  roleProbeApp.use((req, _res, next) => {
    const role = req.get("x-test-role");
    const typedRequest = req as Request & {
      user?: { id: string; role: string; permissions: Record<string, string[]> };
      isAuthenticated(): boolean;
    };
    if (role && role !== "guest") {
      typedRequest.user = {
        id: `test-${role}`,
        role,
        permissions: {},
      };
    }
    typedRequest.isAuthenticated = function () {
      return this.user != null;
    };
    next();
  });
  roleProbeApp.use(router);
  roleProbeServer = roleProbeApp.listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    let ready = 0;
    const finish = () => {
      ready += 1;
      if (ready === 2) resolve();
    };
    server.once("error", reject);
    roleProbeServer.once("error", reject);
    server.once("listening", finish);
    roleProbeServer.once("listening", finish);
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  port = address.port;
  const roleProbeAddress = roleProbeServer.address();
  assert.ok(roleProbeAddress && typeof roleProbeAddress !== "string");
  roleProbePort = roleProbeAddress.port;
});

after(async () => {
  await Promise.all([server, roleProbeServer].map((listener) => new Promise<void>((resolve, reject) => {
    listener.close((error) => error ? reject(error) : resolve());
  })));
});

function request(
  host: string,
  path: string,
  options: { method?: string; origin?: string; cookie?: string; roleProbe?: boolean; role?: string } = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: "127.0.0.1",
      port: options.roleProbe ? roleProbePort : port,
      method: options.method ?? "GET",
      path,
      headers: {
        host,
        ...(options.origin ? { origin: options.origin } : {}),
        ...(options.cookie ? { cookie: options.cookie } : {}),
        ...(options.role ? { "x-test-role": options.role } : {}),
      },
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => resolve({
        status: res.statusCode ?? 0,
        headers: res.headers,
        body: Buffer.concat(chunks).toString("utf8"),
      }));
    });
    req.on("error", reject);
    req.end();
  });
}

test("host selection accepts only configured portal hosts and derives safe origins", () => {
  assert.equal(getPortalHost("app.example.test", testEnv), "app");
  assert.equal(getPortalHost("drivers.example.test", testEnv), "drivers");
  assert.equal(getPortalHost("customers.example.test", testEnv), "customers");
  assert.equal(getPortalHost("app.attacker.example.test", testEnv), null);
  assert.equal(getTrustedOrigin({ host: "customers.example.test" }, testEnv), "https://customers.example.test");
  assert.throws(() => getTrustedOrigin({ host: "attacker.test" }, testEnv), /not an allowed application domain/);
});

test("API allowlists isolate staff, driver, and customer routes", () => {
  const allowed: Array<[ "app" | "drivers" | "customers", string ]> = [
    ["app", "/clients"],
    ["app", "/driver/assignments"],
    ["app", "/driver/eligible-users"],
    ["drivers", "/driver/workspace"],
    ["drivers", "/driver/shipments/15/milestones"],
    ["drivers", "/auth/user"],
    ["customers", "/customer-portal/me"],
    ["customers", "/customer-portal/auth/login"],
  ];
  for (const [portal, path] of allowed) {
    assert.equal(isPortalApiPathAllowed(portal, path), true, `${portal} should allow ${path}`);
  }

  const denied: Array<[ "app" | "drivers" | "customers", string ]> = [
    ["app", "/customer-portal/me"],
    ["app", "/driver/workspace"],
    ["drivers", "/clients"],
    ["drivers", "/customer-portal/me"],
    ["customers", "/clients"],
    ["customers", "/driver/workspace"],
    ["customers", "/auth/user"],
    ["customers", "/customer-portal-evil/me"],
  ];
  for (const [portal, path] of denied) {
    assert.equal(isPortalApiPathAllowed(portal, path), false, `${portal} should reject ${path}`);
  }
  for (const portal of ["app", "drivers", "customers"] as const) {
    assert.equal(isPortalApiPathAllowed(portal, "/healthz"), true);
  }
});

test("staff cookie sharing is limited to app and driver; customer auth uses a separate cookie", () => {
  assert.equal(getPortalCookieDomainForHost("app.example.test", testEnv), ".example.test");
  assert.equal(getPortalCookieDomainForHost("drivers.example.test", testEnv), ".example.test");
  assert.equal(getPortalCookieDomainForHost("customers.example.test", testEnv), undefined);
  assert.equal(shouldUseStaffSession("app.example.test", testEnv), true);
  assert.equal(shouldUseStaffSession("drivers.example.test", testEnv), true);
  assert.equal(shouldUseStaffSession("customers.example.test", testEnv), false);

  assert.equal(CUSTOMER_PORTAL_COOKIE, "global_express_customer_session");
  const customerCookie = getCustomerPortalCookieOptions(new Date(0), {
    NODE_ENV: "production",
  });
  assert.equal(customerCookie.path, "/api/customer-portal");
  assert.equal(customerCookie.httpOnly, true);
  assert.equal(customerCookie.secure, true);
  assert.equal("domain" in customerCookie, false);
});

test("unsafe cross-origin writes are rejected and trusted writes are preserved", async () => {
  assert.equal(shouldRejectUntrustedUnsafeApiRequest(
    "POST", "/api/customer-portal/auth/logout", "https://evil.test", testEnv,
  ), true);
  assert.equal(shouldRejectUntrustedUnsafeApiRequest(
    "GET", "/api/customer-portal/me", "https://evil.test", testEnv,
  ), false);
  assert.equal(isTrustedWebOrigin("https://customers.example.test", testEnv), true);
  assert.equal(isTrustedWebOrigin("https://app.example.test.evil.test", testEnv), false);

  const rejected = await request("customers.example.test", "/api/customer-portal/auth/logout", {
    method: "POST",
    origin: "https://evil.test",
  });
  assert.equal(rejected.status, 403);
  assert.match(rejected.body, /Untrusted request origin/);

  const accepted = await request("customers.example.test", "/api/customer-portal/auth/logout", {
    method: "POST",
    origin: "https://customers.example.test",
  });
  assert.equal(accepted.status, 200);
  assert.match(accepted.headers["set-cookie"]?.[0] ?? "", /global_express_customer_session/);
});

test("actual API host boundary rejects cross-portal and unknown-host access", async () => {
  const checks: Array<[string, string, number]> = [
    ["app.example.test", "/api/clients", 401],
    ["drivers.example.test", "/api/clients", 403],
    ["customers.example.test", "/api/clients", 403],
    ["app.example.test", "/api/driver/workspace", 403],
    ["drivers.example.test", "/api/driver/workspace", 401],
    ["customers.example.test", "/api/driver/workspace", 403],
    ["app.example.test", "/api/customer-portal/me", 403],
    ["drivers.example.test", "/api/customer-portal/me", 403],
    ["customers.example.test", "/api/customer-portal/me", 401],
    ["customers.example.test", "/api/auth/user", 403],
    ["drivers.example.test", "/api/auth/user", 200],
  ];
  for (const [host, path, expectedStatus] of checks) {
    const response = await request(host, path);
    assert.equal(response.status, expectedStatus, `${host} ${path}`);
  }

  const customerWithOnlyStaffCookie = await request(
    "customers.example.test",
    "/api/customer-portal/me",
    { cookie: "sid=staff-session-cookie" },
  );
  assert.equal(customerWithOnlyStaffCookie.status, 401);

  const unknownHost = await request("attacker.test", "/api/healthz");
  assert.equal(unknownHost.status, 400);
  const customerHealth = await request("customers.example.test", "/api/healthz");
  assert.equal(customerHealth.status, 200);
});

test("API role guards reject staff and drivers from each other's protected routes", async () => {
  const roleChecks: Array<[string, string, string, number]> = [
    ["/admin/__authorization_probe", "guest", "guest", 401],
    ["/admin/__authorization_probe", "operations", "operations", 403],
    ["/admin/__authorization_probe", "admin", "admin", 404],
    ["/driver/__authorization_probe", "operations", "operations", 403],
    ["/driver/__authorization_probe", "driver", "driver", 404],
    ["/driver/__authorization_probe", "admin", "admin", 404],
  ];
  for (const [path, role, label, expectedStatus] of roleChecks) {
    const response = await request("app.example.test", path, {
      roleProbe: true,
      ...(label === "guest" ? {} : { role }),
    });
    assert.equal(response.status, expectedStatus, `${role} ${path}`);
  }
});
