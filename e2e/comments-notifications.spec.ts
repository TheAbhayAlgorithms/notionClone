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
  await page.getByTestId("workspace-name-input").fill("Comments Space");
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

test("comment, reply, resolve, and @mention notification inbox", async ({ page, browser }) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const ownerEmail = `c-owner-${suffix}@example.com`;
  const memberEmail = `c-member-${suffix}@example.com`;

  // 1. Pre-create User B
  const ctxB = await browser.newContext();
  const pageB = await ctxB.newPage();
  await signUpAndCreateWorkspace(pageB, memberEmail);

  // 2. Owner creates page and shares with User B (comment/edit)
  await signUpAndCreateWorkspace(page, ownerEmail);
  await page.getByTestId("create-root-page").click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);

  await page.getByTestId("page-share-button").click();
  await page.getByTestId("share-invite-email").fill(memberEmail);
  await page.getByTestId("share-invite-level").selectOption("edit");
  await page.getByTestId("share-invite-submit").click();
  await expect(page.getByTestId(`share-perm-row-${memberEmail}`)).toBeVisible();
  await page.getByRole("button", { name: "Close share dialog" }).click();

  // 3. Owner creates a comment mentioning User B
  await page.reload();
  const mentionChip = page.getByTestId(`comment-mention-member-${memberEmail}`).first();
  await expect(mentionChip).toBeVisible();
  await mentionChip.click();
  await page.getByTestId("new-comment-input").first().fill("Please review this section");
  await page.getByTestId("submit-comment-button").first().click();

  const thread = page.locator('[data-testid^="comment-thread-"]').first();
  await expect(thread).toBeVisible();
  await expect(thread).toContainText("Please review this section");

  // 4. Owner replies to the comment thread
  await thread.locator('[data-testid^="reply-button-"]').click();
  await thread.locator('[data-testid^="reply-input-"]').fill("Following up on this");
  await thread.locator('[data-testid^="reply-submit-"]').click();
  await expect(thread).toContainText("Following up on this");

  // 5. Owner resolves the comment thread
  await thread.locator('[data-testid^="resolve-comment-"]').click();
  await expect(thread.locator('[data-testid^="comment-resolved-badge-"]')).toBeVisible();

  // 6. User B signs in and checks Notifications Inbox -> sees unread badge & mention notification
  await signInExistingUser(pageB, memberEmail);
  await expect(pageB.getByTestId("notifications-unread-badge")).toBeVisible({ timeout: 8000 });
  await pageB.getByTestId("notifications-inbox-button").click();
  await expect(pageB.getByTestId("notifications-inbox-popover")).toBeVisible();
  await pageB.getByTestId("inbox-tab-mentions").click();
  await expect(pageB.getByTestId("notifications-inbox-popover")).toContainText(
    "Please review this section"
  );

  await ctxB.close();
});
