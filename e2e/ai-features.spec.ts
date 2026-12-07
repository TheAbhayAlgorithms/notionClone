import { expect, test } from "@playwright/test";

test.describe("AI Features (M19)", () => {
  test("streams editor/page AI output, runs database ai_autofill, answers Ask AI, and respects admin disable", async ({
    page,
  }) => {
    const email = `m19-${Date.now()}@example.com`;
    await page.goto("/sign-in");
    await page.getByTestId("email-input").fill(email);
    await page.getByRole("button", { name: "Continue with Email" }).click();
    await expect(page.getByTestId("magic-link-sent")).toBeVisible();

    const mlRes = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
    expect(mlRes.ok()).toBeTruthy();
    const { url } = (await mlRes.json()) as { url: string };
    await page.goto(url);

    await page.waitForURL("**/onboarding");
    await page.getByTestId("workspace-name-input").fill("AI Space");
    await page.getByTestId("create-workspace-submit").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+$/);
    const workspaceId = page.url().split("/w/")[1]!.split("/")[0]!;

    // 1. Create a page, type content, and run Page AI action (Summarize)
    await page.getByTestId("create-root-page").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);

    await expect(page.getByTestId("collab-connection-status")).toHaveText("Connected", {
      timeout: 10000,
    });
    const editor = page.locator(".ProseMirror").first();
    await editor.click();
    await editor.fill("Quarterly launch plan includes onboarding and billing milestones.");
    await page.waitForTimeout(500);

    await page.getByTestId("page-ai-summarize").click();
    await expect(page.getByTestId("ai-assistant-popover")).toBeVisible();
    await expect(page.getByTestId("ai-generated-badge")).toHaveText("AI-generated");
    await expect(page.getByTestId("ai-stream-output")).toContainText("Summary:");

    await page.getByTestId("ai-insert-button").click();
    await expect(editor).toContainText("Summary:");

    // 2. Ask your workspace Q&A with source links
    await page.getByTestId("open-ask-ai-button").click();
    await expect(page.getByTestId("ask-workspace-dialog")).toBeVisible();
    await page.getByTestId("ask-workspace-input").fill("What is in the quarterly launch plan?");
    await page.getByTestId("ask-workspace-submit").click();
    await expect(page.getByTestId("ask-workspace-answer")).toBeVisible();
    await page
      .getByRole("dialog", { name: "Ask your workspace" })
      .locator("button")
      .first()
      .click();

    // 3. Database AI autofill property
    const dbRes = await page.request.post(`/api/workspaces/${workspaceId}/databases`, {
      data: { title: "AI Tasks" },
    });
    expect(dbRes.ok()).toBeTruthy();
    const createdDb = (await dbRes.json()) as { database: { id: string } };

    await page.request.post(
      `/api/workspaces/${workspaceId}/databases/${createdDb.database.id}/rows`,
      { data: { title: "Write release notes" } }
    );

    await page.goto(`/w/${workspaceId}/${createdDb.database.id}`);
    await page.getByTestId("database-add-property-button").click();
    await page.getByTestId("new-property-name-input").fill("AI Summary");
    await page.getByTestId("new-property-type-select").selectOption("ai_autofill");
    await page.getByTestId("new-property-submit").click();

    await page.getByTestId("property-pill-AI Summary").click();
    await page.getByTestId("ai-autofill-estimate-button").click();
    await expect(page.getByTestId("ai-autofill-cost")).toContainText("tokens");
    await page.getByTestId("ai-autofill-run-all").click();

    // 4. Admin disables AI in Settings and AI endpoint returns 403
    await page.goto(`/w/${workspaceId}/settings`);
    await page.getByTestId("ai-enabled-toggle").click();
    await expect(page.getByTestId("ai-settings-card")).toContainText("disabled");

    const blockedRes = await page.request.post(`/api/workspaces/${workspaceId}/ai/ask`, {
      data: { question: "Should be blocked" },
    });
    expect(blockedRes.status()).toBe(403);
  });
});
