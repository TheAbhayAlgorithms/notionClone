# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth-workspaces.spec.ts >> sign-up, onboarding, workspace create, and invite accept flow
- Location: e2e/auth-workspaces.spec.ts:17:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: true
Received: false
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e3]:
    - generic [ref=e4]:
      - heading "Check your email" [level=3] [ref=e9]
      - paragraph [ref=e10]:
        - text: We sent a magic link to
        - strong [ref=e11]: owner-1796355632097-6904@example.com
        - text: . Click the link to sign in.
    - button "Use a different email" [ref=e13] [cursor=pointer]
  - button "Open Next.js Dev Tools" [ref=e19] [cursor=pointer]
  - alert [ref=e23]
```

# Test source

```ts
  1  | import { expect, test, type Page } from "@playwright/test";
  2  | 
  3  | async function signUpWithMagicLink(page: Page, email: string, callbackUrl = "/") {
  4  |   const signInUrl =
  5  |     callbackUrl === "/" ? "/sign-in" : `/sign-in?callbackUrl=${encodeURIComponent(callbackUrl)}`;
  6  |   await page.goto(signInUrl);
  7  |   await page.getByTestId("email-input").fill(email);
  8  |   await page.getByRole("button", { name: "Continue with Email" }).click();
  9  |   await expect(page.getByTestId("magic-link-sent")).toBeVisible();
  10 | 
  11 |   const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
> 12 |   expect(res.ok()).toBe(true);
     |                    ^ Error: expect(received).toBe(expected) // Object.is equality
  13 |   const { url } = (await res.json()) as { url: string };
  14 |   await page.goto(url);
  15 | }
  16 | 
  17 | test("sign-up, onboarding, workspace create, and invite accept flow", async ({ browser }) => {
  18 |   const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  19 |   const ownerEmail = `owner-${suffix}@example.com`;
  20 |   const inviteeEmail = `invitee-${suffix}@example.com`;
  21 | 
  22 |   const ownerContext = await browser.newContext();
  23 |   const ownerPage = await ownerContext.newPage();
  24 | 
  25 |   // 1. Owner signs up via email magic link -> lands on onboarding
  26 |   await signUpWithMagicLink(ownerPage, ownerEmail);
  27 |   await expect(ownerPage).toHaveURL(/\/onboarding$/);
  28 |   await expect(ownerPage.getByTestId("onboarding-card")).toBeVisible();
  29 | 
  30 |   // 2. Owner creates personal workspace via onboarding
  31 |   await ownerPage.getByRole("radio", { name: "Select icon 🚀" }).click();
  32 |   await ownerPage.getByTestId("workspace-name-input").fill("Owner Space");
  33 |   await ownerPage.getByTestId("create-workspace-submit").click();
  34 | 
  35 |   await expect(ownerPage).toHaveURL(/\/w\/[0-9a-f-]+$/);
  36 |   await expect(ownerPage.getByRole("heading", { name: /Owner Space/ })).toBeVisible();
  37 |   const ownerSpaceUrl = ownerPage.url();
  38 | 
  39 |   // 3. Owner creates a second workspace via the sidebar workspace switcher
  40 |   await ownerPage.getByTestId("workspace-switcher-trigger").click();
  41 |   await ownerPage.getByTestId("new-workspace-button").click();
  42 |   await ownerPage.getByTestId("switcher-new-workspace-name").fill("Team Hub");
  43 |   await ownerPage.getByTestId("switcher-create-workspace-submit").click();
  44 | 
  45 |   await expect(ownerPage).not.toHaveURL(ownerSpaceUrl);
  46 |   await expect(ownerPage).toHaveURL(/\/w\/[0-9a-f-]+$/);
  47 |   await expect(ownerPage.getByRole("heading", { name: /Team Hub/ })).toBeVisible();
  48 |   const teamHubUrl = ownerPage.url();
  49 | 
  50 |   // 4. Owner navigates to Members and invites invitee
  51 |   await ownerPage.getByRole("link", { name: "Members", exact: true }).click();
  52 |   await expect(ownerPage).toHaveURL(`${teamHubUrl}/members`);
  53 | 
  54 |   await ownerPage.getByTestId("invite-email-input").fill(inviteeEmail);
  55 |   await ownerPage.getByTestId("invite-role-select").selectOption("member");
  56 |   await ownerPage.getByTestId("invite-submit-button").click();
  57 | 
  58 |   const inviteLinkCode = ownerPage.getByTestId(`invite-link-${inviteeEmail}`);
  59 |   await expect(inviteLinkCode).toBeVisible();
  60 |   const invitePath = (await inviteLinkCode.textContent())?.trim() ?? "";
  61 |   expect(invitePath).toMatch(/^\/invite\/[0-9a-f]+$/);
  62 | 
  63 |   // 5. Invitee signs up in a separate context and accepts the invite
  64 |   const inviteeContext = await browser.newContext();
  65 |   const inviteePage = await inviteeContext.newPage();
  66 | 
  67 |   await signUpWithMagicLink(inviteePage, inviteeEmail, invitePath);
  68 |   await expect(inviteePage).toHaveURL(new RegExp(`${invitePath}$`));
  69 |   await expect(inviteePage.getByTestId("accept-invite-card")).toContainText("Team Hub");
  70 | 
  71 |   await inviteePage.getByTestId("accept-invite-button").click();
  72 |   await expect(inviteePage).toHaveURL(teamHubUrl);
  73 |   await expect(inviteePage.getByTestId("workspace-heading")).toContainText("Team Hub");
  74 | 
  75 |   await ownerContext.close();
  76 |   await inviteeContext.close();
  77 | });
  78 | 
```