import { expect, test, type Page, type Route } from "@playwright/test";

const staffUser = (role: string) => ({
  id: `user-${role}`,
  email: `${role}@example.test`,
  firstName: "Portal",
  lastName: "Tester",
  role,
  permissions: role === "operations" ? { dashboard: ["view"] } : {},
});

const detailRoutes = [
  { path: "/clients/101", moduleName: "ClientsPages", content: "Direct Route Client" },
  { path: "/items/202", moduleName: "ItemsPages", content: "Direct Route Item" },
  { path: "/deliveries/303", moduleName: "DeliveriesPages", content: "Shipment details" },
  { path: "/receipts/404", moduleName: "ReceiptsPages", content: "Receipt details" },
];

const operationalRecords = {
  client: {
    id: 501,
    name: "Sample Client",
    email: "sample-client@example.test",
    phone: "+201000000101",
    address: "101 Sample Street",
    company: "Sample Logistics",
    notes: null,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  item: {
    id: 502,
    name: "Sample Item",
    code: "SAMPLE-202",
    description: "Representative inventory item",
    category: "Packaging",
    unitPrice: 12,
    unit: "piece",
    weight: 1.5,
    dimensions: "10 × 20 × 30 cm",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  delivery: {
    id: 503,
    trackingNumber: "TEST-303",
    clientId: 501,
    clientName: "Sample Client",
    originAddress: "Warehouse 1",
    destinationAddress: "101 Sample Street",
    status: "pending",
    totalAmount: 24,
    notes: null,
    scheduledDate: "2026-01-01T00:00:00.000Z",
    deliveredAt: null,
    lineItems: [{
      itemId: 502,
      itemName: "Sample Item",
      quantity: 2,
      unitPrice: 12,
      total: 24,
    }],
    createdAt: "2026-01-01T00:00:00.000Z",
    receiptId: 504,
    assignedDriverId: null,
  },
  receipt: {
    id: 504,
    receiptNumber: "TEST-404",
    deliveryId: 503,
    deliveryIds: [503],
    trackingNumber: "TEST-303",
    clientId: 501,
    clientName: "Sample Client",
    clientEmail: "sample-client@example.test",
    clientPhone: "+201000000101",
    clientAddress: "101 Sample Street",
    lineItems: [{
      itemId: 502,
      itemName: "Sample Item",
      quantity: 2,
      unitPrice: 12,
      total: 24,
    }],
    subtotal: 24,
    tax: 0,
    totalAmount: 24,
    refundedAmount: 0,
    netAmount: 24,
    status: "issued",
    paidAt: null,
    notes: null,
    issuedAt: "2026-01-01T00:00:00.000Z",
  },
};

async function stubApi(page: Page, role: string) {
  let loginRole = role;
  let staffAuthRequests = 0;

  await page.addInitScript(() => {
    window.localStorage.setItem("freight-locale", "en");
  });
  await page.route("**/api/**", async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path === "/api/auth/local/login" && request.method() === "POST") {
      const body = request.postDataJSON() as { identifier?: string };
      loginRole = body.identifier === "driver" || body.identifier === "operations"
        ? body.identifier
        : role;
      await route.fulfill({ json: { user: staffUser(loginRole) } });
      return;
    }
    if (path === "/api/auth/user") {
      staffAuthRequests += 1;
      await route.fulfill({ json: { user: staffUser(loginRole) } });
      return;
    }
    if (path === "/api/driver/workspace") {
      await route.fulfill({ json: { shipments: [] } });
      return;
    }
    if (path === "/api/customer-portal/auth/login" && request.method() === "POST") {
      await route.fulfill({ json: { account: { email: "approved@example.test", clients: [] } } });
      return;
    }
    if (path === "/api/customer-portal/me") {
      await route.fulfill({ json: { email: "approved@example.test", clients: [] } });
      return;
    }
    if (path === "/api/customer-portal/shipments" || path === "/api/customer-portal/requests") {
      await route.fulfill({ json: [] });
      return;
    }
    if (path === "/api/dashboard/exceptions") {
      await route.fulfill({
        json: {
          counts: {
            overdueShipments: 0,
            dueSoonShipments: 0,
            unpaidReceipts: 0,
            returnsAwaitingInspection: 0,
            total: 0,
          },
          items: [],
        },
      });
      return;
    }
    if (path === "/api/admin/access-control") {
      await route.fulfill({ json: { roles: [], users: [] } });
      return;
    }
    if (path === "/api/clients") {
      await route.fulfill({ json: [operationalRecords.client] });
      return;
    }
    if (path === "/api/items") {
      await route.fulfill({ json: [operationalRecords.item] });
      return;
    }
    if (path === "/api/item-categories") {
      await route.fulfill({ json: [{ id: 1, name: "Packaging" }] });
      return;
    }
    if (path === "/api/deliveries") {
      await route.fulfill({ json: [operationalRecords.delivery] });
      return;
    }
    if (path === "/api/receipts") {
      await route.fulfill({ json: [operationalRecords.receipt] });
      return;
    }
    if (path === "/api/clients/101") {
      await route.fulfill({
        json: { ...operationalRecords.client, id: 101, name: "Direct Route Client" },
      });
      return;
    }
    if (path === "/api/items/202") {
      await route.fulfill({
        json: { ...operationalRecords.item, id: 202, name: "Direct Route Item", code: "TEST-202", category: "Test category" },
      });
      return;
    }
    if (path === "/api/deliveries/303/proof") {
      await route.fulfill({ json: null });
      return;
    }
    if (path === "/api/deliveries/303") {
      await route.fulfill({
        json: {
          ...operationalRecords.delivery,
          id: 303,
          clientId: 101,
          clientName: "Direct Route Client",
          receiptId: 404,
          lineItems: [],
        },
      });
      return;
    }
    if (path === "/api/receipts/404") {
      await route.fulfill({
        json: {
          ...operationalRecords.receipt,
          id: 404,
          deliveryId: 303,
          deliveryIds: [303],
          clientId: 101,
          clientName: "Direct Route Client",
          lineItems: [],
        },
      });
      return;
    }
    if (path === "/api/clients/501") {
      await route.fulfill({ json: operationalRecords.client });
      return;
    }
    if (path === "/api/items/502") {
      await route.fulfill({ json: operationalRecords.item });
      return;
    }
    if (path === "/api/deliveries/503/proof") {
      await route.fulfill({ json: null });
      return;
    }
    if (path === "/api/deliveries/503") {
      await route.fulfill({ json: operationalRecords.delivery });
      return;
    }
    if (path === "/api/receipts/504") {
      await route.fulfill({ json: operationalRecords.receipt });
      return;
    }
    await route.fulfill({ json: [] });
  });

  return {
    staffAuthRequestCount: () => staffAuthRequests,
  };
}

