import { describe, expect, it } from "vitest";
import { isLikelyMarkdown, parseMarkdownToTipTapBlocks } from "@/lib/editor-markdown";
import { buildDocumentFromStoredBlocks, CURRENT_DOC_SCHEMA_VERSION } from "@/lib/editor-schema";

describe("parseMarkdownToTipTapBlocks", () => {
  it("parses headings, lists, to-dos, quotes, dividers, and code blocks", () => {
    const md = [
      "# Title",
      "## Subtitle",
      "- Bullet one",
      "1. Step one",
      "[] Unchecked task",
      "[x] Checked task",
      "> Quoted text",
      "---",
      "```ts",
      "const x = 1;",
      "```",
    ].join("\n");

    expect(isLikelyMarkdown(md)).toBe(true);
    const blocks = parseMarkdownToTipTapBlocks(md);

    expect(blocks.map((b) => b.type)).toEqual([
      "heading",
      "heading",
      "bulletList",
      "orderedList",
      "taskList",
      "blockquote",
      "horizontalRule",
      "codeBlock",
    ]);

    expect(blocks[0]?.attrs?.level).toBe(1);
    expect(blocks[1]?.attrs?.level).toBe(2);
    expect(blocks[4]?.content?.[0]?.attrs?.checked).toBe(false);
    expect(blocks[4]?.content?.[1]?.attrs?.checked).toBe(true);
    expect(blocks[7]?.attrs?.language).toBe("ts");
  });

  it("parses inline marks inside paragraphs", () => {
    const blocks = parseMarkdownToTipTapBlocks(
      "Hello **bold** and *italic* and `code` and [link](https://example.com)"
    );
    const content = blocks[0]?.content ?? [];
    const markedTypes = content.flatMap((n) => n.marks?.map((m) => m.type) ?? []);
    expect(markedTypes).toEqual(["bold", "italic", "code", "link"]);
  });
});

describe("buildDocumentFromStoredBlocks", () => {
  it("unwraps versioned stored blocks into a schemaVersion 1 document", () => {
    const result = buildDocumentFromStoredBlocks([
      {
        type: "heading",
        content: {
          schemaVersion: 1,
          node: { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Hi" }] },
        },
      },
    ]);

    expect(result.schemaVersion).toBe(CURRENT_DOC_SCHEMA_VERSION);
    expect(result.doc.content[0]?.type).toBe("heading");
  });
});
