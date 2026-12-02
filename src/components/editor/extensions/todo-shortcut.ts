import { wrappingInputRule } from "@tiptap/core";
import TaskItem from "@tiptap/extension-task-item";

/**
 * Extends TipTap TaskItem so both `[] ` (without space) and `[ ] ` / `[x] `
 * convert the current block into a to-do checkbox item.
 */
export const CustomTaskItem = TaskItem.extend({
  addInputRules() {
    const parentRules = this.parent?.() ?? [];
    const emptyBracketRule = wrappingInputRule({
      find: /^\s*\[\]\s$/,
      type: this.type,
      getAttributes: () => ({ checked: false }),
    });
    return [...parentRules, emptyBracketRule];
  },
});