async function signInStaff(page: Page, role: string) {
  await page.goto("/login");
  await page.getByTestId("input-username").fill(role);
  await page.getByTestId("input-password").fill("fake-test-password");
  await page.getByTestId("button-local-login").click();
}

test("administrator and custom operations staff land in the app; only admin opens access control", async ({ page }) => {
  await stubApi(page, "admin");
  await signInStaff(page, "admin");
  await expect(page).toHaveURL(/app\.localhost:4193\/$/);
  await expect(page.locator(".app-shell")).toBeVisible();

  await page.goto("/roles");
  await expect(page.getByText("Only administrators can manage roles and accounts")).toHaveCount(0);

  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByTestId("input-username").fill("operations");
  await page.getByTestId("input-password").fill("fake-test-password");
  await page.getByTestId("button-local-login").click();
  await expect(page).toHaveURL(/app\.localhost:4193\/$/);
  await page.goto("/roles");
  await expect(page.getByText("You do not have access to this module.")).toBeVisible();
});

test("a late initial session check cannot replace the permissions returned by sign-in", async ({ page }) => {
  let releaseAuthProbe!: () => void;
  let resolveAuthProbeStarted!: () => void;
  let authProbeCount = 0;
  const authProbeStarted = new Promise<void>((resolve) => { resolveAuthProbeStarted = resolve; });
  const authProbeWait = new Promise<void>((resolve) => { releaseAuthProbe = resolve; });

  await stubApi(page, "admin");
  await page.route("**/api/auth/user", async (route) => {
    if (authProbeCount++ > 0) {
      await route.fulfill({ json: { user: staffUser("admin") } });
      return;
    }
    resolveAuthProbeStarted();
    await authProbeWait;
    try {
      await route.fulfill({ json: { user: staffUser("operations") } });
    } catch {
      // Sign-in should cancel this stale request before its limited permissions can be applied.
    }
  });
  await page.route("**/api/auth/local/login", async (route) => {
    await route.fulfill({ json: { user: staffUser("admin") } });
  });

  try {
    await page.goto("/login");
    await authProbeStarted;
    await page.getByTestId("input-username").fill("admin");
    await page.getByTestId("input-password").fill("fake-test-password");
    await page.getByTestId("button-local-login").click();
    await expect(page.locator(".app-shell")).toBeVisible();
    await page.getByRole("link", { name: "Access control" }).click();

    releaseAuthProbe();
    await expect(page.getByRole("heading", { name: "Roles and permissions" })).toBeVisible();
    await expect(page.getByText("You do not have access to this module.")).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("heading", { name: "Roles and permissions" })).toBeVisible();
    await expect(page.getByText("You do not have access to this module.")).toHaveCount(0);
  } finally {
    releaseAuthProbe();
  }
});

