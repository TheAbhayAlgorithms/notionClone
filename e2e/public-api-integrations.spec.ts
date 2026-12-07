import { expect, test } from "@playwright/test";

test.describe("Public API v1, Webhooks & Integrations (M17)", () => {
  test("creates Bearer token in Settings, enforces scopes on /api/v1, creates webhook, and renders /docs", async ({
    page,
  }) => {
    const email = `m17-${Date.now()}@example.com`;
    await page.goto("/sign-in");
    await page.getByTestId("email-input").fill(email);
    await page.getByRole("button", { name: "Continue with Email" }).click();
    await expect(page.getByTestId("magic-link-sent")).toBeVisible();

    const mlRes = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
    expect(mlRes.ok()).toBeTruthy();
    const { url } = (await mlRes.json()) as { url: string };
    await page.goto(url);

    await page.waitForURL("**/onboarding");
    await page.getByTestId("workspace-name-input").fill("API Space");
    await page.getByTestId("create-workspace-submit").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+$/);

    const workspaceId = page.url().split("/w/")[1]!.split("/")[0]!;

    // 1. Go to Settings > Integrations and create a Read-only token
    await page.goto(`/w/${workspaceId}/settings`);
    await expect(page.getByTestId("integrations-settings-card")).toBeVisible();

    await page.getByTestId("api-token-name-input").fill("Read Only Token");
    await page.getByTestId("api-token-scope-select").selectOption("read");
    await page.getByTestId("create-api-token-button").click();
    await expect(page.getByTestId("created-api-token-banner")).toBeVisible();

    const readToken = (await page.getByTestId("created-api-token-banner").textContent())!.trim();
    expect(readToken.startsWith("ntn_")).toBe(true);

    // Read-only token can GET /api/v1/pages, but gets 403 on POST /api/v1/pages
    const listRes = await page.request.get("/api/v1/pages", {
      headers: { Authorization: `Bearer ${readToken}` },
    });
    expect(listRes.status()).toBe(200);

    const forbiddenWriteRes = await page.request.post("/api/v1/pages", {
      headers: { Authorization: `Bearer ${readToken}` },
      data: { title: "Should Fail" },
    });
    expect(forbiddenWriteRes.status()).toBe(403);

    // 2. Create a Read & Write token and create a page + query a database via /api/v1
    await page.getByTestId("api-token-name-input").fill("RW Token");
    await page.getByTestId("api-token-scope-select").selectOption("read_write");
    await page.getByTestId("create-api-token-button").click();
    await expect(page.locator('[data-testid^="api-token-row-"]')).toHaveCount(2);
    const rwToken = (await page.getByTestId("created-api-token-banner").textContent())!.trim();

    const createPageRes = await page.request.post("/api/v1/pages", {
      headers: { Authorization: `Bearer ${rwToken}` },
      data: { title: "API Created Page", markdown: "Hello from **v1**" },
    });
    expect(createPageRes.status()).toBe(201);
    const createdPage = (await createPageRes.json()) as { page: { id: string; title: string } };
    expect(createdPage.page.title).toBe("API Created Page");

    const blocksRes = await page.request.get(`/api/v1/pages/${createdPage.page.id}/blocks`, {
      headers: { Authorization: `Bearer ${rwToken}` },
    });
    expect(blocksRes.status()).toBe(200);

    // 3. Create a webhook in Settings > Integrations
    await page.getByTestId("webhook-url-input").fill("https://example.com/webhook-receiver");
    await page.getByTestId("create-webhook-button").click();
    await expect(page.getByTestId("created-webhook-secret")).toBeVisible();

    // 4. Visit Developer Docs generated from OpenAPI spec
    await page.getByTestId("developer-docs-link").click();
    await page.waitForURL("**/docs");
    await expect(page.getByTestId("openapi-endpoints-list")).toContainText("/pages");
    await expect(page.getByTestId("openapi-endpoints-list")).toContainText(
      "/databases/{databaseId}/query"
    );

    const specRes = await page.request.get("/api/v1/openapi.json");
    expect(specRes.ok()).toBeTruthy();
  });
});
