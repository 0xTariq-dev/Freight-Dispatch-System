import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import http from "node:http";
import { after, before, test } from "node:test";
import express, { type Request } from "express";
import {
  auditEventsTable,
  clientsTable,
  customerPortalAccountsTable,
  customerPortalClientLinksTable,
  customerPortalSessionsTable,
  customerShipmentRequestsTable,
  db,
  deliveriesTable,
  deliveryFailuresTable,
  deliveryMilestonesTable,
  deliveryProofsTable,
  itemsTable,
  receiptsTable,
  usersTable,
} from "@workspace/db";
import { and, eq } from "drizzle-orm";
import {
  getOidcCallbackUrl,
  getPortalCookieDomainForHost,
  getPortalHost,
  getRoleLandingPath,
  getPortalOrigin,
  getRoleLandingPortal,
  getSiblingPortalOrigin,
  getStaffSessionCookieOptions,
  STAFF_SESSION_COOKIE_PATH,
  getTrustedOrigin,
  isTrustedWebOrigin,
  getValidatedOidcRedirect,
} from "../src/lib/auth-redirects";
import {
  CUSTOMER_PORTAL_COOKIE,
  getCustomerPortalCookieOptions,
} from "../src/lib/customer-portal-session";
import {
  getApiRequestPortal,
  isPortalApiPathAllowed,
  shouldRejectUntrustedUnsafeApiRequest,
  shouldUseStaffSession,
} from "../src/lib/portal-security";

const testEnv: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  PORTAL_ROOT_DOMAIN: "example.test",
  REPLIT_DOMAINS: "global-express.replit.app,app.example.test,drivers.example.test,customers.example.test",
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
        id: req.get("x-test-user-id") ?? `test-${role}`,
        role,
        permissions: {},
      };
    }
    typedRequest.isAuthenticated = function () {
      return this.user != null;
    };
    next();
  });
  roleProbeApp.use(express.json());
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
  options: {
    method?: string;
    origin?: string;
    cookie?: string;
    roleProbe?: boolean;
    role?: string;
    userId?: string;
    body?: unknown;
  } = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const body = options.body === undefined ? undefined : JSON.stringify(options.body);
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
        ...(options.userId ? { "x-test-user-id": options.userId } : {}),
        ...(body ? { "content-type": "application/json", "content-length": Buffer.byteLength(body) } : {}),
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
    req.end(body);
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

test("selected production root derives the three portal origins and shared cookie scope", () => {
  const productionEnv: NodeJS.ProcessEnv = {
    NODE_ENV: "production",
    PORTAL_ROOT_DOMAIN: "globalship.qd.je",
  };

  for (const portal of ["app", "drivers", "customers"] as const) {
    const host = `${portal}.globalship.qd.je`;
    const origin = `https://${host}`;
    assert.equal(getPortalHost(host, productionEnv), portal);
    assert.equal(getTrustedOrigin({ host }, productionEnv), origin);
    assert.equal(getPortalOrigin(portal, productionEnv), origin);
    assert.equal(getOidcCallbackUrl(origin), `${origin}/api/callback`);
    assert.equal(isTrustedWebOrigin(origin, productionEnv), true);
  }

  assert.equal(
    getPortalCookieDomainForHost("app.globalship.qd.je", productionEnv),
    ".globalship.qd.je",
  );
  assert.equal(
    getPortalCookieDomainForHost("drivers.globalship.qd.je", productionEnv),
    ".globalship.qd.je",
  );
  assert.equal(
    getPortalCookieDomainForHost("customers.globalship.qd.je", productionEnv),
    undefined,
  );
  assert.equal(
    getSiblingPortalOrigin(
      "drivers",
      "https://app.globalship.qd.je",
      productionEnv,
    ),
    "https://drivers.globalship.qd.je",
  );
});