test("audit history recovers from a failed request when an administrator retries", async ({ page }) => {
  await stubApi(page, "admin");
  let auditRequests = 0;
  await page.route("**/api/audit/events**", async (route) => {
    auditRequests += 1;
    if (auditRequests <= 4) {
      await route.fulfill({ status: 503, json: { error: "Temporary audit service failure" } });
      return;
    }
    await route.fulfill({
      json: {
        data: [{
          id: 901,
          actorUserId: "user-admin",
          actorName: "Portal Tester",
          action: "shipment.created",
          entityType: "shipment",
          entityId: 503,
          entityLabel: "AUDIT-TEST-001",
          relatedEntityType: null,
          relatedEntityId: null,
          relatedEntityLabel: null,
          details: {},
          createdAt: "2026-10-31T17:55:51.744Z",
        }],
        page: 1,
        pageSize: 25,
        total: 1,
        totalPages: 1,
      },
    });
  });

  await signInStaff(page, "admin");
  await page.goto("/audit");
  await expect(page.getByText("Could not load audit history")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Try again" })).toBeEnabled();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("AUDIT-TEST-001")).toBeVisible();
  expect(auditRequests).toBeGreaterThanOrEqual(5);
});

test("a failed driver assignment can be retried and confirmed from refreshed shipment data", async ({ page }) => {
  await stubApi(page, "admin");
  let assignedDriverId: string | null = null;
  let assignmentRequests = 0;
  let deliveryReads = 0;
  const assignmentDelivery = { ...operationalRecords.delivery, id: 303 };

  await page.route("**/api/driver/eligible-users", async (route) => {
    await route.fulfill({
      json: [{ id: "driver-701", name: "Sam Driver", email: "sam@example.test", role: "driver" }],
    });
  });
  await page.route("**/api/deliveries/303", async (route) => {
    deliveryReads += 1;
    await route.fulfill({ json: { ...assignmentDelivery, assignedDriverId } });
  });
  await page.route("**/api/driver/assignments", async (route) => {
    assignmentRequests += 1;
    if (assignmentRequests === 1) {
      await route.fulfill({ status: 503, json: { error: "Temporary save failure" } });
      return;
    }
    assignedDriverId = "driver-701";
    await route.fulfill({ json: { ...assignmentDelivery, assignedDriverId } });
  });

  await signInStaff(page, "admin");
  await page.goto("/driver");
  await expect(page.getByRole("heading", { name: "Enable offline access" })).toBeVisible();
  await page.getByRole("checkbox", { name: /I confirmed the previous driver address/ }).check();
  await page.getByRole("button", { name: "Enable on this device" }).click();
  await expect(page.getByRole("heading", { name: "No active assignments" })).toBeVisible();

  await page.goto("/deliveries/303");
  const driverSelect = page.getByRole("combobox", { name: "Driver assigned to shipment" });
  await expect(driverSelect).toBeVisible();
  await driverSelect.click();
  await page.getByRole("option", { name: "Sam Driver" }).click();
  await page.getByRole("button", { name: "Save assignment" }).click();
  await expect(page.getByText("Could not confirm the assignment. Refresh before retrying.")).toBeVisible();
  await page.getByRole("button", { name: "Save assignment" }).click();
  await expect(page.getByText("Driver assignment saved")).toBeVisible();
  await expect.poll(() => assignedDriverId).toBe("driver-701");
  await expect.poll(() => deliveryReads).toBeGreaterThanOrEqual(3);
  await expect(page.getByRole("button", { name: "Save assignment" })).toBeDisabled();
  expect(assignmentRequests).toBe(2);
});

test("operational pages load only after staff opens their route", async ({ page }) => {
  await stubApi(page, "admin");
  const requestedModules = new Set<string>();
  page.on("request", request => {
    const match = request.url().match(/\/src\/pages\/(ClientsPages|ItemsPages|DeliveriesPages|ReceiptsPages)\.tsx/);
    if (match) requestedModules.add(match[1]);
  });

  await signInStaff(page, "admin");
  await expect(page.locator(".app-shell")).toBeVisible();
  expect([...requestedModules]).toEqual([]);

  for (const [path, moduleName] of [
    ["/clients", "ClientsPages"],
    ["/items", "ItemsPages"],
    ["/deliveries", "DeliveriesPages"],
    ["/receipts", "ReceiptsPages"],
  ]) {
    await page.goto(path);
    await expect(page.locator(".app-shell")).toBeVisible();
    await expect(page.locator(".page-enter")).toBeVisible();
    await expect.poll(() => requestedModules.has(moduleName)).toBe(true);
  }
});

test("operational lists render records and open their detail screens", async ({ page }) => {
  await stubApi(page, "admin");
  await signInStaff(page, "admin");
  await expect(page.locator(".app-shell")).toBeVisible();

  await page.goto("/clients");
  await expect(page.getByRole("button", { name: /Sample Client/ })).toBeVisible();
  await page.getByRole("button", { name: /Sample Client/ }).click();
  await page.getByRole("button", { name: "Full client page" }).click();
  await expect(page).toHaveURL(/\/clients\/501$/);
  await expect(page.locator(".page-enter h1")).toContainText("Sample Client");

  await page.goto("/items");
  await expect(page.getByRole("button", { name: /Sample Item/ })).toBeVisible();
  await page.getByRole("button", { name: /Sample Item/ }).click();
  await page.getByRole("button", { name: "Full item page" }).click();
  await expect(page).toHaveURL(/\/items\/502$/);
  await expect(page.locator(".page-enter h1")).toContainText("Sample Item");

  await page.goto("/deliveries");
  await expect(page.getByRole("button", { name: "TEST-303" })).toBeVisible();
  await page.getByRole("button", { name: "TEST-303" }).click();
  await expect(page.locator(".shipment-dialog-body")).toContainText("Sample Client");
  await page.getByRole("button", { name: "Open full details" }).click();
  await expect(page).toHaveURL(/\/deliveries\/503$/);
  await expect(page.locator(".page-enter h1")).toHaveText("Shipment details");
  await expect(page.locator(".page-enter")).toContainText("TEST-303");

  await page.goto("/receipts");
  await expect(page.getByRole("link", { name: "TEST-404" })).toBeVisible();
  await page.getByRole("link", { name: "TEST-404" }).click();
  await expect(page).toHaveURL(/\/receipts\/504$/);
  await expect(page.locator(".receipt-no")).toHaveText("TEST-404");
});

test("staff searches populated operational lists and filters inventory by category and unit", async ({ page }) => {
  await stubApi(page, "admin");
  await page.route(/\/api\/clients$/, route => route.fulfill({
    json: [
      operationalRecords.client,
      {
        ...operationalRecords.client,
        id: 601,
        name: "Harbor Retail",
        email: "harbor@example.test",
        phone: "+201000000601",
        company: "Harbor Trading",
      },
    ],
  }));
  await page.route(/\/api\/items$/, route => route.fulfill({
    json: [
      operationalRecords.item,
      {
        ...operationalRecords.item,
        id: 602,
        name: "Foam Insert",
        code: "FOAM-602",
        category: "Packaging",
        unit: "box",
      },
      {
        ...operationalRecords.item,
        id: 603,
        name: "Steel Container",
        code: "STEEL-603",
        category: "Hardware",
        unit: "piece",
      },
    ],
  }));
  await page.route(/\/api\/item-categories$/, route => route.fulfill({
    json: [{ id: 1, name: "Packaging" }, { id: 2, name: "Hardware" }],
  }));
  await page.route(/\/api\/deliveries$/, route => route.fulfill({
    json: [
      operationalRecords.delivery,
      {
        ...operationalRecords.delivery,
        id: 604,
        trackingNumber: "TEST-604",
        clientName: "Harbor Retail",
        originAddress: "Harbor Warehouse",
        destinationAddress: "Port Avenue",
      },
    ],
  }));
  await page.route(/\/api\/receipts$/, route => route.fulfill({
    json: [
      operationalRecords.receipt,
      {
        ...operationalRecords.receipt,
        id: 605,
        receiptNumber: "TEST-605",
        trackingNumber: "TEST-604",
        clientName: "Harbor Retail",
      },
    ],
  }));

  await signInStaff(page, "admin");
  await expect(page.locator(".app-shell")).toBeVisible();

  await page.goto("/clients");
  await expect(page.getByRole("button", { name: /Sample Client/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Harbor Retail/ })).toBeVisible();
  await page.locator(".search-input").fill("Harbor Retail");
  await expect(page.getByRole("button", { name: /Harbor Retail/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Sample Client/ })).toHaveCount(0);

  await page.goto("/items");
  await expect(page.getByRole("button", { name: /Sample Item/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Foam Insert/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Steel Container/ })).toBeVisible();
  await page.locator(".search-input").fill("Foam Insert");
  await expect(page.getByRole("button", { name: /Foam Insert/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Sample Item|Steel Container/ })).toHaveCount(0);
  await page.locator(".search-input").fill("");

  await page.getByRole("combobox", { name: "Filter by category" }).click();
  await page.getByRole("option", { name: "Packaging" }).click();
  await expect(page.getByRole("button", { name: /Sample Item/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Foam Insert/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Steel Container/ })).toHaveCount(0);

  await page.locator(".inventory-filters .filter-select").nth(1).getByRole("combobox").click();
  await page.getByRole("option", { name: "box" }).click();
  await expect(page.getByRole("button", { name: /Foam Insert/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Sample Item|Steel Container/ })).toHaveCount(0);

  await page.goto("/deliveries");
  await expect(page.getByRole("button", { name: "TEST-303" })).toBeVisible();
  await expect(page.getByRole("button", { name: "TEST-604" })).toBeVisible();
  await page.locator(".search-input").fill("TEST-604");
  await expect(page.getByRole("button", { name: "TEST-604" })).toBeVisible();
  await expect(page.getByRole("button", { name: "TEST-303" })).toHaveCount(0);

  await page.goto("/receipts");
  await expect(page.getByRole("link", { name: "TEST-404" })).toBeVisible();
  await expect(page.getByRole("link", { name: "TEST-605" })).toBeVisible();
  await page.locator(".search-input").fill("Harbor Retail");
  await expect(page.getByRole("link", { name: "TEST-605" })).toBeVisible();
  await expect(page.getByRole("link", { name: "TEST-404" })).toHaveCount(0);
});

test("limited-permission staff cannot open operational detail URLs directly", async ({ page }) => {
  await stubApi(page, "operations");
  const requestedModules = new Set<string>();
  page.on("request", request => {
    const match = request.url().match(/\/src\/pages\/(ClientsPages|ItemsPages|DeliveriesPages|ReceiptsPages)\.tsx/);
    if (match) requestedModules.add(match[1]);
  });

  await signInStaff(page, "operations");
  await expect(page.locator(".app-shell")).toBeVisible();

  for (const { path, moduleName } of detailRoutes) {
    requestedModules.clear();
    await page.goto(path);
    await expect(page.getByRole("alert")).toContainText("You do not have access to this module.");
    await expect.poll(() => requestedModules.size).toBe(0);
    expect(requestedModules.has(moduleName)).toBe(false);
  }
});

test("administrators can open operational detail URLs after their page modules load", async ({ page }) => {
  await stubApi(page, "admin");
  const requestedModules = new Set<string>();
  page.on("request", request => {
    const match = request.url().match(/\/src\/pages\/(ClientsPages|ItemsPages|DeliveriesPages|ReceiptsPages)\.tsx/);
    if (match) requestedModules.add(match[1]);
  });

  await signInStaff(page, "admin");
  await expect(page.locator(".app-shell")).toBeVisible();

  for (const { path, moduleName, content } of detailRoutes) {
    await page.goto(path);
    await expect(page.locator(".app-shell")).toBeVisible();
    await expect(page.getByText(content, { exact: true }).first()).toBeVisible();
    await expect.poll(() => requestedModules.has(moduleName)).toBe(true);
  }
});

test("missing operational records show recovery states after delayed API responses", async ({ page }) => {
  await stubApi(page, "admin");
  const missingDetails = [
    { path: "/clients/909", apiPath: "/api/clients/909", backLink: "Back to clients" },
    { path: "/items/909", apiPath: "/api/items/909", backLink: "Back to inventory" },
    { path: "/deliveries/909", apiPath: "/api/deliveries/909", backLink: "Back to shipments" },
    { path: "/receipts/909", apiPath: "/api/receipts/909", backLink: "Back to receipts" },
  ];
  await page.route(/\/api\/(?:clients|items|deliveries|receipts)\/909$/, async route => {
    await new Promise(resolve => setTimeout(resolve, 300));
    await route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ message: "Record not found" }),
    });
  });
  const uncaughtErrors: string[] = [];
  page.on("pageerror", error => uncaughtErrors.push(error.message));

  await signInStaff(page, "admin");
  await expect(page.locator(".app-shell")).toBeVisible();

  for (const detail of missingDetails) {
    await page.goto(detail.path);
    await page.waitForRequest(request => new URL(request.url()).pathname === detail.apiPath);
    await expect(page.locator(".loading-block")).toBeVisible();
    await expect(page.getByRole("alert")).toContainText("This record is no longer available");
    await expect(page.getByRole("link", { name: detail.backLink })).toBeVisible();
  }

  expect(uncaughtErrors).toEqual([]);
});

