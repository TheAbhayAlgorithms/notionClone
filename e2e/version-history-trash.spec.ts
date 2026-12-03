import { expect, test } from "@playwright/test";

test.describe("Version history, trash & undo toast (M15)", () => {
  test("saves snapshot, shows diff, restores version with backup, undoes archive, and restores database row", async ({
    page,
  }) => {
    const email = `m15-${Date.now()}@example.com`;
    await page.goto("/sign-in");
    await page.getByTestId("email-input").fill(email);
    await page.getByRole("button", { name: "Continue with Email" }).click();
    await expect(page.getByTestId("magic-link-sent")).toBeVisible();

    const res = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
    expect(res.ok()).toBeTruthy();
    const { url } = (await res.json()) as { url: string };
    await page.goto(url);

    await page.waitForURL("**/onboarding");
    await page.getByTestId("workspace-name-input").fill("History Space");
    await page.getByTestId("create-workspace-submit").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+$/);

    const workspaceId = page.url().split("/w/")[1]!.split("/")[0]!;

    // 1. Create a page and write initial content
    await page.getByTestId("create-root-page").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);

    await expect(page.getByTestId("collab-connection-status")).toHaveText("Connected", {
      timeout: 10000,
    });
    const editor = page.locator(".ProseMirror").first();
    await editor.click();
    await editor.fill("Original snapshot line");
    await page.waitForTimeout(600);

    // 2. Open History panel and save a manual snapshot
    await page.getByTestId("page-history-button").click();
    await expect(page.getByTestId("history-panel")).toBeVisible();
    await page.getByTestId("create-version-snapshot-button").click();
    await expect(page.locator('[data-testid^="version-item-"]').first()).toBeVisible();
    const countBeforeRestore = await page.locator('[data-testid^="version-item-"]').count();
    await page.getByRole("button", { name: "Close version history" }).click();

    // 3. Edit the page content
    await editor.click();
    await editor.fill("Modified line after snapshot");
    await page.waitForTimeout(600);

    // 4. Open History, verify diff, and restore
    await page.getByTestId("page-history-button").click();
    await expect(page.getByTestId("version-diff-view")).toBeVisible();
    await expect(page.getByTestId("version-diff-view")).toContainText("Original snapshot line");
    await expect(page.getByTestId("version-diff-view")).toContainText(
      "Modified line after snapshot"
    );

    await page.getByTestId("restore-version-button").click();
    // Should create a before_restore backup snapshot
    await expect(page.locator('[data-testid^="version-item-"]')).toHaveCount(
      countBeforeRestore + 1
    );
    await page.getByRole("button", { name: "Close version history" }).click();
    await expect(editor).toContainText("Original snapshot line");

    // 5. Archive the page and test 10s Undo toast
    await page.getByTestId("page-archive-button").click();
    await expect(page.getByTestId("undo-toast")).toBeVisible();
    await page.getByTestId("undo-toast-action").click();
    await expect(page.getByTestId("undo-toast")).toBeHidden();

    // 6. Create a database, add a row with a property, delete it, and restore from Trash
    const createDbRes = await page.request.post(`/api/workspaces/${workspaceId}/databases`, {
      data: { title: "Tasks DB" },
    });
    expect(createDbRes.ok()).toBeTruthy();
    const createdDb = (await createDbRes.json()) as { database: { id: string } };

    const createRowRes = await page.request.post(
      `/api/workspaces/${workspaceId}/databases/${createdDb.database.id}/rows`,
      {
        data: { title: "Trashable Task" },
      }
    );
    expect(createRowRes.ok()).toBeTruthy();
    const createdRow = (await createRowRes.json()) as { row: { id: string } };

    const deleteRowRes = await page.request.delete(
      `/api/workspaces/${workspaceId}/databases/${createdDb.database.id}/rows/${createdRow.row.id}`
    );
    expect(deleteRowRes.ok()).toBeTruthy();

    await page.getByTestId("open-trash-button").click();
    await expect(page.getByTestId("trash-panel")).toBeVisible();
    await expect(page.getByTestId(`trash-item-${createdRow.row.id}`)).toContainText(
      "Trashable Task"
    );
    await expect(page.getByTestId(`trash-item-${createdRow.row.id}`)).toContainText(
      "Row in Tasks DB"
    );
    await page.getByTestId(`trash-restore-${createdRow.row.id}`).click();
    await expect(page.getByTestId(`trash-item-${createdRow.row.id}`)).toBeHidden();
  });
});
