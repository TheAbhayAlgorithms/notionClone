import type { AnyExtension } from "@tiptap/core";
import { Collaboration } from "@tiptap/extension-collaboration";
import { CollaborationCaret } from "@tiptap/extension-collaboration-caret";
import { Highlight } from "@tiptap/extension-highlight";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { TaskList } from "@tiptap/extension-task-list";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import StarterKit from "@tiptap/starter-kit";
import type * as Y from "yjs";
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
import { DatabaseEmbedNode } from "@/components/editor/extensions/database-embed-node";
import { MentionNode, PageLinkNode } from "@/components/editor/extensions/mention-link-nodes";
import { CustomTaskItem } from "@/components/editor/extensions/todo-shortcut";
import {
  MentionMenuExtension,
  PageLinkMenuExtension,
  SlashMenuExtension,
  type WorkspaceSuggestionSource,
} from "@/components/editor/extensions/trigger-menus";

const lowlight = createLowlight(common);

export interface EditorExtensionOptions {
  workspaceId?: string;
  pageId?: string;
  uploadImage?: ImageBlockOptions["uploadImage"];
  resolveBookmark?: BookmarkOptions["resolveBookmark"];
  suggestionSource?: WorkspaceSuggestionSource;
  enableTriggers?: boolean;
  collaboration?: {
    document: Y.Doc;
    provider: unknown;
    user: { name: string; color: string };
  };
}

export function createEditorExtensions(options: EditorExtensionOptions = {}): AnyExtension[] {
  const workspaceId = options.workspaceId ?? "";
  const pageId = options.pageId ?? "";
  const extensions: AnyExtension[] = [
    StarterKit.configure({
      codeBlock: false,
      ...(options.collaboration ? { undoRedo: false } : {}),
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
      placeholder: "Type '/' for commands, '@' to mention, or '[[' to link a page...",
    }),
    ToggleNode,
    CalloutNode,
    ImageBlockNode.configure({ uploadImage: options.uploadImage }),
    BookmarkNode.configure({ resolveBookmark: options.resolveBookmark }),
    ColumnsNode,
    ColumnNode,
    DatabaseEmbedNode.configure({ workspaceId, pageId }),
    MentionNode.configure({ workspaceId }),
    PageLinkNode.configure({ workspaceId }),
  ];

  if (options.enableTriggers) {
    extensions.push(
      SlashMenuExtension,
      MentionMenuExtension.configure({ source: options.suggestionSource }),
      PageLinkMenuExtension.configure({ source: options.suggestionSource })
    );
  }

  if (options.collaboration) {
    extensions.push(
      Collaboration.configure({
        document: options.collaboration.document,
      }),
      CollaborationCaret.configure({
        provider: options.collaboration.provider,
        user: options.collaboration.user,
      })
    );
  }

  return extensions;
}
