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
Error: strict mode violation: getByTestId('app-sidebar') resolved to 2 elements:
    1) <aside data-testid="app-sidebar" aria-label="Workspace sidebar" class="fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground transition-all duration-200 md:static translate-x-0">…</aside> aka getByRole('complementary', { name: 'Workspace sidebar' })
    2) <aside data-testid="app-sidebar" aria-label="Workspace sidebar" class="fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground transition-all duration-200 md:static translate-x-0">…</aside> aka getByTestId('app-sidebar').nth(1)

Call log:
  - Expect "toBeVisible" getByTestId('app-sidebar') with timeout 5000ms
  - waiting for getByTestId('app-sidebar')

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e2]:
    - complementary "Workspace sidebar" [ref=e3]:
      - generic [ref=e4]:
        - generic [ref=e5]: NotionClone
        - button "Collapse sidebar" [ref=e6] [cursor=pointer]
      - paragraph [ref=e11]: Sign in to access your workspaces, members, and settings.
    - generic [ref=e12]:
      - banner [ref=e13]:
        - generic [ref=e14]: Workspace
        - button "Toggle theme" [ref=e17] [cursor=pointer]
      - main [ref=e20]:
        - generic [ref=e21]: Loading...
  - alert [ref=e22]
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