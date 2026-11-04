import { expect, test, type BrowserContext, type Page, type Route } from "@playwright/test";

const driverUser = {
  id: "driver-offline-test",
  email: "driver@example.test",
  firstName: "Offline",
  lastName: "Driver",
  role: "driver",
  permissions: {},
};

const workspace = {
  shipments: [{
    id: 73,
    trackingNumber: "GE-OFFLINE-73",
    status: "in_transit",
    statusLabel: "In transit",
    scheduledDate: "2026-11-03T10:00:00.000Z",
    clientName: "Test Client",
    clientPhone: "+1 555 0100",
    originAddress: "Origin depot",
    destinationAddress: "Delivery address",
    milestones: [],
  }],
};

async function stubDriverApi(page: Page, apiUser = driverUser) {
  let failNextMilestone = true;
  let milestonePosts = 0;
  let proofPosts = 0;

  await page.addInitScript(() => localStorage.setItem("freight-locale", "en"));
  await page.route("**/api/**", async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path === "/api/auth/local/login" && request.method() === "POST") {
      await route.fulfill({ json: { user: apiUser } });
      return;
    }
    if (path === "/api/auth/user") {
      await route.fulfill({ json: { user: apiUser } });
      return;
    }
    if (path === "/api/driver/workspace") {
      await route.fulfill({ json: workspace });
      return;
    }
    if (path === "/api/driver/shipments/73/milestones" && request.method() === "POST") {
      milestonePosts += 1;
      if (failNextMilestone) {
        failNextMilestone = false;
        await route.fulfill({ status: 503, json: { error: "Temporary sync failure" } });
      } else {
        await route.fulfill({ json: { ok: true } });
      }
      return;
    }
    if (path === "/api/driver/shipments/73/proof" && request.method() === "POST") {
      proofPosts += 1;
      await route.fulfill({ json: { ok: true } });
      return;
    }
    if (path === "/api/driver/shipments/73/failed-deliveries" && request.method() === "POST") {
      await route.fulfill({ json: { ok: true } });
      return;
    }
    await route.fulfill({ json: [] });
  });

  return {
    milestonePosts: () => milestonePosts,
    proofPosts: () => proofPosts,
  };
}

async function stubRestartableDriverApi(context: BrowserContext) {
  let milestonePosts = 0;
  let proofPosts = 0;
  let failNextProof = true;
  const proofPayloads: unknown[] = [];

  await context.addInitScript(() => localStorage.setItem("freight-locale", "en"));
  await context.route("**/api/**", async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path === "/api/auth/local/login" && request.method() === "POST") {
      await route.fulfill({ json: { user: driverUser } });
    } else if (path === "/api/auth/user") {
      await route.fulfill({ json: { user: driverUser } });
    } else if (path === "/api/driver/workspace") {
      await route.fulfill({ json: workspace });
    } else if (path === "/api/driver/shipments/73/milestones" && request.method() === "POST") {
      milestonePosts += 1;
      await route.fulfill({ json: { ok: true } });
    } else if (path === "/api/driver/shipments/73/proof" && request.method() === "POST") {
      proofPosts += 1;
      proofPayloads.push(request.postDataJSON());
      if (failNextProof) {
        failNextProof = false;
        await route.fulfill({ status: 503, json: { error: "Temporary proof sync failure" } });
      } else {
        await route.fulfill({ json: { ok: true } });
      }
    } else if (path === "/api/driver/shipments/73/failed-deliveries" && request.method() === "POST") {
      await route.fulfill({ json: { ok: true } });
    } else {
      await route.fulfill({ json: [] });
    }
  });

  return {
    milestonePosts: () => milestonePosts,
    proofPosts: () => proofPosts,
    proofPayloads: () => proofPayloads,
  };
}

async function reopenDriverApp(context: BrowserContext): Promise<Page> {
  await context.setOffline(false);
  const page = await context.newPage();
  await page.goto("http://app.localhost:4193/driver");
  await expect(page.getByRole("heading", { name: "Shipments in your care" })).toBeVisible();
  return page;
}