test("OIDC callbacks and role landing stay on the expected portal origins", () => {
  for (const portal of ["app", "drivers", "customers"] as const) {
    const origin = getTrustedOrigin({ host: `${portal}.example.test` }, testEnv);
    assert.equal(
      getOidcCallbackUrl(origin),
      `https://${portal}.example.test/api/callback`,
    );
  }

  const localOrigin = getTrustedOrigin({ host: "localhost:5000" }, testEnv);
  assert.equal(getOidcCallbackUrl(localOrigin), "http://localhost:5000/api/callback");

  assert.equal(getRoleLandingPortal("driver"), "drivers");
  assert.equal(
    getOidcCallbackUrl(getTrustedOrigin({ host: "global-express.replit.app" }, testEnv)),
    "https://global-express.replit.app/api/callback",
  );
  assert.equal(getRoleLandingPath("driver", "global-express.replit.app", testEnv), "/driver");
  assert.equal(getRoleLandingPath("operations", "global-express.replit.app", testEnv), "/");
  assert.equal(getRoleLandingPath("driver", "drivers.example.test", testEnv), "/");
  for (const role of ["admin", "operations", "custom_staff"]) {
    assert.equal(getRoleLandingPortal(role), "app");
  }

  assert.equal(
    getSiblingPortalOrigin("drivers", "https://app.example.test", testEnv),
    "https://drivers.example.test",
  );
  assert.equal(
    getSiblingPortalOrigin("app", "https://drivers.example.test", testEnv),
    "https://app.example.test",
  );
  assert.equal(
    getSiblingPortalOrigin("drivers", "https://global-express.replit.app", testEnv),
    null,
  );
});

test("OIDC authorization redirects remain bound to the advertised endpoint", () => {
  const redirect = new URL("https://issuer.example/authorize?client_id=app");
  assert.equal(
    getValidatedOidcRedirect(redirect, "https://issuer.example/authorize"),
    redirect.href,
  );
  assert.throws(
    () => getValidatedOidcRedirect(redirect, "https://attacker.example/authorize"),
    /did not match the provider endpoint/,
  );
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
  assert.equal(isPortalApiPathAllowed(null, "/healthz"), true);
  assert.equal(isPortalApiPathAllowed(null, "/clients"), false);
});

test("managed single-host paths resolve to explicit API portal boundaries", () => {
  assert.equal(getApiRequestPortal("global-express.replit.app", "/customer-portal/me", testEnv), "customers");
  assert.equal(getApiRequestPortal("global-express.replit.app", "/driver/workspace", testEnv), "drivers");
  assert.equal(getApiRequestPortal("global-express.replit.app", "/clients", testEnv), "app");
  assert.equal(shouldUseStaffSession("global-express.replit.app", testEnv, "/api/customer-portal/me"), false);
  assert.equal(shouldUseStaffSession("global-express.replit.app", testEnv, "/api/auth/user"), true);
});

test("staff cookie sharing is limited to app and driver; customer auth uses a separate cookie", () => {
  assert.equal(getPortalCookieDomainForHost("app.example.test", testEnv), ".example.test");
  assert.equal(getPortalCookieDomainForHost("drivers.example.test", testEnv), ".example.test");
  assert.equal(getPortalCookieDomainForHost("customers.example.test", testEnv), undefined);
  assert.equal(shouldUseStaffSession("app.example.test", testEnv), true);
  assert.equal(shouldUseStaffSession("drivers.example.test", testEnv), true);
  assert.equal(shouldUseStaffSession("customers.example.test", testEnv), false);
  assert.equal(STAFF_SESSION_COOKIE_PATH, "/api");
  const managedStaffCookie = getStaffSessionCookieOptions("global-express.replit.app", 60_000, testEnv);
  assert.equal(managedStaffCookie.path, "/api");
  assert.equal(managedStaffCookie.httpOnly, true);
  assert.equal(managedStaffCookie.secure, true);
  assert.equal("domain" in managedStaffCookie, false);
  assert.equal(
    getStaffSessionCookieOptions("app.example.test", 60_000, testEnv).domain,
    ".example.test",
  );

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
    ["global-express.replit.app", "/api/clients", 401],
    ["global-express.replit.app", "/api/driver/workspace", 401],
    ["global-express.replit.app", "/api/customer-portal/me", 401],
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

  const managedCustomerWithOnlyStaffCookie = await request(
    "global-express.replit.app",
    "/api/customer-portal/me",
    { cookie: "sid=staff-session-cookie" },
  );
  assert.equal(managedCustomerWithOnlyStaffCookie.status, 401);

  const unknownHost = await request("attacker.test", "/api/healthz");
  assert.equal(unknownHost.status, 400);
  const customerHealth = await request("customers.example.test", "/api/healthz");
  assert.equal(customerHealth.status, 200);
});

