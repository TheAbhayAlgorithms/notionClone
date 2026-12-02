import { describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import { createEditorExtensions } from "@/components/editor/extensions";
import {
  filterSlashCommands,
  fuzzyMatchScore,
  SLASH_COMMAND_GROUPS,
  SLASH_COMMAND_REGISTRY,
} from "@/components/editor/slash-registry";

describe("SLASH_COMMAND_REGISTRY", () => {
  it("contains unique ids and covers all required groups", () => {
    const ids = SLASH_COMMAND_REGISTRY.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);

    const presentGroups = new Set(SLASH_COMMAND_REGISTRY.map((item) => item.group));
    for (const group of SLASH_COMMAND_GROUPS) {
      expect(presentGroups.has(group)).toBe(true);
    }
  });

  it("fuzzy-filters by title and aliases", () => {
    expect(filterSlashCommands("")).toHaveLength(SLASH_COMMAND_REGISTRY.length);
    expect(filterSlashCommands("h2")[0]?.id).toBe("heading2");
    expect(filterSlashCommands("clt")[0]?.id).toBe("callout");
    expect(filterSlashCommands("col3")[0]?.id).toBe("columns3");
    expect(fuzzyMatchScore("zzznomatch", "Heading 1")).toBe(0);
  });

  it("executes registered commands cleanly on a TipTap editor", () => {
    const editor = new Editor({
      extensions: createEditorExtensions(),
      content: "<p></p>",
    });

    const headingCmd = SLASH_COMMAND_REGISTRY.find((c) => c.id === "heading1");
    expect(headingCmd).toBeDefined();
    headingCmd!.run(editor);
    expect(editor.getJSON().content?.[0]?.type).toBe("heading");

    const calloutCmd = SLASH_COMMAND_REGISTRY.find((c) => c.id === "callout");
    calloutCmd!.run(editor);
    expect(editor.getJSON().content?.some((n) => n.type === "callout")).toBe(true);

    editor.destroy();
  });
});