async function hasEncryptedQueueRecord(page: Page): Promise<boolean> {
  return page.evaluate(async () => new Promise<boolean>((resolve, reject) => {
    const open = indexedDB.open("global-express-driver-vault");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const database = open.result;
      if (!database.objectStoreNames.contains("records")) {
        database.close();
        resolve(false);
        return;
      }
      const request = database.transaction("records", "readonly").objectStore("records").get("queue");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        database.close();
        resolve(Boolean(request.result));
      };
    };
  }));
}

async function signInDriver(page: Page, host: string) {
  await page.goto(`http://${host}:4193/login`);
  await page.getByTestId("input-username").fill("driver");
  await page.getByTestId("input-password").fill("fake-test-password");
  await page.getByTestId("button-local-login").click();
  await expect(page.locator(".driver-app")).toBeVisible();
}

async function seedLegacyPinVault(page: Page, userId: string) {
  await page.evaluate((ownerId) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open("global-express-driver-vault", 1);
    open.onupgradeneeded = () => {
      const database = open.result;
      if (!database.objectStoreNames.contains("metadata")) database.createObjectStore("metadata", { keyPath: "key" });
      if (!database.objectStoreNames.contains("records")) database.createObjectStore("records", { keyPath: "key" });
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const database = open.result;
      const transaction = database.transaction(["metadata", "records"], "readwrite");
      transaction.objectStore("metadata").put({
        key: "metadata",
        userId: ownerId,
        salt: new Uint8Array(16).buffer,
        verifier: { key: "verifier", iv: new Uint8Array(12).buffer, ciphertext: new Uint8Array([1]).buffer },
        lastOnlineAt: Date.now(),
      });
      transaction.objectStore("records").put({
        key: "queue",
        iv: new Uint8Array(12).buffer,
        ciphertext: new Uint8Array([1]).buffer,
      });
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
  }), userId);
}

test("the synced legacy PIN cache is cleared for its owner and replaced with device-managed access", async ({ page }) => {
  await stubDriverApi(page);
  await page.goto("http://app.localhost:4193/login");
  await seedLegacyPinVault(page, driverUser.id);
  await page.getByTestId("input-username").fill("driver");
  await page.getByTestId("input-password").fill("fake-test-password");
  await page.getByTestId("button-local-login").click();

  await expect(page.getByText(/old PIN-protected local cache was cleared after online validation/)).toBeVisible();
  await expect(page.locator("#driver-pin")).toHaveCount(0);
  await page.getByRole("checkbox", { name: /I confirmed the previous driver address/ }).check();
  await page.getByRole("button", { name: "Enable on this device" }).click();
  await expect(page.getByRole("heading", { name: "Shipments in your care" })).toBeVisible();

  const managedKeyStored = await page.evaluate(async () => new Promise<boolean>((resolve, reject) => {
    const open = indexedDB.open("global-express-driver-vault", 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const database = open.result;
      const request = database.transaction("metadata", "readonly").objectStore("metadata").get("metadata");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const result = request.result as { deviceKey?: CryptoKey } | undefined;
        database.close();
        resolve(Boolean(result?.deviceKey));
      };
    };
  }));
  expect(managedKeyStored).toBe(true);
});

test("a different driver cannot clear the previous owner's offline cache", async ({ page }) => {
  await stubDriverApi(page, { ...driverUser, id: "another-driver-test" });
  await page.goto("http://app.localhost:4193/login");
  await seedLegacyPinVault(page, driverUser.id);
  await page.getByTestId("input-username").fill("driver");
  await page.getByTestId("input-password").fill("fake-test-password");
  await page.getByTestId("button-local-login").click();

  await expect(page.getByRole("heading", { name: "This device belongs to another driver" })).toBeVisible();
  await expect(page.locator("#driver-pin")).toHaveCount(0);
  const legacyOwnerRemains = await page.evaluate(async (ownerId) => new Promise<boolean>((resolve, reject) => {
    const open = indexedDB.open("global-express-driver-vault", 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const database = open.result;
      const request = database.transaction("metadata", "readonly").objectStore("metadata").get("metadata");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const metadata = request.result as { userId?: string } | undefined;
        database.close();
        resolve(metadata?.userId === ownerId);
      };
    };
  }), driverUser.id);
  expect(legacyOwnerRemains).toBe(true);
});

