# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: public-api-integrations.spec.ts >> Public API v1, Webhooks & Integrations (M17) >> creates Bearer token in Settings, enforces scopes on /api/v1, creates webhook, and renders /docs
- Location: e2e/public-api-integrations.spec.ts:4:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 500
```

# Page snapshot

```yaml
- generic [ref=f3e1]:
  - generic [ref=f3e2]:
    - complementary "Workspace sidebar" [ref=f3e3]:
      - generic [ref=f3e4]:
        - button "📝 API Space" [ref=f3e6] [cursor=pointer]:
          - generic [ref=f3e7]:
            - generic [ref=f3e8]: 📝
            - generic [ref=f3e9]: API Space
        - button "Collapse sidebar" [ref=f3e13] [cursor=pointer]
      - generic [ref=f3e17]:
        - navigation "Workspace navigation" [ref=f3e18]:
          - button "Search ⌘K" [ref=f3e19] [cursor=pointer]:
            - generic [ref=f3e20]: Search
            - generic [ref=f3e25]: ⌘K
          - link "Overview" [ref=f3e26] [cursor=pointer]:
            - /url: /w/443b9dac-f2d7-4b16-bfa2-ee8b35fef56a
          - link "Templates" [ref=f3e31] [cursor=pointer]:
            - /url: /w/443b9dac-f2d7-4b16-bfa2-ee8b35fef56a/templates
          - link "Members" [ref=f3e37] [cursor=pointer]:
            - /url: /w/443b9dac-f2d7-4b16-bfa2-ee8b35fef56a/members
          - link "Settings" [ref=f3e44] [cursor=pointer]:
            - /url: /w/443b9dac-f2d7-4b16-bfa2-ee8b35fef56a/settings
        - generic [ref=f3e49]:
          - generic [ref=f3e50]:
            - generic [ref=f3e51]:
              - generic [ref=f3e52]: Pages
              - generic [ref=f3e53]:
                - button "New database" [ref=f3e54] [cursor=pointer]
                - button "New page" [ref=f3e59] [cursor=pointer]
            - button "Create your first page" [ref=f3e61] [cursor=pointer]
            - generic: Drop here to move to root
            - status [ref=f3e65]
          - generic [ref=f3e66]:
            - button "Import & Export" [ref=f3e67] [cursor=pointer]
            - button "Trash" [ref=f3e71] [cursor=pointer]
      - generic [ref=f3e75]:
        - generic [ref=f3e76]:
          - generic "m17-1796635422437@example.com" [ref=f3e77]: M
          - paragraph [ref=f3e79]: m17-1796635422437@example.com
        - button "Sign out" [ref=f3e80] [cursor=pointer]
    - generic [ref=f3e84]:
      - banner [ref=f3e85]:
        - generic [ref=f3e86]: 📝 API Space
        - generic [ref=f3e88]:
          - button "Search ⌘K" [ref=f3e89] [cursor=pointer]:
            - generic [ref=f3e93]: Search
            - generic [ref=f3e94]: ⌘K
          - button "Keyboard shortcuts" [ref=f3e95] [cursor=pointer]
          - button "Notifications inbox" [ref=f3e100] [cursor=pointer]
          - button "Toggle theme" [ref=f3e104] [cursor=pointer]
      - main [ref=f3e107]:
        - generic [ref=f3e108]:
          - generic [ref=f3e109]:
            - heading "Settings" [level=1] [ref=f3e110]
            - paragraph [ref=f3e111]: Manage your account profile and workspace preferences.
          - generic [ref=f3e112]:
            - generic [ref=f3e113]:
              - heading "Profile" [level=3] [ref=f3e114]
              - paragraph [ref=f3e115]: Signed in as m17-1796635422437@example.com
            - generic [ref=f3e116]:
              - generic [ref=f3e117]:
                - generic "m17-1796635422437@example.com" [ref=f3e118]: M
                - generic [ref=f3e119]:
                  - generic [ref=f3e120] [cursor=pointer]: Upload avatar
                  - paragraph [ref=f3e124]: PNG, JPEG, WebP, or GIF up to 2 MB.
              - generic [ref=f3e125]:
                - generic [ref=f3e126]:
                  - text: Display name
                  - textbox "Display name" [ref=f3e127]:
                    - /placeholder: Your name
                - button "Save profile" [ref=f3e129] [cursor=pointer]
          - generic [ref=f3e130]:
            - generic [ref=f3e131]:
              - heading "Workspace" [level=3] [ref=f3e132]
              - paragraph [ref=f3e133]: Rename your workspace or change its icon.
            - generic [ref=f3e134]:
              - generic [ref=f3e135]:
                - generic [ref=f3e136]:
                  - generic [ref=f3e137]:
                    - text: Icon
                    - textbox "Icon" [ref=f3e138]: 📝
                  - generic [ref=f3e139]:
                    - text: Workspace name
                    - textbox "Workspace name" [ref=f3e140]: API Space
                - button "Save workspace" [ref=f3e142] [cursor=pointer]
              - generic [ref=f3e144]:
                - generic [ref=f3e145]:
                  - paragraph [ref=f3e146]: Delete workspace
                  - paragraph [ref=f3e147]: Permanently deletes this workspace and all memberships. Owner only.
                - button "Delete workspace" [ref=f3e148] [cursor=pointer]
          - generic [ref=f3e152]:
            - generic [ref=f3e154]:
              - generic [ref=f3e155]:
                - heading "Integrations & Public API" [level=3] [ref=f3e156]
                - paragraph [ref=f3e157]: Manage Bearer tokens, webhooks, and external integrations (Slack, Google Calendar, GitHub).
              - link "API Docs" [ref=f3e158] [cursor=pointer]:
                - /url: /docs
            - generic [ref=f3e163]:
              - generic [ref=f3e164]:
                - generic [ref=f3e165]: API Bearer Tokens
                - generic [ref=f3e170]:
                  - textbox "Token name (e.g. CI Script)" [ref=f3e171]
                  - combobox [ref=f3e172]:
                    - option "Read only"
                    - option "Read & Write" [selected]
                  - textbox "Optional allowed page IDs (comma-separated)" [ref=f3e173]
                  - button "Create token" [active] [ref=f3e174] [cursor=pointer]
                - generic [ref=f3e175]:
                  - code [ref=f3e176]: ntn_1bcd777e6df938eeae9322f303090b41d243b189022154a7
                  - button [ref=f3e177] [cursor=pointer]
                - generic [ref=f3e181]:
                  - generic [ref=f3e182]:
                    - generic [ref=f3e183]:
                      - text: RW Token
                      - generic [ref=f3e184]: (ntn_1bcd777e...)
                      - text: read, write
                    - button [ref=f3e185] [cursor=pointer]
                  - generic [ref=f3e189]:
                    - generic [ref=f3e190]:
                      - text: Read Only Token
                      - generic [ref=f3e191]: (ntn_68d5c95c...)
                      - text: read
                    - button [ref=f3e192] [cursor=pointer]
              - generic [ref=f3e196]:
                - generic [ref=f3e197]: Webhooks (HMAC Signed)
                - generic [ref=f3e202]:
                  - generic [ref=f3e203]:
                    - textbox "https://example.com/webhook" [ref=f3e204]
                    - button "Add webhook" [ref=f3e205] [cursor=pointer]
                  - generic [ref=f3e206]:
                    - generic [ref=f3e207]:
                      - checkbox "page.created" [checked] [ref=f3e208]
                      - generic [ref=f3e209]: page.created
                    - generic [ref=f3e210]:
                      - checkbox "page.updated" [ref=f3e211]
                      - generic [ref=f3e212]: page.updated
                    - generic [ref=f3e213]:
                      - checkbox "row.created" [ref=f3e214]
                      - generic [ref=f3e215]: row.created
                    - generic [ref=f3e216]:
                      - checkbox "row.updated" [ref=f3e217]
                      - generic [ref=f3e218]: row.updated
                    - generic [ref=f3e219]:
                      - checkbox "comment.created" [ref=f3e220]
                      - generic [ref=f3e221]: comment.created
              - generic [ref=f3e222]:
                - generic [ref=f3e223]: Connected Apps (Slack, Google Calendar, GitHub)
                - generic [ref=f3e227]:
                  - combobox [ref=f3e228]:
                    - option "Slack (Channel Updates)" [selected]
                    - option "Google Calendar (Two-way Dates)"
                    - option "GitHub (Issue Links)"
                  - textbox "Connection name" [ref=f3e229]
                  - textbox "https://hooks.slack.com/services/..." [ref=f3e230]
                  - button "Connect" [ref=f3e231] [cursor=pointer]
  - button "Open Next.js Dev Tools" [ref=f3e237] [cursor=pointer]
  - alert [ref=f3e241]
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test.describe("Public API v1, Webhooks & Integrations (M17)", () => {
  4  |   test("creates Bearer token in Settings, enforces scopes on /api/v1, creates webhook, and renders /docs", async ({
  5  |     page,
  6  |   }) => {
  7  |     const email = `m17-${Date.now()}@example.com`;
  8  |     await page.goto("/sign-in");
  9  |     await page.getByTestId("email-input").fill(email);
  10 |     await page.getByRole("button", { name: "Continue with Email" }).click();
  11 |     await expect(page.getByTestId("magic-link-sent")).toBeVisible();
  12 | 
  13 |     const mlRes = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
  14 |     expect(mlRes.ok()).toBeTruthy();
  15 |     const { url } = (await mlRes.json()) as { url: string };
  16 |     await page.goto(url);
  17 | 
  18 |     await page.waitForURL("**/onboarding");
  19 |     await page.getByTestId("workspace-name-input").fill("API Space");
  20 |     await page.getByTestId("create-workspace-submit").click();
  21 |     await page.waitForURL(/\/w\/[0-9a-f-]+$/);
  22 | 
  23 |     const workspaceId = page.url().split("/w/")[1]!.split("/")[0]!;
  24 | 
  25 |     // 1. Go to Settings > Integrations and create a Read-only token
  26 |     await page.goto(`/w/${workspaceId}/settings`);
  27 |     await expect(page.getByTestId("integrations-settings-card")).toBeVisible();
  28 | 
  29 |     await page.getByTestId("api-token-name-input").fill("Read Only Token");
  30 |     await page.getByTestId("api-token-scope-select").selectOption("read");
  31 |     await page.getByTestId("create-api-token-button").click();
  32 |     await expect(page.getByTestId("created-api-token-banner")).toBeVisible();
  33 | 
  34 |     const readToken = (await page.getByTestId("created-api-token-banner").textContent())!.trim();
  35 |     expect(readToken.startsWith("ntn_")).toBe(true);
  36 | 
  37 |     // Read-only token can GET /api/v1/pages, but gets 403 on POST /api/v1/pages
  38 |     const listRes = await page.request.get("/api/v1/pages", {
  39 |       headers: { Authorization: `Bearer ${readToken}` },
  40 |     });
  41 |     expect(listRes.status()).toBe(200);
  42 | 
  43 |     const forbiddenWriteRes = await page.request.post("/api/v1/pages", {
  44 |       headers: { Authorization: `Bearer ${readToken}` },
  45 |       data: { title: "Should Fail" },
  46 |     });
  47 |     expect(forbiddenWriteRes.status()).toBe(403);
  48 | 
  49 |     // 2. Create a Read & Write token and create a page + query a database via /api/v1
  50 |     await page.getByTestId("api-token-name-input").fill("RW Token");
  51 |     await page.getByTestId("api-token-scope-select").selectOption("read_write");
  52 |     await page.getByTestId("create-api-token-button").click();
  53 |     await expect(page.locator('[data-testid^="api-token-row-"]')).toHaveCount(2);
  54 |     const rwToken = (await page.getByTestId("created-api-token-banner").textContent())!.trim();
  55 | 
  56 |     const createPageRes = await page.request.post("/api/v1/pages", {
  57 |       headers: { Authorization: `Bearer ${rwToken}` },
  58 |       data: { title: "API Created Page", markdown: "Hello from **v1**" },
  59 |     });
  60 |     expect(createPageRes.status()).toBe(201);
  61 |     const createdPage = (await createPageRes.json()) as { page: { id: string; title: string } };
  62 |     expect(createdPage.page.title).toBe("API Created Page");
  63 | 
  64 |     const blocksRes = await page.request.get(`/api/v1/pages/${createdPage.page.id}/blocks`, {
  65 |       headers: { Authorization: `Bearer ${rwToken}` },
  66 |     });
> 67 |     expect(blocksRes.status()).toBe(200);
     |                                ^ Error: expect(received).toBe(expected) // Object.is equality
  68 | 
  69 |     // 3. Create a webhook in Settings > Integrations
  70 |     await page.getByTestId("webhook-url-input").fill("https://example.com/webhook-receiver");
  71 |     await page.getByTestId("create-webhook-button").click();
  72 |     await expect(page.getByTestId("created-webhook-secret")).toBeVisible();
  73 | 
  74 |     // 4. Visit Developer Docs generated from OpenAPI spec
  75 |     await page.getByTestId("developer-docs-link").click();
  76 |     await page.waitForURL("**/docs");
  77 |     await expect(page.getByTestId("openapi-endpoints-list")).toContainText("/pages");
  78 |     await expect(page.getByTestId("openapi-endpoints-list")).toContainText(
  79 |       "/databases/{databaseId}/query"
  80 |     );
  81 | 
  82 |     const specRes = await page.request.get("/api/v1/openapi.json");
  83 |     expect(specRes.ok()).toBeTruthy();
  84 |   });
  85 | });
  86 | 
```