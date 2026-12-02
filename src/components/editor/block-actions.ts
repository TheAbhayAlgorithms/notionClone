import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";

export type TurnIntoTarget =
  | "paragraph"
  | "heading1"
  | "heading2"
  | "heading3"
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "blockquote"
  | "toggle"
  | "callout"
  | "codeBlock";

export type InsertableBlockKind =
  | "paragraph"
  | "heading1"
  | "toggle"
  | "callout"
  | "divider"
  | "codeBlock"
  | "imageBlock"
  | "bookmark"
  | "table"
  | "columns2"
  | "columns3";

function focusBlockContentStart(editor: Editor, blockPos: number) {
  const { state, view } = editor;
  const node = state.doc.nodeAt(blockPos);
  if (!node) return;
  const targetPos = Math.min(blockPos + 1, state.doc.content.size);
  const tr = state.tr.setSelection(TextSelection.near(state.doc.resolve(targetPos)));
  view.dispatch(tr);
}

export function turnBlockInto(editor: Editor, blockPos: number, target: TurnIntoTarget): boolean {
  const node = editor.state.doc.nodeAt(blockPos);
  if (!node) return false;

  // Convert wrapper/container blocks (toggle, callout) or standard text blocks cleanly
  if (target === "toggle" || target === "callout") {
    const textContent = node.textContent;
    const innerParagraph = {
      type: "paragraph",
      ...(textContent ? { content: [{ type: "text", text: textContent }] } : {}),
    };
    const replacement =
      target === "toggle"
        ? { type: "toggle", attrs: { summary: "Toggle", open: true }, content: [innerParagraph] }
        : { type: "callout", attrs: { emoji: "💡" }, content: [innerParagraph] };

    return editor
      .chain()
      .focus()
      .insertContentAt({ from: blockPos, to: blockPos + node.nodeSize }, replacement)
      .run();
  }

  // If currently inside toggle or callout, unwrap its text into the target block
  if (node.type.name === "toggle" || node.type.name === "callout") {
    const textContent = node.textContent;
    const paragraph = {
      type: "paragraph",
      ...(textContent ? { content: [{ type: "text", text: textContent }] } : {}),
    };
    editor
      .chain()
      .focus()
      .insertContentAt({ from: blockPos, to: blockPos + node.nodeSize }, paragraph)
      .run();
  }

  focusBlockContentStart(editor, blockPos);

  switch (target) {
    case "paragraph":
      return editor.chain().focus().setParagraph().run();
    case "heading1":
      return editor.chain().focus().setHeading({ level: 1 }).run();
    case "heading2":
      return editor.chain().focus().setHeading({ level: 2 }).run();
    case "heading3":
      return editor.chain().focus().setHeading({ level: 3 }).run();
    case "bulletList":
      return editor.chain().focus().toggleBulletList().run();
    case "orderedList":
      return editor.chain().focus().toggleOrderedList().run();
    case "taskList":
      return editor.chain().focus().toggleTaskList().run();
    case "blockquote":
      return editor.chain().focus().setBlockquote().run();
    case "codeBlock":
      return editor.chain().focus().setCodeBlock().run();
    default:
      return false;
  }
}

export function deleteBlockAt(editor: Editor, blockPos: number): boolean {
  const node = editor.state.doc.nodeAt(blockPos);
  if (!node) return false;
  return editor
    .chain()
    .focus()
    .deleteRange({ from: blockPos, to: blockPos + node.nodeSize })
    .run();
}

export function duplicateBlockAt(editor: Editor, blockPos: number): boolean {
  const node = editor.state.doc.nodeAt(blockPos);
  if (!node) return false;
  const insertPos = blockPos + node.nodeSize;
  return editor.chain().focus().insertContentAt(insertPos, node.toJSON()).run();
}

export function setBlockColorAt(editor: Editor, blockPos: number, colorId: string): boolean {
  const { state, view } = editor;
  const node = state.doc.nodeAt(blockPos);
  if (!node) return false;
  if (!("blockColor" in node.attrs)) return false;

  const tr = state.tr.setNodeMarkup(blockPos, undefined, {
    ...node.attrs,
    blockColor: colorId,
  });
  view.dispatch(tr);
  return true;
}

