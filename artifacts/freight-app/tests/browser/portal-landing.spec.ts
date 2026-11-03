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
    if (path === "/api/clients/101") {
      await route.fulfill({
        json: {
          id: 101,
          name: "Direct Route Client",
          email: "client@example.test",
          phone: "+201000000101",
          address: "Test address",
          company: "Test company",
          notes: null,
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      });
      return;
    }
    if (path === "/api/items/202") {
      await route.fulfill({
        json: {
          id: 202,
          name: "Direct Route Item",
          code: "TEST-202",
          description: "Test item",
          category: "Test category",
          unitPrice: 12,
          unit: "piece",
          weight: null,
          dimensions: null,
          createdAt: "2026-01-01T00:00:00.000Z",
        },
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
          id: 303,
          trackingNumber: "TEST-303",
          clientId: 101,
          clientName: "Direct Route Client",
          originAddress: "Origin",
          destinationAddress: "Destination",
          status: "pending",
          totalAmount: 12,
          notes: null,
          scheduledDate: "2026-01-01T00:00:00.000Z",
          deliveredAt: null,
          lineItems: [],
          createdAt: "2026-01-01T00:00:00.000Z",
          assignedDriverId: null,
        },
      });
      return;
    }
    if (path === "/api/receipts/404") {
      await route.fulfill({
        json: {
          id: 404,
          receiptNumber: "TEST-404",
          deliveryId: 303,
          deliveryIds: [303],
          trackingNumber: "TEST-303",
          clientId: 101,
          clientName: "Direct Route Client",
          clientEmail: "client@example.test",
          clientPhone: "+201000000101",
          clientAddress: "Test address",
          lineItems: [],
          subtotal: 12,
          tax: 0,
          totalAmount: 12,
          refundedAmount: 0,
          netAmount: 12,
          status: "issued",
          paidAt: null,
          notes: null,
          issuedAt: "2026-01-01T00:00:00.000Z",
        },
      });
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

test("driver sign-in moves to the driver portal and cannot enter staff routes", async ({ page }) => {
  await stubApi(page, "driver");
  await signInStaff(page, "driver");
  await expect(page).toHaveURL(/drivers\.localhost:4193\/$/);
  await expect(page.locator(".driver-app")).toBeVisible();

  await page.goto("http://app.localhost:4193/roles");
  await expect(page).toHaveURL(/drivers\.localhost:4193\/$/);
  await expect(page.locator(".driver-app")).toBeVisible();
});

test("customer host gives guests tracking access without accepting a staff session", async ({ page }) => {
  const auth = await stubApi(page, "admin");
  await page.goto("http://customers.localhost:4193/");
  await expect(page.locator(".guest-card")).toBeVisible();
  await expect(page.locator(".portal-account")).toHaveCount(0);
  await expect(page.getByText("Track one shipment")).toBeVisible();
  expect(auth.staffAuthRequestCount()).toBe(0);
});

test("approved customer sign-in opens only the customer account view", async ({ page }) => {
  const auth = await stubApi(page, "admin");
  await page.goto("http://customers.localhost:4193/");
  await page.locator(".sign-in-card input[type=email]").fill("approved@example.test");
  await page.locator(".sign-in-card input[type=password]").fill("approved-test-password");
  await page.locator(".sign-in-card form button").click();

  await expect(page.locator(".portal-account")).toBeVisible();
  await expect(page.locator(".portal-account")).toContainText("approved@example.test");
  expect(auth.staffAuthRequestCount()).toBe(0);
});

test("staff session on the driver host does not grant driver access", async ({ page }) => {
  await stubApi(page, "operations");
  await page.goto("http://drivers.localhost:4193/");
  await expect(page.getByText("This account cannot access the driver portal")).toBeVisible();
});