test("offline work stays queued after a failed sync and the domain move unlocks only after cleanup", async ({ page, context }) => {
  const api = await stubDriverApi(page);
  await context.grantPermissions(["geolocation"], { origin: "http://app.localhost:4193" });
  await context.setGeolocation({ latitude: 40.7128, longitude: -74.006 });
  await signInDriver(page, "app.localhost");

  await expect(page.getByText(/This device creates its own encryption key/)).toBeVisible();
  await expect(page.locator("#driver-pin")).toHaveCount(0);
  const setupButton = page.getByRole("button", { name: "Enable on this device" });
  await expect(setupButton).toBeDisabled();
  await page.getByRole("checkbox", { name: /I confirmed the previous driver address/ }).check();
  await expect(setupButton).toBeEnabled();
  await setupButton.click();

  await expect(page.getByRole("heading", { name: "Shipments in your care" })).toBeVisible();
  const cutoverLink = page.locator(".origin-cutover-link");
  await expect(cutoverLink).toHaveAttribute("aria-disabled", "false");

  await context.setOffline(true);
  await expect(page.getByText("Offline mode")).toBeVisible();
  await page.getByRole("button", { name: /GE-OFFLINE-73/ }).click();
  await page.getByRole("button", { name: "Picked up" }).click();
  await expect(page.getByText("Milestone saved securely for sync.")).toBeVisible();
  await expect(page.locator(".sync-banner b")).toContainText("1 action waiting to sync");

  await page.getByLabel("Recipient name").fill("Test Recipient");
  await page.locator(".photo-upload input").setInputFiles({
    name: "delivery.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p2sAAAAASUVORK5CYII=", "base64"),
  });
  await page.locator(".signature-upload input").setInputFiles({
    name: "signature.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p2sAAAAASUVORK5CYII=", "base64"),
  });
  await expect(page.getByText(/Signature captured \(uploaded\)/)).toBeVisible();
  await page.getByRole("button", { name: "Submit proof" }).click();
  await expect(page.getByText("Proof of delivery is encrypted and queued for sync.")).toBeVisible();
  await expect(page.locator(".sync-banner b")).toContainText("2 actions waiting to sync");
  const endShiftButton = page.getByRole("button", { name: "End shift and prepare device handoff" });
  await expect(endShiftButton).toBeDisabled();
  await expect(cutoverLink).toHaveAttribute("aria-disabled", "true");

  await context.setOffline(false);
  await expect(page.getByRole("alert").filter({ hasText: "Sync failed. Pending actions and proof files remain encrypted on this device" })).toBeVisible();
  await expect(page.locator(".sync-banner b")).toContainText("2 actions waiting to sync");
  expect(api.milestonePosts()).toBe(1);
  expect(api.proofPosts()).toBe(0);

  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByText("Offline actions synchronized. Synced proof files were removed from this device.")).toBeVisible();
  await expect(page.locator(".sync-banner")).toHaveCount(0);
  await expect(endShiftButton).toBeEnabled();
  await expect(cutoverLink).toHaveAttribute("aria-disabled", "false");
  expect(api.milestonePosts()).toBe(2);
  expect(api.proofPosts()).toBe(1);

  const queueRecordRemains = await page.evaluate(async () => new Promise<boolean>((resolve, reject) => {
    const open = indexedDB.open("global-express-driver-vault");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const database = open.result;
      if (!database.objectStoreNames.contains("records")) {
        database.close();
        resolve(false);
        return;
      }
      const request = database.transaction("records", "readonly").objectStore("records").get("queue");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        database.close();
        resolve(Boolean(request.result));
      };
    };
  }));
  expect(queueRecordRemains).toBe(false);

  await cutoverLink.click();
  await expect(page).toHaveURL("http://connected.localhost:4193/driver");
  await expect(page.locator(".vault-card h1")).toHaveText("Enable offline access", { timeout: 15_000 });
  await expect(page.locator(".origin-vault-warning")).toContainText("This driver address has separate browser storage");
  await expect(page.locator(".origin-vault-warning")).toContainText("Queued milestones, proof photos and signatures on the previous address do not transfer");
  await expect(page.getByRole("checkbox", { name: /I confirmed the previous driver address/ })).toBeVisible();
});

