import { expect, test } from "@playwright/test";

test.describe("Offline Support & Mobile (M18)", () => {
  test("edits offline, reconnects, and verifies Yjs merge", async ({ page, context }) => {
    const email = `m18-offline-${Date.now()}@example.com`;
    await page.goto("/sign-in");
    await page.getByTestId("email-input").fill(email);
    await page.getByRole("button", { name: "Continue with Email" }).click();
    await expect(page.getByTestId("magic-link-sent")).toBeVisible();

    const mlRes = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
    expect(mlRes.ok()).toBeTruthy();
    const { url } = (await mlRes.json()) as { url: string };
    await page.goto(url);

    await page.waitForURL("**/onboarding");
    await page.getByTestId("workspace-name-input").fill("Offline Space");
    await page.getByTestId("create-workspace-submit").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+$/);

    await page.getByTestId("create-root-page").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);

    await expect(page.getByTestId("collab-connection-status")).toHaveText("Connected", {
      timeout: 10000,
    });
    const editor = page.locator(".ProseMirror").first();
    await editor.click();
    await editor.fill("Online base text");
    await page.waitForTimeout(500);

    // Go offline
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(page.getByTestId("offline-sync-indicator")).toContainText("Offline");

    await editor.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" + offline edit");
    await expect(editor).toContainText("offline edit");

    // Reconnect and verify merge & persistence across reload
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.getByTestId("collab-connection-status")).toHaveText("Connected", {
      timeout: 15000,
    });
    await page.waitForTimeout(600);

    await page.reload();
    await expect(page.locator(".ProseMirror").first()).toContainText("Online base text");
    await expect(page.locator(".ProseMirror").first()).toContainText("offline edit");
  });

  test("renders mobile bottom nav, mobile database card list, and Quick Capture /capture", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });

    const email = `m18-mobile-${Date.now()}@example.com`;
    await page.goto("/sign-in");
    await page.getByTestId("email-input").fill(email);
    await page.getByRole("button", { name: "Continue with Email" }).click();
    await expect(page.getByTestId("magic-link-sent")).toBeVisible();

    const mlRes = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
    expect(mlRes.ok()).toBeTruthy();
    const { url } = (await mlRes.json()) as { url: string };
    await page.goto(url);

    await page.waitForURL("**/onboarding");
    await page.getByTestId("workspace-name-input").fill("Mobile Space");
    await page.getByTestId("create-workspace-submit").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+$/);
    const workspaceId = page.url().split("/w/")[1]!.split("/")[0]!;

    // Mobile bottom navigation should be visible
    await expect(page.getByTestId("mobile-bottom-nav")).toBeVisible();

    // Create a database + row and verify mobile card list renders
    const dbRes = await page.request.post(`/api/workspaces/${workspaceId}/databases`, {
      data: { title: "Mobile DB" },
    });
    expect(dbRes.ok()).toBeTruthy();
    const createdDb = (await dbRes.json()) as { database: { id: string } };

    const rowRes = await page.request.post(
      `/api/workspaces/${workspaceId}/databases/${createdDb.database.id}/rows`,
      { data: { title: "Mobile Card Item" } }
    );
    expect(rowRes.ok()).toBeTruthy();

    await page.goto(`/w/${workspaceId}/${createdDb.database.id}`);
    await expect(page.getByTestId("mobile-table-card-list")).toBeVisible();
    await expect(page.getByTestId("mobile-table-card-list")).toContainText("Mobile Card Item");

    // Navigate to Quick Capture via mobile bottom nav
    await page.getByTestId("mobile-nav-capture").click();
    await page.waitForURL("**/capture*");
    await page.getByTestId("capture-title-input").fill("Mobile Idea");
    await page.getByTestId("capture-text-input").fill("Captured from mobile nav");
    await page.getByTestId("capture-submit-button").click();

    await expect(page.getByTestId("capture-success-banner")).toBeVisible();
    await page.getByTestId("capture-open-inbox-link").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
    await expect(page.locator(".ProseMirror").first()).toContainText("Captured from mobile nav");
  });
});
