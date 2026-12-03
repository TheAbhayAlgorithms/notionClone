import { describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import type { TipTapDocument } from "@/lib/editor-schema";
import { computeBlockDiff, computeRetentionCutoff, isExpiredAt } from "@/lib/versions";

vi.mock("@/server/services/search", () => ({
  indexPageForSearch: vi.fn(),
}));
vi.mock("@/server/permissions", () => ({
  requireMember: vi.fn(),
  requirePageCan: vi.fn(),
}));
vi.mock("@/server/services/comments", () => ({
  recordPageActivity: vi.fn(),
}));

import {
  extractTipTapJsonFromYDoc,
  populateYDocFromTipTapJson,
} from "@/server/realtime/ydoc-blocks";

describe("version history & retention logic", () => {
  it("computes block diff highlighting added and removed blocks", () => {
    const oldDoc: TipTapDocument = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] },
        { type: "paragraph", content: [{ type: "text", text: "Removed line" }] },
        { type: "paragraph", content: [{ type: "text", text: "Kept line" }] },
      ],
    };
    const newDoc: TipTapDocument = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] },
        { type: "paragraph", content: [{ type: "text", text: "Kept line" }] },
        { type: "paragraph", content: [{ type: "text", text: "Added line" }] },
      ],
    };

    const diff = computeBlockDiff(oldDoc, newDoc);
    expect(diff).toEqual([
      { kind: "unchanged", type: "heading", text: "Title" },
      { kind: "removed", type: "paragraph", text: "Removed line" },
      { kind: "unchanged", type: "paragraph", text: "Kept line" },
      { kind: "added", type: "paragraph", text: "Added line" },
    ]);
  });

  it("restore round-trip from Y.Doc snapshot equals original document", () => {
    const originalDoc: TipTapDocument = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Project Plan" }] },
        { type: "paragraph", content: [{ type: "text", text: "Milestone 1 details" }] },
      ],
    };

    const ydoc = new Y.Doc();
    populateYDocFromTipTapJson(ydoc, originalDoc);
    const snapshotDoc = extractTipTapJsonFromYDoc(ydoc);
    const snapshot = Y.encodeStateAsUpdate(ydoc);

    // Mutate the live doc after snapshot
    const fragment = ydoc.getXmlFragment("default");
    fragment.delete(0, fragment.length);

    // Restore from snapshot into a fresh Y.Doc
    const restoredYDoc = new Y.Doc();
    Y.applyUpdate(restoredYDoc, snapshot);
    const restoredDoc = extractTipTapJsonFromYDoc(restoredYDoc);

    expect(restoredDoc.content?.map((n) => n.type)).toEqual(["heading", "paragraph"]);
    expect(restoredDoc).toEqual(snapshotDoc);
  });

  it("isExpiredAt and computeRetentionCutoff only expire items older than retentionDays", () => {
    const now = new Date("2026-12-03T12:00:00.000Z");
    const twentyNineDaysAgo = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    const thirtyOneDaysAgo = new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000);

    expect(isExpiredAt(twentyNineDaysAgo, now, 30)).toBe(false);
    expect(isExpiredAt(thirtyOneDaysAgo, now, 30)).toBe(true);

    // Configurable retention (e.g. 7 days)
    const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
    expect(isExpiredAt(tenDaysAgo, now, 7)).toBe(true);
    expect(computeRetentionCutoff(now, 30).toISOString()).toBe("2026-11-03T12:00:00.000Z");
  });

  it("purgeExpiredTrashAndVersions deletes only items strictly older than retention cutoff", async () => {
    const deleteManyPage = vi.fn().mockResolvedValue({ count: 2 });
    const deleteManyVersion = vi.fn().mockResolvedValue({ count: 3 });
    const findManyWorkspace = vi.fn().mockResolvedValue([{ id: "ws-1", versionRetentionDays: 30 }]);

    vi.doMock("@/lib/db", () => ({
      db: {
        page: { deleteMany: deleteManyPage },
        pageVersion: { deleteMany: deleteManyVersion },
        workspace: { findMany: findManyWorkspace },
      },
    }));

    const { purgeExpiredTrashAndVersions } = await import("@/server/services/versions");
    const now = new Date("2026-12-03T12:00:00.000Z");
    const result = await purgeExpiredTrashAndVersions({ now, trashRetentionDays: 30 });

    expect(result).toEqual({ purgedPagesCount: 2, purgedVersionsCount: 3 });
    expect(deleteManyPage).toHaveBeenCalledWith({
      where: {
        isArchived: true,
        archivedAt: { lt: new Date("2026-11-03T12:00:00.000Z") },
      },
    });
    expect(deleteManyVersion).toHaveBeenCalledWith({
      where: {
        page: { workspaceId: "ws-1" },
        createdAt: { lt: new Date("2026-11-03T12:00:00.000Z") },
      },
    });

    vi.doUnmock("@/lib/db");
  });
});