test("encrypted milestones and proof survive an app restart and retry until accepted", async ({ page, context }) => {
  const api = await stubRestartableDriverApi(context);
  await context.grantPermissions(["geolocation"], { origin: "http://app.localhost:4193" });
  await context.setGeolocation({ latitude: 40.7128, longitude: -74.006 });
  await signInDriver(page, "app.localhost");

  await page.getByRole("checkbox", { name: /I confirmed the previous driver address/ }).check();
  await expect(page.locator("#driver-pin")).toHaveCount(0);
  await page.getByRole("button", { name: "Enable on this device" }).click();
  await expect(page.getByRole("heading", { name: "Shipments in your care" })).toBeVisible();

  await context.setOffline(true);
  await expect(page.getByText("Offline mode")).toBeVisible();
  await page.getByRole("button", { name: /GE-OFFLINE-73/ }).click();
  await page.getByRole("button", { name: "Picked up" }).click();
  await expect(page.getByText("Milestone saved securely for sync.")).toBeVisible();
  await page.getByLabel("Recipient name").fill("Test Recipient");
  await page.locator(".photo-upload input").setInputFiles({
    name: "delivery.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p2sAAAAASUVORK5CYII=", "base64"),
  });
  await page.locator(".signature-upload input").setInputFiles({
    name: "signature.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p2sAAAAASUVORK5CYII=", "base64"),
  });
  await expect(page.getByText(/Signature captured \(uploaded\)/)).toBeVisible();
  await page.getByRole("button", { name: "Submit proof" }).click();
  await expect(page.getByText("Proof of delivery is encrypted and queued for sync.")).toBeVisible();
  await expect(page.locator(".sync-banner b")).toContainText("2 actions waiting to sync");

  await page.close();
  let reopenedPage = await reopenDriverApp(context);
  await expect(reopenedPage.getByRole("alert").filter({ hasText: "Some actions synced, but others did not" })).toBeVisible();
  await expect(reopenedPage.locator(".sync-banner b")).toContainText("1 action waiting to sync");
  await context.setOffline(true);
  await expect(reopenedPage.getByText("Offline mode")).toBeVisible();
  await expect(reopenedPage.locator(".sync-banner b")).toContainText("1 action waiting to sync");

  expect(api.milestonePosts()).toBe(1);
  expect(api.proofPosts()).toBe(1);
  expect(await hasEncryptedQueueRecord(reopenedPage)).toBe(true);

  const failedProofPayload = api.proofPayloads()[0] as Record<string, unknown>;
  expect(failedProofPayload).toMatchObject({
    photoDataUrl: expect.stringContaining("data:image/png;base64,"),
    signatureDataUrl: expect.stringContaining("data:image/png;base64,"),
  });

  await context.setOffline(false);
  await expect(reopenedPage.getByText("Offline actions synchronized. Synced proof files were removed from this device.")).toBeVisible();
  await expect(reopenedPage.locator(".sync-banner")).toHaveCount(0);
  expect(api.milestonePosts()).toBe(1);
  expect(api.proofPosts()).toBe(2);
  expect(api.proofPayloads()[1]).toEqual(failedProofPayload);
  expect(await hasEncryptedQueueRecord(reopenedPage)).toBe(false);
});

test("the new driver origin requires explicit sync confirmation before managed-vault setup", async ({ page }) => {
  await stubDriverApi(page);
  await signInDriver(page, "connected.localhost");
  await expect(page.getByRole("heading", { name: "Enable offline access" })).toBeVisible();
  await expect(page.locator(".origin-vault-warning")).toContainText("This driver address has separate browser storage");
  await expect(page.locator(".origin-vault-warning")).toContainText("Queued milestones, proof photos and signatures on the previous address do not transfer");

  const setupButton = page.getByRole("button", { name: "Enable on this device" });
  await expect(setupButton).toBeDisabled();
  await expect(page.locator("#driver-pin")).toHaveCount(0);
  await expect(setupButton).toBeDisabled();
  await page.getByRole("checkbox", { name: /I confirmed the previous driver address/ }).check();
  await expect(setupButton).toBeEnabled();
  await setupButton.click();
  await expect(page.getByRole("heading", { name: "Shipments in your care" })).toBeVisible();
  await expect(page.locator(".sync-banner")).toHaveCount(0);
});
