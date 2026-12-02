import { expect, test, type Page } from "@playwright/test";

async function signUpWithMagicLink(page: Page, email: string, callbackUrl = "/") {
  const signInUrl =
    callbackUrl === "/" ? "/sign-in" : `/sign-in?callbackUrl=${encodeURIComponent(callbackUrl)}`;
  await page.goto(signInUrl);
  await page.getByTestId("email-input").fill(email);
  await page.getByRole("button", { name: "Continue with Email" }).click();
  await expect(page.getByTestId("magic-link-sent")).toBeVisible();

  const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  expect(res.ok()).toBe(true);
  const { url } = (await res.json()) as { url: string };
  await page.goto(url);
}

test("sign-up, onboarding, workspace create, and invite accept flow", async ({ browser }) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const ownerEmail = `owner-${suffix}@example.com`;
  const inviteeEmail = `invitee-${suffix}@example.com`;

  const ownerContext = await browser.newContext();
  const ownerPage = await ownerContext.newPage();

  // 1. Owner signs up via email magic link -> lands on onboarding
  await signUpWithMagicLink(ownerPage, ownerEmail);
  await expect(ownerPage).toHaveURL(/\/onboarding$/);
  await expect(ownerPage.getByTestId("onboarding-card")).toBeVisible();

  // 2. Owner creates personal workspace via onboarding
  await ownerPage.getByRole("radio", { name: "Select icon 🚀" }).click();
  await ownerPage.getByTestId("workspace-name-input").fill("Owner Space");
  await ownerPage.getByTestId("create-workspace-submit").click();

  await expect(ownerPage).toHaveURL(/\/w\/[0-9a-f-]+$/);
  await expect(ownerPage.getByRole("heading", { name: /Owner Space/ })).toBeVisible();
  const ownerSpaceUrl = ownerPage.url();

  // 3. Owner creates a second workspace via the sidebar workspace switcher
  await ownerPage.getByTestId("workspace-switcher-trigger").click();
  await ownerPage.getByTestId("new-workspace-button").click();
  await ownerPage.getByTestId("switcher-new-workspace-name").fill("Team Hub");
  await ownerPage.getByTestId("switcher-create-workspace-submit").click();

  await expect(ownerPage).not.toHaveURL(ownerSpaceUrl);
  await expect(ownerPage).toHaveURL(/\/w\/[0-9a-f-]+$/);
  await expect(ownerPage.getByRole("heading", { name: /Team Hub/ })).toBeVisible();
  const teamHubUrl = ownerPage.url();

  // 4. Owner navigates to Members and invites invitee
  await ownerPage.getByRole("link", { name: "Members", exact: true }).click();
  await expect(ownerPage).toHaveURL(`${teamHubUrl}/members`);

  await ownerPage.getByTestId("invite-email-input").fill(inviteeEmail);
  await ownerPage.getByTestId("invite-role-select").selectOption("member");
  await ownerPage.getByTestId("invite-submit-button").click();

  const inviteLinkCode = ownerPage.getByTestId(`invite-link-${inviteeEmail}`);
  await expect(inviteLinkCode).toBeVisible();
  const invitePath = (await inviteLinkCode.textContent())?.trim() ?? "";
  expect(invitePath).toMatch(/^\/invite\/[0-9a-f]+$/);

  // 5. Invitee signs up in a separate context and accepts the invite
  const inviteeContext = await browser.newContext();
  const inviteePage = await inviteeContext.newPage();

  await signUpWithMagicLink(inviteePage, inviteeEmail, invitePath);
  await expect(inviteePage).toHaveURL(new RegExp(`${invitePath}$`));
  await expect(inviteePage.getByTestId("accept-invite-card")).toContainText("Team Hub");

  await inviteePage.getByTestId("accept-invite-button").click();
  await expect(inviteePage).toHaveURL(teamHubUrl);
  await expect(inviteePage.getByTestId("workspace-heading")).toContainText("Team Hub");

  await ownerContext.close();
  await inviteeContext.close();
});