test("customer reads stay within currently linked clients", async () => {
  const suffix = randomBytes(8).toString("hex");
  const accountIds: string[] = [];
  const clientIds: number[] = [];
  const deliveryIds: number[] = [];
  const receiptIds: number[] = [];
  const sessionTokens: string[] = [];

  const cleanup = async () => {
    for (const token of sessionTokens) {
      await db.delete(customerPortalSessionsTable)
        .where(eq(customerPortalSessionsTable.tokenHash, createHash("sha256").update(token).digest("hex")));
    }
    for (const accountId of accountIds) {
      await db.delete(customerPortalAccountsTable)
        .where(eq(customerPortalAccountsTable.id, accountId));
    }
    for (const receiptId of receiptIds) {
      await db.delete(receiptsTable).where(eq(receiptsTable.id, receiptId));
    }
    for (const deliveryId of deliveryIds) {
      await db.delete(deliveriesTable).where(eq(deliveriesTable.id, deliveryId));
    }
    for (const clientId of clientIds) {
      await db.delete(clientsTable).where(eq(clientsTable.id, clientId));
    }
  };

  try {
    const [clientA] = await db.insert(clientsTable).values({
      name: `Portal boundary client A ${suffix}`,
      email: `boundary-a-${suffix}@example.test`,
      phone: "5550101",
      address: "100 Test Street",
    }).returning({ id: clientsTable.id });
    assert.ok(clientA);
    clientIds.push(clientA.id);
    const [clientB] = await db.insert(clientsTable).values({
      name: `Portal boundary client B ${suffix}`,
      email: `boundary-b-${suffix}@example.test`,
      phone: "5550102",
      address: "200 Test Street",
    }).returning({ id: clientsTable.id });
    assert.ok(clientB);
    clientIds.push(clientB.id);

    const [accountA] = await db.insert(customerPortalAccountsTable).values({
      email: `portal-a-${suffix}@example.test`,
      emailVerifiedAt: new Date(),
    }).returning({ id: customerPortalAccountsTable.id });
    assert.ok(accountA);
    accountIds.push(accountA.id);
    const [accountB] = await db.insert(customerPortalAccountsTable).values({
      email: `portal-b-${suffix}@example.test`,
      emailVerifiedAt: new Date(),
    }).returning({ id: customerPortalAccountsTable.id });
    assert.ok(accountB);
    accountIds.push(accountB.id);

    await db.insert(customerPortalClientLinksTable).values([
      { accountId: accountA.id, clientId: clientA.id },
      { accountId: accountB.id, clientId: clientB.id },
    ]);

    const [deliveryA] = await db.insert(deliveriesTable).values({
      trackingNumber: `BOUNDARY-A-${suffix}`,
      clientId: clientA.id,
      clientName: `Portal boundary client A ${suffix}`,
      originAddress: "1 Origin Street",
      destinationAddress: "2 Destination Street",
      scheduledDate: "2026-11-10",
    }).returning({ id: deliveriesTable.id });
    assert.ok(deliveryA);
    deliveryIds.push(deliveryA.id);
    const [deliveryB] = await db.insert(deliveriesTable).values({
      trackingNumber: `BOUNDARY-B-${suffix}`,
      clientId: clientB.id,
      clientName: `Portal boundary client B ${suffix}`,
      originAddress: "3 Private Origin Street",
      destinationAddress: "4 Private Destination Street",
      scheduledDate: "2026-11-11",
    }).returning({ id: deliveriesTable.id });
    assert.ok(deliveryB);
    deliveryIds.push(deliveryB.id);

    const [receiptA] = await db.insert(receiptsTable).values({
      receiptNumber: `RECEIPT-BOUNDARY-A-${suffix}`,
      deliveryId: deliveryA.id,
      deliveryIds: [deliveryA.id],
      trackingNumber: `BOUNDARY-A-${suffix}`,
      clientId: clientA.id,
      clientName: `Portal boundary client A ${suffix}`,
      clientEmail: `boundary-a-${suffix}@example.test`,
      clientPhone: "5550101",
      clientAddress: "100 Test Street",
      subtotal: "10.00",
      totalAmount: "10.00",
    }).returning({ id: receiptsTable.id });
    assert.ok(receiptA);
    receiptIds.push(receiptA.id);
    const [receiptB] = await db.insert(receiptsTable).values({
      receiptNumber: `RECEIPT-BOUNDARY-B-${suffix}`,
      deliveryId: deliveryB.id,
      deliveryIds: [deliveryB.id],
      trackingNumber: `BOUNDARY-B-${suffix}`,
      clientId: clientB.id,
      clientName: `Portal boundary client B ${suffix}`,
      clientEmail: `boundary-b-${suffix}@example.test`,
      clientPhone: "5550102",
      clientAddress: "200 Test Street",
      subtotal: "99.00",
      totalAmount: "99.00",
      status: "refund_full",
    }).returning({ id: receiptsTable.id });
    assert.ok(receiptB);
    receiptIds.push(receiptB.id);

    await db.insert(customerShipmentRequestsTable).values([
      {
        accountId: accountA.id,
        clientId: clientA.id,
        deliveryId: deliveryA.id,
        type: "cancellation",
        reason: "Customer A request",
      },
      {
        accountId: accountB.id,
        clientId: clientB.id,
        deliveryId: deliveryB.id,
        type: "cancellation",
        reason: "Customer B private request",
      },
      {
        accountId: accountA.id,
        clientId: clientB.id,
        deliveryId: deliveryB.id,
        type: "address_change",
        reason: "Stale request after client access was removed",
      },
    ]);

    const makeSession = async (accountId: string) => {
      const token = randomBytes(32).toString("hex");
      sessionTokens.push(token);
      await db.insert(customerPortalSessionsTable).values({
        tokenHash: createHash("sha256").update(token).digest("hex"),
        accountId,
        expiresAt: new Date(Date.now() + 60_000),
      });
      return `global_express_customer_session=${token}`;
    };
    const cookieA = await makeSession(accountA.id);
    const cookieB = await makeSession(accountB.id);

    const profileA = await request("customers.example.test", "/api/customer-portal/me", { cookie: cookieA });
    assert.equal(profileA.status, 200);
    assert.deepEqual(JSON.parse(profileA.body).clients.map((client: { id: number }) => client.id), [clientA.id]);

    const shipmentsA = await request("customers.example.test", "/api/customer-portal/shipments", { cookie: cookieA });
    assert.equal(shipmentsA.status, 200);
    const visibleShipmentsA = JSON.parse(shipmentsA.body);
    assert.deepEqual(visibleShipmentsA.map((shipment: { id: number }) => shipment.id), [deliveryA.id]);
    assert.equal(visibleShipmentsA[0].clientName, `Portal boundary client A ${suffix}`);
    assert.deepEqual(visibleShipmentsA[0].receiptStatuses, ["Issued"]);
    assert.equal(visibleShipmentsA[0].openRequestCount, 1);
    assert.equal(shipmentsA.body.includes(`BOUNDARY-B-${suffix}`), false);
    assert.equal(shipmentsA.body.includes(`RECEIPT-BOUNDARY-B-${suffix}`), false);
    assert.equal(shipmentsA.body.includes("Fully refunded"), false);

    const shipmentDetailA = await request(
      "customers.example.test",
      `/api/customer-portal/shipments/${deliveryA.id}`,
      { cookie: cookieA },
    );
    assert.equal(shipmentDetailA.status, 200);
    assert.deepEqual(JSON.parse(shipmentDetailA.body).receiptStatuses, ["Issued"]);
    const forbiddenShipmentDetail = await request(
      "customers.example.test",
      `/api/customer-portal/shipments/${deliveryB.id}`,
      { cookie: cookieA },
    );
    assert.equal(forbiddenShipmentDetail.status, 404);
    assert.equal(forbiddenShipmentDetail.body.includes(`BOUNDARY-B-${suffix}`), false);
    assert.equal(forbiddenShipmentDetail.body.includes("Private Destination Street"), false);
    assert.equal(forbiddenShipmentDetail.body.includes("Fully refunded"), false);

    const requestsA = await request("customers.example.test", "/api/customer-portal/requests", { cookie: cookieA });
    assert.equal(requestsA.status, 200);
    const visibleRequestsA = JSON.parse(requestsA.body);
    assert.equal(visibleRequestsA.length, 1);
    assert.equal(visibleRequestsA[0].deliveryId, deliveryA.id);
    assert.equal(visibleRequestsA[0].reason, "Customer A request");
    assert.equal(requestsA.body.includes("Customer B private request"), false);
    assert.equal(requestsA.body.includes("Stale request after client access was removed"), false);
    assert.equal(requestsA.body.includes(`BOUNDARY-B-${suffix}`), false);

    const shipmentsB = await request("customers.example.test", "/api/customer-portal/shipments", { cookie: cookieB });
    assert.equal(shipmentsB.status, 200);
    const visibleShipmentsB = JSON.parse(shipmentsB.body);
    assert.deepEqual(visibleShipmentsB.map((shipment: { id: number }) => shipment.id), [deliveryB.id]);
    assert.deepEqual(visibleShipmentsB[0].receiptStatuses, ["Fully refunded"]);
    const foreignShipmentDetail = await request(
      "customers.example.test",
      `/api/customer-portal/shipments/${deliveryA.id}`,
      { cookie: cookieB },
    );
    assert.equal(foreignShipmentDetail.status, 404);
    assert.equal(foreignShipmentDetail.body.includes(`BOUNDARY-A-${suffix}`), false);
    assert.equal(foreignShipmentDetail.body.includes("Destination Street"), false);
    assert.equal(foreignShipmentDetail.body.includes("Issued"), false);

    const requestsB = await request("customers.example.test", "/api/customer-portal/requests", { cookie: cookieB });
    assert.equal(requestsB.status, 200);
    const visibleRequestsB = JSON.parse(requestsB.body);
    assert.equal(visibleRequestsB.length, 1);
    assert.equal(visibleRequestsB[0].deliveryId, deliveryB.id);
    assert.equal(visibleRequestsB[0].reason, "Customer B private request");

    await db.delete(customerPortalClientLinksTable)
      .where(eq(customerPortalClientLinksTable.accountId, accountB.id));
    const unlinkedShipments = await request("customers.example.test", "/api/customer-portal/shipments", { cookie: cookieB });
    assert.equal(unlinkedShipments.status, 200);
    assert.deepEqual(JSON.parse(unlinkedShipments.body), []);
    const unlinkedRequests = await request("customers.example.test", "/api/customer-portal/requests", { cookie: cookieB });
    assert.equal(unlinkedRequests.status, 200);
    assert.deepEqual(JSON.parse(unlinkedRequests.body), []);
  } finally {
    await cleanup();
  }
});

