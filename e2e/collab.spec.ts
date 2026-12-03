import { expect, test, type Page } from "@playwright/test";

async function signUpAndCreateWorkspace(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByTestId("email-input").fill(email);
  await page.getByRole("button", { name: "Continue with Email" }).click();
  await expect(page.getByTestId("magic-link-sent")).toBeVisible();

  const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  expect(res.ok()).toBe(true);
  const { url } = (await res.json()) as { url: string };
  await page.goto(url);

  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByTestId("workspace-name-input").fill("Collab Space");
  await page.getByTestId("create-workspace-submit").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/);
}

async function signInExistingUser(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByTestId("email-input").fill(email);
  await page.getByRole("button", { name: "Continue with Email" }).click();
  await expect(page.getByTestId("magic-link-sent")).toBeVisible();

  const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  expect(res.ok()).toBe(true);
  const { url } = (await res.json()) as { url: string };
  await page.goto(url);
}

test("two clients type into the same page, converge, and resync after reconnect", async ({
  page,
  browser,
}) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const ownerEmail = `collab-a-${suffix}@example.com`;
  const editorEmail = `collab-b-${suffix}@example.com`;

  // 1. Pre-create User B in separate context
  const ctxB = await browser.newContext();
  const pageB = await ctxB.newPage();
  await signUpAndCreateWorkspace(pageB, editorEmail);

  // 2. User A creates a workspace & page, and invites User B as "edit"
  await signUpAndCreateWorkspace(page, ownerEmail);
  await page.getByTestId("create-root-page").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  const sharedPageUrl = page.url();

  await page.getByTestId("page-share-button").click();
  await page.getByTestId("share-invite-email").fill(editorEmail);
  await page.getByTestId("share-invite-level").selectOption("edit");
  await page.getByTestId("share-invite-submit").click();
  await expect(page.getByTestId(`share-perm-row-${editorEmail}`)).toBeVisible();
  await page.getByRole("button", { name: "Close share dialog" }).click();

  await expect(page.getByTestId("collab-connection-status").first()).toHaveText("Connected", {
    timeout: 10000,
  });

  // 3. User B signs in and opens the exact same page
  await signInExistingUser(pageB, editorEmail);
  await pageB.goto(sharedPageUrl);
  await expect(pageB.getByTestId("collab-connection-status").first()).toHaveText("Connected", {
    timeout: 10000,
  });

  // 4. Both users type concurrently and converge
  const editorA = page.getByTestId("block-editor").locator(".ProseMirror").first();
  const editorB = pageB.getByTestId("block-editor").locator(".ProseMirror").first();

  await editorA.click();
  await editorA.type("AlphaLine ");
  await expect(editorB).toContainText("AlphaLine", { timeout: 5000 });

  await editorB.click();
  await editorB.press("End");
  await editorB.type("BetaLine");
  await expect(editorA).toContainText("BetaLine", { timeout: 5000 });

  // 5. Reconnect test: User B goes offline, edits locally, then reconnects
  await ctxB.setOffline(true);
  await editorB.type(" OfflineSync");
  await ctxB.setOffline(false);

  await expect(editorA).toContainText("OfflineSync", { timeout: 5000 });

  await ctxB.close();
});
