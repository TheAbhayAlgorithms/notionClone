import { expect, test } from "@playwright/test";

test.describe("Import and Export (M16)", () => {
  test("exports page/workspace zip with progress & download, and imports Markdown & CSV with column preview", async ({
    page,
  }) => {
    const email = `m16-${Date.now()}@example.com`;
    await page.goto("/sign-in");
    await page.getByTestId("email-input").fill(email);
    await page.getByRole("button", { name: "Continue with Email" }).click();
    await expect(page.getByTestId("magic-link-sent")).toBeVisible();

    const mlRes = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
    expect(mlRes.ok()).toBeTruthy();
    const { url } = (await mlRes.json()) as { url: string };
    await page.goto(url);

    await page.waitForURL("**/onboarding");
    await page.getByTestId("workspace-name-input").fill("Transfer Space");
    await page.getByTestId("create-workspace-submit").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+$/);

    const workspaceId = page.url().split("/w/")[1]!.split("/")[0]!;

    // 1. Create a page and verify single-page export formats
    await page.getByTestId("create-root-page").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+\/[0-9a-f-]+$/);
    const pageId = page.url().split("/").pop()!;

    await expect(page.getByTestId("collab-connection-status")).toHaveText("Connected", {
      timeout: 10000,
    });
    const editor = page.locator(".ProseMirror").first();
    await editor.click();
    await editor.fill("Exportable paragraph content");
    await page.waitForTimeout(500);

    const mdRes = await page.request.get(
      `/api/workspaces/${workspaceId}/pages/${pageId}/export?format=markdown`
    );
    expect(mdRes.ok()).toBeTruthy();
    expect(await mdRes.text()).toContain("Exportable paragraph content");

    const pdfRes = await page.request.get(
      `/api/workspaces/${workspaceId}/pages/${pageId}/export?format=pdf`
    );
    expect(pdfRes.ok()).toBeTruthy();
    expect((await pdfRes.body()).toString("utf8")).toContain("%PDF-1.4");

    // 2. Open Import / Export dialog and run Workspace Export job
    await page.getByTestId("open-import-export-button").click();
    await expect(page.getByTestId("import-export-dialog")).toBeVisible();
    await page.getByTestId("start-workspace-export-button").click();

    await expect(page.getByTestId("transfer-download-link")).toBeVisible({ timeout: 10000 });
    const downloadHref = await page.getByTestId("transfer-download-link").getAttribute("href");
    expect(downloadHref).toContain("/download");
    const zipRes = await page.request.get(downloadHref!);
    expect(zipRes.ok()).toBeTruthy();

    // 3. Switch to Import tab: import Markdown
    await page.getByTestId("tab-import").click();
    await page.getByTestId("import-filename-input").fill("Imported Notes.md");
    await page.getByTestId("import-text-input").fill("# Imported Heading\n\nImported body line");
    await page.getByTestId("confirm-import-button").click();
    await expect(page.getByTestId("transfer-job-status")).toContainText("Status: completed (100%)");

    // 4. Import CSV with type inference preview
    await page.getByTestId("import-format-select").selectOption("csv");
    await page.getByTestId("import-filename-input").fill("Sales.csv");
    await page
      .getByTestId("import-text-input")
      .fill("Deal,Revenue,Closed\nAcme,5000,true\nGlobex,12000,false");
    await page.getByTestId("preview-csv-button").click();
    await expect(page.getByTestId("csv-mapping-preview")).toBeVisible();
    await expect(page.getByTestId("csv-col-type-1")).toHaveValue("number");
    await expect(page.getByTestId("csv-col-type-2")).toHaveValue("checkbox");

    await page.getByTestId("confirm-import-button").click();
    await expect(page.getByTestId("transfer-job-status")).toContainText("Status: completed (100%)");
  });
});
