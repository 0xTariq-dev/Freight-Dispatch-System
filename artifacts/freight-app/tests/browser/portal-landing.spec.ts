import { expect, test, type Page, type Route } from "@playwright/test";

const staffUser = (role: string) => ({
  id: `user-${role}`,
  email: `${role}@example.test`,
  firstName: "Portal",
  lastName: "Tester",
  role,
  permissions: role === "operations" ? { dashboard: ["view"] } : {},
});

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
