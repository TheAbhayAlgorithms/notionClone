import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function collectRouteFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectRouteFiles(full));
    } else if (entry.isFile() && entry.name === "route.ts") {
      files.push(full);
    }
  }
  return files;
}

describe("API route permission guard scanner", () => {
  const root = process.cwd();
  const pageRoutesDir = path.join(root, "src/app/api/workspaces/[workspaceId]/pages/[pageId]");
  const dbRoutesDir = path.join(
    root,
    "src/app/api/workspaces/[workspaceId]/databases/[databaseId]"
  );

  it("ensures every [pageId] and [databaseId] route calls requirePageCan() or can()", () => {
    const routeFiles = [...collectRouteFiles(pageRoutesDir), ...collectRouteFiles(dbRoutesDir)];
    expect(routeFiles.length).toBeGreaterThanOrEqual(20);

    const missingGuard: string[] = [];
    for (const filePath of routeFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      const hasGuard = /\b(requirePageCan|can)\s*\(/.test(content);
      if (!hasGuard) {
        missingGuard.push(path.relative(root, filePath));
      }
    }

    expect(missingGuard).toEqual([]);
  });
});
