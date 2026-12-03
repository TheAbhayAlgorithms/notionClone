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
  await page.getByTestId("workspace-name-input").fill("Sharing Space");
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

test("guest access, public share link with noindex, and revoke", async ({ page, browser }) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const ownerEmail = `owner-${suffix}@example.com`;
  const guestEmail = `guest-${suffix}@example.com`;

  // 1. Pre-create guest user in another context
  const guestCtx = await browser.newContext();
  const guestPage = await guestCtx.newPage();
  await signUpAndCreateWorkspace(guestPage, guestEmail);

  // 2. Owner creates a workspace & page with content
  await signUpAndCreateWorkspace(page, ownerEmail);
  await page.getByTestId("create-root-page").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
  const pageUrl = page.url();
  const parts = pageUrl.split("/");
  const pageId = parts.pop()!;
  const workspaceId = parts[parts.length - 1]!;

  await page.getByRole("textbox", { name: "Page title" }).fill("Secret Roadmap");
  await expect(page.getByTestId("page-save-status").first()).toHaveText("Saved", { timeout: 6000 });

  const editor = page.getByTestId("block-editor").locator(".ProseMirror").first();
  await editor.click();
  await editor.type("Launch Q1 confidential plan");
  await expect(page.getByTestId("page-save-status").first()).toHaveText("Saved", { timeout: 6000 });

  // 3. Owner opens Share dialog -> restricts access, invites guest as "view", enables Share to web
  await page.getByTestId("page-share-button").click();
  await expect(page.getByTestId("share-dialog")).toBeVisible();

  await page.getByTestId("share-restrict-toggle").click();
  await expect(page.getByTestId("share-restricted-badge")).toBeVisible();

  await page.getByTestId("share-invite-email").fill(guestEmail);
  await page.getByTestId("share-invite-level").selectOption("view");
  await page.getByTestId("share-invite-submit").click();
  await expect(page.getByTestId(`share-perm-row-${guestEmail}`)).toBeVisible();

  await page.getByTestId("share-web-toggle").click();
  await expect(page.getByTestId("share-web-url")).toBeVisible();
  const webPath = await page.getByTestId("share-web-url").inputValue();
  expect(webPath).toMatch(/^\/share\/.+/);

  // 4. Unauthenticated context visits public link -> renders read-only with noindex
  const anonCtx = await browser.newContext();
  const anonPage = await anonCtx.newPage();
  await anonPage.goto(webPath);
  await expect(anonPage.getByTestId("public-page-title")).toHaveText("Secret Roadmap");
  await expect(anonPage.getByTestId("public-page-body")).toContainText(
    "Launch Q1 confidential plan"
  );
  const robotsMeta = await anonPage.locator('meta[name="robots"]').getAttribute("content");
  expect(robotsMeta).toContain("noindex");

  // 5. Guest user (view-only) can GET the page API, but PATCH returns 403
  await signInExistingUser(guestPage, guestEmail);
  const getRes = await guestPage.request.get(`/api/workspaces/${workspaceId}/pages/${pageId}`);
  expect(getRes.status()).toBe(200);
  const patchRes = await guestPage.request.patch(`/api/workspaces/${workspaceId}/pages/${pageId}`, {
    data: { title: "Hacked" },
  });
  expect(patchRes.status()).toBe(403);

  // 6. Owner revokes Share to web -> unauthenticated visit now 404s
  await page.getByTestId("share-web-toggle").click();
  await expect(page.getByTestId("share-web-url")).toBeHidden();
  await anonPage.goto(webPath);
  await expect(anonPage.getByTestId("public-shared-page")).toBeHidden();
  await expect(anonPage.locator("body")).toContainText("404");

  await anonCtx.close();
  await guestCtx.close();
});
