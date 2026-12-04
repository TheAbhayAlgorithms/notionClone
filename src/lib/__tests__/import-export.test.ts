import { describe, expect, it, vi } from "vitest";
import type { TipTapDocument } from "@/lib/editor-schema";
import {
  blocksToHtml,
  blocksToMarkdown,
  buildSimplePdfBuffer,
  htmlToBlocks,
  markdownToBlocks,
} from "@/lib/import-export/converters";
import { databaseToCsv, iterateMappedCsvRows, previewCsvImport } from "@/lib/import-export/csv";

const ALL_BLOCKS_DOC: TipTapDocument = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Top Heading" }] },
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Sub Heading" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Plain " },
        { type: "text", text: "bold", marks: [{ type: "bold" }] },
        { type: "text", text: " and " },
        { type: "text", text: "code", marks: [{ type: "code" }] },
        { type: "text", text: " and " },
        {
          type: "text",
          text: "site",
          marks: [{ type: "link", attrs: { href: "https://example.com" } }],
        },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Bullet 1" }] }],
        },
      ],
    },
    {
      type: "orderedList",
      content: [
        {
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Step 1" }] }],
        },
      ],
    },
    {
      type: "taskList",
      content: [
        {
          type: "taskItem",
          attrs: { checked: true },
          content: [{ type: "paragraph", content: [{ type: "text", text: "Done task" }] }],
        },
        {
          type: "taskItem",
          attrs: { checked: false },
          content: [{ type: "paragraph", content: [{ type: "text", text: "Open task" }] }],
        },
      ],
    },
    {
      type: "blockquote",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Quoted text" }] }],
    },
    {
      type: "callout",
      attrs: { emoji: "🔥" },
      content: [{ type: "paragraph", content: [{ type: "text", text: "Callout body" }] }],
    },
    {
      type: "toggle",
      attrs: { summary: "Details" },
      content: [{ type: "paragraph", content: [{ type: "text", text: "Hidden text" }] }],
    },
    { type: "horizontalRule" },
    {
      type: "codeBlock",
      attrs: { language: "typescript" },
      content: [{ type: "text", text: "const x = 1;" }],
    },
    {
      type: "imageBlock",
      attrs: { src: "/api/files/img.png", alt: "pic", caption: "My pic", widthPercent: 80 },
    },
    {
      type: "bookmark",
      attrs: { url: "https://example.com", title: "Example", description: "Desc" },
    },
    {
      type: "table",
      content: [
        {
          type: "tableRow",
          content: [
            {
              type: "tableHeader",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Name" }] }],
            },
            {
              type: "tableHeader",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Score" }] }],
            },
          ],
        },
        {
          type: "tableRow",
          content: [
            {
              type: "tableCell",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Ada" }] }],
            },
            {
              type: "tableCell",
              content: [{ type: "paragraph", content: [{ type: "text", text: "100" }] }],
            },
          ],
        },
      ],
    },
    {
      type: "columns",
      content: [
        {
          type: "column",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Left" }] }],
        },
        {
          type: "column",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Right" }] }],
        },
      ],
    },
    {
      type: "inlineDatabase",
      attrs: { databaseId: "11111111-1111-1111-1111-111111111111" },
    },
  ],
};

