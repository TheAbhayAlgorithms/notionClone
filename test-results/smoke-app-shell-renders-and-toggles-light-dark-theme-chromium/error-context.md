# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: smoke.spec.ts >> app shell renders and toggles light/dark theme
- Location: e2e/smoke.spec.ts:3:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByTestId('app-sidebar')
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByTestId('app-sidebar') with timeout 5000ms
  - waiting for getByTestId('app-sidebar')

```

```yaml
- banner:
  - navigation "Primary navigation":
    - link "PollPulse":
      - /url: /
    - link "Join with code":
      - /url: /join
    - link "My polls":
      - /url: /dashboard
    - 'button "Switch theme (current: system)"'
    - link "Sign in":
      - /url: /sign-in
- main:
  - heading "PollPulse" [level=1]
  - paragraph: Create a live poll in seconds and share it with a short link or QR code.
  - region "Poll templates":
    - text: Quick templates
    - button "Quick yes/no"
    - button "Team lunch"
    - button "Retro mood"
    - button "Feature priority"
    - button "Meeting time vibe check"
    - button "Quiz question"
    - button "Word cloud icebreaker"
    - button "NPS 0-10"
  - text: Question 0/300
  - textbox "Question":
    - /placeholder: Ask a question...
  - text: Poll type
  - radiogroup "Poll type":
    - radio "Single choice" [checked]
    - radio "Multiple choice"
    - radio "Ranked"
    - radio "Word cloud"
    - radio "Free text"
  - group "Options":
    - text: Options
    - button "Reorder option 1"
    - text: Option 1
    - textbox "Option 1"
    - button "Reorder option 2"
    - text: Option 2
    - textbox "Option 2"
    - status
    - button "Add option"
  - button "Advanced settings"
  - button "Create Poll"
- contentinfo:
  - text: PollPulse — Real-time polling
  - link "Create":
    - /url: /
  - link "Join":
    - /url: /join
  - link "API Docs":
    - /url: /docs
- alert
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test("app shell renders and toggles light/dark theme", async ({ page }) => {
  4  |   await page.goto("/");
  5  | 
> 6  |   await expect(page.getByTestId("app-sidebar")).toBeVisible();
     |                                                 ^ Error: expect(locator).toBeVisible() failed
  7  |   await expect(page.getByTestId("app-topbar")).toBeVisible();
  8  |   await expect(page.getByTestId("app-main")).toBeVisible();
  9  |   await expect(page.getByRole("heading", { name: "Welcome to NotionClone" })).toBeVisible();
  10 | 
  11 |   const html = page.locator("html");
  12 |   const initialHasDark = await html.evaluate((el) => el.classList.contains("dark"));
  13 | 
  14 |   await page.getByTestId("theme-toggle").click();
  15 | 
  16 |   await expect
  17 |     .poll(() => html.evaluate((el) => el.classList.contains("dark")))
  18 |     .toBe(!initialHasDark);
  19 | });
  20 | 
```