test("driver sign-in moves to the driver portal and cannot enter staff routes", async ({ page }) => {
  await stubApi(page, "driver");
  await signInStaff(page, "driver");
  await expect(page).toHaveURL("http://app.localhost:4193/driver");
  await expect(page.locator(".driver-app")).toBeVisible();

  await page.goto("http://app.localhost:4193/roles");
  await expect(page).toHaveURL("http://app.localhost:4193/driver");
  await expect(page.locator(".driver-app")).toBeVisible();
});

test("customer path gives guests tracking access without accepting a staff session", async ({ page }) => {
  const auth = await stubApi(page, "admin");
  await page.goto("http://app.localhost:4193/portal");
  await expect(page.locator(".guest-card")).toBeVisible();
  await expect(page.locator(".portal-account")).toHaveCount(0);
  await expect(page.getByText("Track one shipment")).toBeVisible();
  expect(auth.staffAuthRequestCount()).toBe(0);
});

test("approved customer sign-in opens only the customer account view", async ({ page }) => {
  const auth = await stubApi(page, "admin");
  await page.goto("http://app.localhost:4193/portal");
  await page.locator(".sign-in-card input[type=email]").fill("approved@example.test");
  await page.locator(".sign-in-card input[type=password]").fill("approved-test-password");
  await page.locator(".sign-in-card form button").click();

  await expect(page.locator(".portal-account")).toBeVisible();
  await expect(page.locator(".portal-account")).toContainText("approved@example.test");
  expect(auth.staffAuthRequestCount()).toBe(0);
});

test("staff session on the driver path does not grant driver access", async ({ page }) => {
  await stubApi(page, "operations");
  await page.goto("http://app.localhost:4193/driver");
  await expect(page.getByText("This account cannot access the driver portal")).toBeVisible();
});

test("portal paths select the same shells on a second connected host", async ({ page }) => {
  await stubApi(page, "admin");
  await page.goto("http://connected.localhost:4193/portal");
  await expect(page.locator(".guest-card")).toBeVisible();
  await page.goto("http://connected.localhost:4193/driver");
  await expect(page.locator(".driver-app")).toBeVisible();
});
