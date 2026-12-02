import type { AnyExtension } from "@tiptap/core";
import { Highlight } from "@tiptap/extension-highlight";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { TaskList } from "@tiptap/extension-task-list";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import StarterKit from "@tiptap/starter-kit";
import { common, createLowlight } from "lowlight";
import { BlockAttributes } from "@/components/editor/extensions/block-attributes";
import {
  BookmarkNode,
  CalloutNode,
  CodeBlockWithPicker,
  ColumnNode,
  ColumnsNode,
  ImageBlockNode,
  ToggleNode,
  type BookmarkOptions,
  type ImageBlockOptions,
} from "@/components/editor/extensions/custom-nodes";
import { CustomTaskItem } from "@/components/editor/extensions/todo-shortcut";

const lowlight = createLowlight(common);

export interface EditorExtensionOptions {
  uploadImage?: ImageBlockOptions["uploadImage"];
  resolveBookmark?: BookmarkOptions["resolveBookmark"];
}

export function createEditorExtensions(options: EditorExtensionOptions = {}): AnyExtension[] {
  return [
    StarterKit.configure({
      codeBlock: false,
      heading: { levels: [1, 2, 3] },
      link: {
        openOnClick: false,
        autolink: true,
      },
    }),
    BlockAttributes,
    TextStyle,
    Color,
    Highlight.configure({ multicolor: true }),
    TaskList,
    CustomTaskItem.configure({ nested: true }),
    CodeBlockWithPicker.configure({ lowlight }),
    Table.configure({ resizable: true }),
    TableRow,
    TableHeader,
    TableCell,
    Placeholder.configure({
      placeholder: "Start typing, or use markdown shortcuts (#, -, [], >, ---, ```)...",
    }),
    ToggleNode,
    CalloutNode,
    ImageBlockNode.configure({ uploadImage: options.uploadImage }),
    BookmarkNode.configure({ resolveBookmark: options.resolveBookmark }),
    ColumnsNode,
    ColumnNode,
  ];
}
