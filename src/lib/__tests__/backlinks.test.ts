import { describe, expect, it } from "vitest";
import { extractLinkedPageIds } from "@/lib/backlinks";
import type { TipTapDocument } from "@/lib/editor-schema";

describe("extractLinkedPageIds", () => {
  it("extracts unique pageIds from pageLink and page mention nodes", () => {
    const doc: TipTapDocument = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "pageLink", attrs: { pageId: "p-1", title: "Alpha" } },
            { type: "mention", attrs: { kind: "page", id: "p-2", label: "Beta" } },
            { type: "mention", attrs: { kind: "person", id: "u-1", label: "Alice" } },
            { type: "mention", attrs: { kind: "date", id: "2026-12-02", label: "Today" } },
            { type: "pageLink", attrs: { pageId: "p-1", title: "Alpha" } },
          ],
        },
      ],
    };

    expect(extractLinkedPageIds(doc)).toEqual(["p-1", "p-2"]);
  });
});
