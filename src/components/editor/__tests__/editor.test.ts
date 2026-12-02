import { describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import {
  deleteBlockAt,
  duplicateBlockAt,
  setBlockColorAt,
  turnBlockInto,
} from "@/components/editor/block-actions";
import { createEditorExtensions } from "@/components/editor/extensions";

function createTestEditor(initialContent = "<p></p>"): Editor {
  return new Editor({
    extensions: createEditorExtensions(),
    content: initialContent,
  });
}

function typeIntoEmptyEditor(editor: Editor, text: string) {
  for (const ch of text) {
    const { from, to } = editor.state.selection;
    let handled = false;
    editor.view.someProp("handleTextInput", (fn) => {
      if (fn(editor.view, from, to, ch, () => editor.state.tr)) {
        handled = true;
        return true;
      }
      return false;
    });
    if (!handled) {
      editor.commands.insertContent(ch);
    }
  }
}

describe("TipTap markdown shortcuts", () => {
  it("converts '# ' to heading 1", () => {
    const editor = createTestEditor();
    typeIntoEmptyEditor(editor, "# Hello");
    expect(editor.getJSON().content?.[0]?.type).toBe("heading");
    expect(editor.getJSON().content?.[0]?.attrs?.level).toBe(1);
    editor.destroy();
  });

  it("converts '- ' to bulletList", () => {
    const editor = createTestEditor();
    typeIntoEmptyEditor(editor, "- Item");
    expect(editor.getJSON().content?.[0]?.type).toBe("bulletList");
    editor.destroy();
  });

  it("converts '1. ' to orderedList", () => {
    const editor = createTestEditor();
    typeIntoEmptyEditor(editor, "1. First");
    expect(editor.getJSON().content?.[0]?.type).toBe("orderedList");
    editor.destroy();
  });

  it("converts '[] ' to taskList (to-do)", () => {
    const editor = createTestEditor();
    typeIntoEmptyEditor(editor, "[] Task");
    const first = editor.getJSON().content?.[0];
    expect(first?.type).toBe("taskList");
    expect(first?.content?.[0]?.type).toBe("taskItem");
    editor.destroy();
  });

  it("converts '> ' to blockquote", () => {
    const editor = createTestEditor();
    typeIntoEmptyEditor(editor, "> Quote");
    expect(editor.getJSON().content?.[0]?.type).toBe("blockquote");
    editor.destroy();
  });

  it("converts '---' to horizontalRule", () => {
    const editor = createTestEditor();
    typeIntoEmptyEditor(editor, "---");
    expect(editor.getJSON().content?.[0]?.type).toBe("horizontalRule");
    editor.destroy();
  });

  it("converts '``` ' to codeBlock", () => {
    const editor = createTestEditor();
    typeIntoEmptyEditor(editor, "```ts ");
    const first = editor.getJSON().content?.[0];
    expect(first?.type).toBe("codeBlock");
    expect(first?.attrs?.language).toBe("ts");
    editor.destroy();
  });
});

describe("Block conversions & actions", () => {
  it("turns paragraph into heading, toggle, callout, and codeBlock", () => {
    const editor = createTestEditor("<p>Convert me</p>");

    expect(turnBlockInto(editor, 0, "heading2")).toBe(true);
    expect(editor.getJSON().content?.[0]?.type).toBe("heading");
    expect(editor.getJSON().content?.[0]?.attrs?.level).toBe(2);

    expect(turnBlockInto(editor, 0, "toggle")).toBe(true);
    expect(editor.getJSON().content?.[0]?.type).toBe("toggle");

    expect(turnBlockInto(editor, 0, "callout")).toBe(true);
    expect(editor.getJSON().content?.[0]?.type).toBe("callout");

    expect(turnBlockInto(editor, 0, "codeBlock")).toBe(true);
    expect(editor.getJSON().content?.[0]?.type).toBe("codeBlock");

    editor.destroy();
  });

  it("duplicates, colors, and deletes blocks", () => {
    const editor = createTestEditor("<p>First block</p>");

    expect(setBlockColorAt(editor, 0, "blue")).toBe(true);
    expect(editor.getJSON().content?.[0]?.attrs?.blockColor).toBe("blue");

    expect(duplicateBlockAt(editor, 0)).toBe(true);
    expect(editor.getJSON().content?.length).toBe(2);

    expect(deleteBlockAt(editor, 0)).toBe(true);
    expect(editor.getJSON().content?.length).toBe(1);

    editor.destroy();
  });
});