describe("M16 converters & import/export", () => {
  it("round-trips every block type through Markdown", () => {
    const mdRes = blocksToMarkdown(ALL_BLOCKS_DOC);
    expect(mdRes.issues).toEqual([]);

    const parsed = markdownToBlocks(mdRes.output);
    expect(parsed.issues).toEqual([]);
    const types = parsed.output.content.map((n) => n.type);
    expect(types).toEqual([
      "heading",
      "heading",
      "paragraph",
      "bulletList",
      "orderedList",
      "taskList",
      "blockquote",
      "callout",
      "toggle",
      "horizontalRule",
      "codeBlock",
      "imageBlock",
      "bookmark",
      "table",
      "columns",
      "inlineDatabase",
    ]);
  });

  it("round-trips every block type through HTML", () => {
    const htmlRes = blocksToHtml(ALL_BLOCKS_DOC, { title: "Test", standalone: true });
    expect(htmlRes.issues).toEqual([]);

    const parsed = htmlToBlocks(htmlRes.output);
    expect(parsed.issues).toEqual([]);
    const types = parsed.output.content.map((n) => n.type);
    // Standalone HTML includes <h1>Test</h1> at the top
    expect(types[0]).toBe("heading");
    expect(types.slice(1)).toEqual([
      "heading",
      "heading",
      "paragraph",
      "bulletList",
      "orderedList",
      "taskList",
      "blockquote",
      "callout",
      "toggle",
      "horizontalRule",
      "codeBlock",
      "imageBlock",
      "bookmark",
      "table",
      "columns",
      "inlineDatabase",
    ]);
  });

  it("builds a valid PDF buffer for a page", () => {
    const pdf = buildSimplePdfBuffer("My Page", ALL_BLOCKS_DOC);
    const text = pdf.toString("utf8");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("%%EOF");
    expect(text).toContain("My Page");
  });

  it("infers types and imports messy CSV data with warnings for invalid values", () => {
    const messyCsv = [
      " Title , Amount , Done , Due Date ",
      " Alpha , $120.50 , yes , 2026-12-01 ",
      " Beta , not-a-number , no , bad-date ",
      " , 45% , true , 2026-12-05 ",
    ].join("\n");

    const preview = previewCsvImport(messyCsv);
    expect(preview.headers).toEqual(["Title", "Amount", "Done", "Due Date"]);
    expect(preview.columns[0]?.inferredType).toBe("title");
    expect(preview.columns[2]?.inferredType).toBe("checkbox");
    expect(preview.totalRows).toBe(3);

    const propIds = new Map<string, string>([
      ["Amount", "p-amount"],
      ["Done", "p-done"],
      ["Due Date", "p-date"],
    ]);

    const rows = Array.from(
      iterateMappedCsvRows(
        messyCsv,
        [
          { column: "Title", propertyName: "Title", type: "title", isTitle: true },
          { column: "Amount", propertyName: "Amount", type: "number" },
          { column: "Done", propertyName: "Done", type: "checkbox" },
          { column: "Due Date", propertyName: "Due Date", type: "date" },
        ],
        propIds
      )
    );

    expect(rows).toHaveLength(3);
    expect(rows[0]!.title).toBe("Alpha");
    expect(rows[0]!.properties["p-amount"]).toEqual({ type: "number", value: 120.5 });
    expect(rows[0]!.properties["p-done"]).toEqual({ type: "checkbox", value: true });
    expect(rows[1]!.warnings.length).toBeGreaterThanOrEqual(2);
    expect(rows[2]!.title).toBe("Untitled");
    expect(rows[2]!.properties["p-amount"]).toEqual({ type: "number", value: 45 });

    const exportedCsv = databaseToCsv(
      [{ id: "p-amount", name: "Amount", type: "number" }],
      [{ title: "Alpha", properties: rows[0]!.properties }]
    );
    expect(exportedCsv).toContain("Title,Amount");
    expect(exportedCsv).toContain("Alpha,120.5");
  });

  it("streams 5,000 pages in batches without buffering all rows at once", async () => {
    const pageCreateMany = vi.fn().mockResolvedValue({ count: 50 });
    const blockCreateMany = vi.fn().mockResolvedValue({ count: 50 });

    vi.doMock("@/lib/db", () => ({
      db: {
        page: { createMany: pageCreateMany },
        block: { createMany: blockCreateMany },
      },
    }));
    vi.doMock("@/server/permissions", () => ({
      requireMember: vi.fn(),
      requirePageCan: vi.fn(),
    }));
    vi.doMock("@/server/services/search", () => ({
      indexPageForSearch: vi.fn(),
    }));
    vi.doMock("@/server/realtime/ydoc-blocks", () => ({
      extractTipTapJsonFromYDoc: vi.fn(),
      loadOrMigratePageYDoc: vi.fn(),
    }));

    const { streamImportPages } = await import("@/server/services/import-export");

    async function* generate5kPages() {
      for (let i = 0; i < 5000; i++) {
        yield {
          tempId: `p-${i}`,
          title: `Page ${i}`,
          doc: {
            type: "doc" as const,
            content: [{ type: "paragraph", content: [{ type: "text", text: `Body ${i}` }] }],
          },
        };
      }
    }

    const result = await streamImportPages("ws-1", "user-1", generate5kPages(), {
      batchSize: 50,
    });

    expect(result.createdCount).toBe(5000);
    expect(result.idMap.size).toBe(5000);
    expect(pageCreateMany).toHaveBeenCalledTimes(100);
    expect(blockCreateMany).toHaveBeenCalledTimes(100);

    vi.doUnmock("@/lib/db");
    vi.doUnmock("@/server/permissions");
    vi.doUnmock("@/server/services/search");
    vi.doUnmock("@/server/realtime/ydoc-blocks");
  });
});