test("driver shipments and actions are restricted to the authenticated driver's assignments", async () => {
  const suffix = randomBytes(8).toString("hex");
  const driverAId = `boundary-driver-a-${suffix}`;
  const driverBId = `boundary-driver-b-${suffix}`;
  let clientId: number | undefined;
  const deliveryIds: number[] = [];
  const cleanup = async () => {
    for (const deliveryId of deliveryIds) {
      await db.delete(auditEventsTable).where(and(
        eq(auditEventsTable.entityType, "shipment"),
        eq(auditEventsTable.entityId, deliveryId),
      ));
      await db.delete(deliveriesTable).where(eq(deliveriesTable.id, deliveryId));
    }
    if (clientId !== undefined) {
      await db.delete(clientsTable).where(eq(clientsTable.id, clientId));
    }
    await db.delete(usersTable).where(eq(usersTable.id, driverAId));
    await db.delete(usersTable).where(eq(usersTable.id, driverBId));
  };

  try {
    await db.insert(usersTable).values([
      { id: driverAId, role: "driver", username: `boundary-a-${suffix}` },
      { id: driverBId, role: "driver", username: `boundary-b-${suffix}` },
    ]);
    const [client] = await db.insert(clientsTable).values({
      name: `Driver boundary client ${suffix}`,
      email: "not-an-email",
      phone: "5550100",
      address: "100 Test Street",
    }).returning({ id: clientsTable.id });
    assert.ok(client);
    clientId = client.id;

    const [deliveryA] = await db.insert(deliveriesTable).values({
      trackingNumber: `DRIVER-A-${suffix}`,
      clientId,
      assignedDriverId: driverAId,
      clientName: `Driver A ${suffix}`,
      originAddress: "1 Origin Street",
      destinationAddress: "2 Destination Street",
      status: "pending",
      scheduledDate: "2026-11-10",
    }).returning({ id: deliveriesTable.id });
    assert.ok(deliveryA);
    deliveryIds.push(deliveryA.id);

    const [deliveryB] = await db.insert(deliveriesTable).values({
      trackingNumber: `DRIVER-B-${suffix}`,
      clientId,
      assignedDriverId: driverBId,
      clientName: `Driver B ${suffix}`,
      originAddress: "3 Origin Street",
      destinationAddress: "4 Destination Street",
      status: "in_transit",
      scheduledDate: "2026-11-11",
    }).returning({ id: deliveriesTable.id });
    assert.ok(deliveryB);
    deliveryIds.push(deliveryB.id);

    const pickupSubmissionId = randomUUID();
    const failedSubmissionId = randomUUID();
    const proofSubmissionId = randomUUID();
    const occurredAt = new Date().toISOString();
    await db.insert(deliveryMilestonesTable).values({
      deliveryId: deliveryB.id,
      milestoneKey: "picked_up",
      clientSubmissionId: randomUUID(),
      actorUserId: driverBId,
      occurredAt: new Date(Date.now() - 60_000),
    });
    await db.insert(deliveryProofsTable).values({
      deliveryId: deliveryB.id,
      version: 1,
      recipientName: "Synthetic Recipient",
      signatureSource: "drawn",
      signatureMimeType: "image/png",
      signatureObjectKey: `test/${suffix}/signature`,
      photoMimeType: "image/png",
      photoObjectKey: `test/${suffix}/photo`,
      submittedBy: driverBId,
      clientSubmissionId: proofSubmissionId,
    });
    const driverRequest = (
      userId: string,
      path: string,
      options: { method?: string; body?: unknown } = {},
    ) => request("drivers.example.test", path, {
      roleProbe: true,
      role: "driver",
      userId,
      ...options,
    });
    const milestoneBody = (clientSubmissionId: string) => ({
      milestoneKey: "picked_up",
      occurredAt,
      gpsOverrideReason: "GPS unavailable in the test environment",
      clientSubmissionId,
    });
    const proofBody = {
      recipientName: "Synthetic Recipient",
      signatureSource: "drawn",
      signatureDataUrl: "data:image/png;base64,iVBORw0KGgo=",
      photoDataUrl: "data:image/png;base64,iVBORw0KGgo=",
      occurredAt,
      gpsOverrideReason: "GPS unavailable in the test environment",
      clientSubmissionId: proofSubmissionId,
    };

    const workspaceA = await driverRequest(driverAId, "/driver/workspace");
    assert.equal(workspaceA.status, 200);
    assert.deepEqual(
      JSON.parse(workspaceA.body).shipments.map((shipment: { id: number }) => shipment.id),
      [deliveryA.id],
    );
    const workspaceB = await driverRequest(driverBId, "/driver/workspace");
    assert.equal(workspaceB.status, 200);
    assert.deepEqual(
      JSON.parse(workspaceB.body).shipments.map((shipment: { id: number }) => shipment.id),
      [deliveryB.id],
    );

    const beforeRejectedActions = {
      delivery: await db.select().from(deliveriesTable).where(eq(deliveriesTable.id, deliveryB.id)),
      milestones: await db.select().from(deliveryMilestonesTable)
        .where(eq(deliveryMilestonesTable.deliveryId, deliveryB.id)),
      proofs: await db.select().from(deliveryProofsTable)
        .where(eq(deliveryProofsTable.deliveryId, deliveryB.id)),
      failures: await db.select().from(deliveryFailuresTable)
        .where(eq(deliveryFailuresTable.deliveryId, deliveryB.id)),
    };

    const rejectedMilestone = await driverRequest(
      driverAId,
      `/driver/shipments/${deliveryB.id}/milestones`,
      { method: "POST", body: milestoneBody(randomUUID()) },
    );
    assert.equal(rejectedMilestone.status, 409);
    const rejectedProof = await driverRequest(
      driverAId,
      `/driver/shipments/${deliveryB.id}/proof`,
      { method: "POST", body: proofBody },
    );
    assert.equal(rejectedProof.status, 409);
    const rejectedFailure = await driverRequest(
      driverAId,
      `/driver/shipments/${deliveryB.id}/failed-deliveries`,
      {
        method: "POST",
        body: {
          reason: "Recipient unavailable",
          occurredAt,
          gpsOverrideReason: "GPS unavailable in the test environment",
          clientSubmissionId: failedSubmissionId,
        },
      },
    );
    assert.equal(rejectedFailure.status, 409);

    const afterRejectedActions = {
      delivery: await db.select().from(deliveriesTable).where(eq(deliveriesTable.id, deliveryB.id)),
      milestones: await db.select().from(deliveryMilestonesTable)
        .where(eq(deliveryMilestonesTable.deliveryId, deliveryB.id)),
      proofs: await db.select().from(deliveryProofsTable)
        .where(eq(deliveryProofsTable.deliveryId, deliveryB.id)),
      failures: await db.select().from(deliveryFailuresTable)
        .where(eq(deliveryFailuresTable.deliveryId, deliveryB.id)),
    };
    assert.deepEqual(afterRejectedActions, beforeRejectedActions);

    const assignedMilestone = await driverRequest(
      driverAId,
      `/driver/shipments/${deliveryA.id}/milestones`,
      { method: "POST", body: milestoneBody(pickupSubmissionId) },
    );
    assert.equal(assignedMilestone.status, 201, assignedMilestone.body);
    const [updatedDeliveryA] = await db.select().from(deliveriesTable)
      .where(eq(deliveriesTable.id, deliveryA.id));
    assert.equal(updatedDeliveryA?.status, "in_transit");

    const assignedProofReplay = await driverRequest(
      driverBId,
      `/driver/shipments/${deliveryB.id}/proof`,
      { method: "POST", body: proofBody },
    );
    assert.equal(assignedProofReplay.status, 201, assignedProofReplay.body);
    assert.equal(JSON.parse(assignedProofReplay.body).deliveryId, deliveryB.id);

    const assignedFailure = await driverRequest(
      driverBId,
      `/driver/shipments/${deliveryB.id}/failed-deliveries`,
      {
        method: "POST",
        body: {
          reason: "Recipient unavailable",
          occurredAt,
          gpsOverrideReason: "GPS unavailable in the test environment",
          clientSubmissionId: failedSubmissionId,
        },
      },
    );
    assert.equal(assignedFailure.status, 201, assignedFailure.body);
    const savedFailures = await db.select().from(deliveryFailuresTable)
      .where(eq(deliveryFailuresTable.deliveryId, deliveryB.id));
    assert.equal(savedFailures.length, 1);
    assert.equal(savedFailures[0]?.actorUserId, driverBId);
  } finally {
    await cleanup();
  }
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

test("direct staff record reads require view permission for each module", async () => {
  const suffix = randomBytes(8).toString("hex");
  const limitedStaffId = `boundary-limited-${suffix}`;
  const permittedStaffId = `boundary-permitted-${suffix}`;
  let clientId: number | undefined;
  let itemId: number | undefined;
  let deliveryId: number | undefined;
  let receiptId: number | undefined;

  const cleanup = async () => {
    if (receiptId !== undefined) {
      await db.delete(receiptsTable).where(eq(receiptsTable.id, receiptId));
    }
    if (deliveryId !== undefined) {
      await db.delete(deliveriesTable).where(eq(deliveriesTable.id, deliveryId));
    }
    if (itemId !== undefined) {
      await db.delete(itemsTable).where(eq(itemsTable.id, itemId));
    }
    if (clientId !== undefined) {
      await db.delete(clientsTable).where(eq(clientsTable.id, clientId));
    }
    await db.delete(usersTable).where(eq(usersTable.id, limitedStaffId));
    await db.delete(usersTable).where(eq(usersTable.id, permittedStaffId));
  };

  try {
    const [limitedStaff] = await db.insert(usersTable).values({
      id: limitedStaffId,
      username: limitedStaffId,
      role: "operations",
      modulePermissions: {
        clients: ["view"],
        deliveries: ["view"],
      },
    }).returning({ id: usersTable.id });
    assert.ok(limitedStaff);

    const [permittedStaff] = await db.insert(usersTable).values({
      id: permittedStaffId,
      username: permittedStaffId,
      role: "operations",
      modulePermissions: {
        clients: ["view"],
        inventory: ["view"],
        deliveries: ["view"],
        receipts: ["view"],
      },
    }).returning({ id: usersTable.id });
    assert.ok(permittedStaff);

    const [client] = await db.insert(clientsTable).values({
      name: `Restricted-read client ${suffix}`,
      email: `restricted-read-${suffix}@example.test`,
      phone: "5550100",
      address: "10 Protected Street",
    }).returning({ id: clientsTable.id });
    assert.ok(client);
    clientId = client.id;

    const [item] = await db.insert(itemsTable).values({
      name: `Restricted-read item ${suffix}`,
      code: `R-${suffix}`,
      category: "Restricted test category",
      unitPrice: "12.50",
      unit: "each",
    }).returning({ id: itemsTable.id });
    assert.ok(item);
    itemId = item.id;

    const [delivery] = await db.insert(deliveriesTable).values({
      trackingNumber: `RESTRICTED-READ-${suffix}`,
      clientId,
      clientName: `Restricted-read client ${suffix}`,
      originAddress: "11 Protected Origin",
      destinationAddress: "12 Protected Destination",
      scheduledDate: "2026-11-10",
    }).returning({ id: deliveriesTable.id });
    assert.ok(delivery);
    deliveryId = delivery.id;

    const [receipt] = await db.insert(receiptsTable).values({
      receiptNumber: `RESTRICTED-READ-${suffix}`,
      deliveryId,
      deliveryIds: [deliveryId],
      trackingNumber: `RESTRICTED-READ-${suffix}`,
      clientId,
      clientName: `Restricted-read client ${suffix}`,
      clientEmail: `restricted-read-${suffix}@example.test`,
      clientPhone: "5550100",
      clientAddress: "10 Protected Street",
      subtotal: "12.50",
      totalAmount: "12.50",
    }).returning({ id: receiptsTable.id });
    assert.ok(receipt);
    receiptId = receipt.id;

    const paths = [
      { module: "clients", path: `/clients/${clientId}`, marker: `Restricted-read client ${suffix}` },
      { module: "inventory", path: `/items/${itemId}`, marker: `Restricted-read item ${suffix}` },
      { module: "deliveries", path: `/deliveries/${deliveryId}`, marker: `RESTRICTED-READ-${suffix}` },
      { module: "receipts", path: `/receipts/${receiptId}`, marker: `RESTRICTED-READ-${suffix}` },
    ];

    for (const { module, path, marker } of paths) {
      const adminResponse = await request("app.example.test", path, {
        roleProbe: true,
        role: "admin",
      });
      assert.equal(adminResponse.status, 200, `admin should read ${module}: ${adminResponse.body}`);
      assert.match(adminResponse.body, new RegExp(marker));

      const permittedResponse = await request("app.example.test", path, {
        roleProbe: true,
        role: "operations",
        userId: permittedStaffId,
      });
      assert.equal(permittedResponse.status, 200, `permitted staff should read ${module}: ${permittedResponse.body}`);
      assert.match(permittedResponse.body, new RegExp(marker));

      const limitedResponse = await request("app.example.test", path, {
        roleProbe: true,
        role: "operations",
        userId: limitedStaffId,
      });
      const hasViewPermission = module === "clients" || module === "deliveries";
      assert.equal(
        limitedResponse.status,
        hasViewPermission ? 200 : 403,
        `limited staff ${hasViewPermission ? "should read" : "must not read"} ${module}: ${limitedResponse.body}`,
      );
      if (hasViewPermission) {
        assert.match(limitedResponse.body, new RegExp(marker));
      } else {
        assert.equal(limitedResponse.body.includes(marker), false);
      }
    }
  } finally {
    await cleanup();
  }
});
