import { Extension } from "@tiptap/core";
import { getBlockBgColor } from "@/lib/editor-schema";

const COLORED_BLOCK_TYPES = [
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "taskList",
  "blockquote",
  "codeBlock",
  "toggle",
  "callout",
];

const INDENTABLE_BLOCK_TYPES = ["paragraph", "heading", "blockquote", "callout", "toggle"];

export const BlockAttributes = Extension.create({
  name: "blockAttributes",

  addGlobalAttributes() {
    return [
      {
        types: COLORED_BLOCK_TYPES,
        attributes: {
          blockColor: {
            default: "default",
            parseHTML: (element) => element.getAttribute("data-block-color") ?? "default",
            renderHTML: (attributes) => {
              const color = attributes.blockColor as string | undefined;
              const bg = getBlockBgColor(color);
              if (!color || color === "default" || !bg) return {};
              return {
                "data-block-color": color,
                style: `background-color: ${bg}; border-radius: 0.375rem; padding: 0.125rem 0.375rem;`,
              };
            },
          },
        },
      },
      {
        types: INDENTABLE_BLOCK_TYPES,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const raw = element.getAttribute("data-indent");
              const parsed = raw ? Number(raw) : 0;
              return Number.isFinite(parsed) ? Math.max(0, Math.min(4, parsed)) : 0;
            },
            renderHTML: (attributes) => {
              const indent = Number(attributes.indent ?? 0);
              if (!indent) return {};
              return {
                "data-indent": String(indent),
                style: `margin-left: ${indent * 1.5}rem;`,
              };
            },
          },
        },
      },
    ];
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (this.editor.isActive("table")) {
          return false;
        }
        if (this.editor.can().sinkListItem("taskItem")) {
          return this.editor.chain().focus().sinkListItem("taskItem").run();
        }
        if (this.editor.can().sinkListItem("listItem")) {
          return this.editor.chain().focus().sinkListItem("listItem").run();
        }

        const { $from } = this.editor.state.selection;
        const parentType = $from.parent.type.name;
        if (INDENTABLE_BLOCK_TYPES.includes(parentType)) {
          const currentIndent = Number($from.parent.attrs.indent ?? 0);
          if (currentIndent < 4) {
            return this.editor
              .chain()
              .focus()
              .updateAttributes(parentType, { indent: currentIndent + 1 })
              .run();
          }
        }
        return true;
      },

      "Shift-Tab": () => {
        if (this.editor.isActive("table")) {
          return false;
        }
        if (this.editor.can().liftListItem("taskItem")) {
          return this.editor.chain().focus().liftListItem("taskItem").run();
        }
        if (this.editor.can().liftListItem("listItem")) {
          return this.editor.chain().focus().liftListItem("listItem").run();
        }

        const { $from } = this.editor.state.selection;
        const parentType = $from.parent.type.name;
        if (INDENTABLE_BLOCK_TYPES.includes(parentType)) {
          const currentIndent = Number($from.parent.attrs.indent ?? 0);
          if (currentIndent > 0) {
            return this.editor
              .chain()
              .focus()
              .updateAttributes(parentType, { indent: currentIndent - 1 })
              .run();
          }
        }
        return true;
      },

      "Mod-Enter": () => {
        const { $from } = this.editor.state.selection;
        for (let depth = $from.depth; depth > 0; depth--) {
          const node = $from.node(depth);
          if (node.type.name === "taskItem") {
            const pos = $from.before(depth);
            const tr = this.editor.state.tr.setNodeMarkup(pos, undefined, {
              ...node.attrs,
              checked: !node.attrs.checked,
            });
            this.editor.view.dispatch(tr);
            return true;
          }
        }
        return false;
      },

      Backspace: () => {
        const { selection } = this.editor.state;
        if (!selection.empty || selection.$from.parentOffset !== 0) {
          return false;
        }
        const { $from } = selection;
        const parentType = $from.parent.type.name;

        // Reduce indent first when pressing Backspace at start of an indented block
        if (INDENTABLE_BLOCK_TYPES.includes(parentType)) {
          const currentIndent = Number($from.parent.attrs.indent ?? 0);
          if (currentIndent > 0) {
            return this.editor
              .chain()
              .focus()
              .updateAttributes(parentType, { indent: currentIndent - 1 })
              .run();
          }
        }

        if (this.editor.isActive("heading")) {
          return this.editor.chain().focus().setParagraph().run();
        }
        return false;
      },
    };
  },
});