export function reorderOrNestBlock(
  editor: Editor,
  fromPos: number,
  toPos: number,
  mode: "before" | "after" | "nest"
): boolean {
  if (fromPos === toPos) return false;
  const { state, view } = editor;
  const sourceNode = state.doc.nodeAt(fromPos);
  const targetNode = state.doc.nodeAt(toPos);
  if (!sourceNode || !targetNode) return false;

  const tr = state.tr;
  const sourceEnd = fromPos + sourceNode.nodeSize;

  if (
    mode === "nest" &&
    (targetNode.type.name === "toggle" || targetNode.type.name === "callout")
  ) {
    // Insert inside the target container at the end of its children
    let insertInsidePos = toPos + targetNode.nodeSize - 1;
    tr.delete(fromPos, sourceEnd);
    insertInsidePos = tr.mapping.map(insertInsidePos);
    tr.insert(insertInsidePos, sourceNode);
    view.dispatch(tr);
    return true;
  }

  let insertPos = mode === "before" ? toPos : toPos + targetNode.nodeSize;
  if (mode === "nest") {
    // For non-container blocks, nesting indents the block right after target
    const nextAttrs =
      "indent" in sourceNode.attrs
        ? {
            ...sourceNode.attrs,
            indent: Math.min(4, Number(sourceNode.attrs.indent ?? 0) + 1),
          }
        : sourceNode.attrs;
    const indentedNode = sourceNode.type.create(nextAttrs, sourceNode.content, sourceNode.marks);
    tr.delete(fromPos, sourceEnd);
    insertPos = tr.mapping.map(toPos + targetNode.nodeSize);
    tr.insert(insertPos, indentedNode);
    view.dispatch(tr);
    return true;
  }

  tr.delete(fromPos, sourceEnd);
  insertPos = tr.mapping.map(insertPos);
  tr.insert(insertPos, sourceNode);
  view.dispatch(tr);
  return true;
}

export function insertBlockAfter(
  editor: Editor,
  blockPos: number,
  kind: InsertableBlockKind
): boolean {
  const node = editor.state.doc.nodeAt(blockPos);
  const insertPos = node ? blockPos + node.nodeSize : editor.state.doc.content.size;

  switch (kind) {
    case "paragraph":
      return editor.chain().focus().insertContentAt(insertPos, { type: "paragraph" }).run();
    case "heading1":
      return editor
        .chain()
        .focus()
        .insertContentAt(insertPos, { type: "heading", attrs: { level: 1 } })
        .run();
    case "toggle":
      return editor
        .chain()
        .focus()
        .insertContentAt(insertPos, {
          type: "toggle",
          attrs: { summary: "Toggle", open: true },
          content: [{ type: "paragraph" }],
        })
        .run();
    case "callout":
      return editor
        .chain()
        .focus()
        .insertContentAt(insertPos, {
          type: "callout",
          attrs: { emoji: "💡" },
          content: [{ type: "paragraph" }],
        })
        .run();
    case "divider":
      return editor.chain().focus().insertContentAt(insertPos, { type: "horizontalRule" }).run();
    case "codeBlock":
      return editor
        .chain()
        .focus()
        .insertContentAt(insertPos, {
          type: "codeBlock",
          attrs: { language: "typescript" },
        })
        .run();
    case "imageBlock":
      return editor
        .chain()
        .focus()
        .insertContentAt(insertPos, {
          type: "imageBlock",
          attrs: { src: "", alt: "", caption: "", widthPercent: 100 },
        })
        .run();
    case "bookmark":
      return editor
        .chain()
        .focus()
        .insertContentAt(insertPos, {
          type: "bookmark",
          attrs: { url: "", title: "", description: "" },
        })
        .run();
    case "table":
      return editor
        .chain()
        .focus()
        .setTextSelection(Math.max(1, insertPos - 1))
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run();
    case "columns2":
      return editor
        .chain()
        .focus()
        .insertContentAt(insertPos, {
          type: "columns",
          attrs: { count: 2 },
          content: [
            { type: "column", content: [{ type: "paragraph" }] },
            { type: "column", content: [{ type: "paragraph" }] },
          ],
        })
        .run();
    case "columns3":
      return editor
        .chain()
        .focus()
        .insertContentAt(insertPos, {
          type: "columns",
          attrs: { count: 3 },
          content: [
            { type: "column", content: [{ type: "paragraph" }] },
            { type: "column", content: [{ type: "paragraph" }] },
            { type: "column", content: [{ type: "paragraph" }] },
          ],
        })
        .run();
    default:
      return false;
  }
}
