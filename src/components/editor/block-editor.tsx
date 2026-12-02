"use client";

import * as React from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { ImagePlus, Redo2, Undo2 } from "lucide-react";
import { BlockHandleOverlay } from "@/components/editor/block-handle-overlay";
import { createEditorExtensions } from "@/components/editor/extensions";
import { FloatingToolbar } from "@/components/editor/floating-toolbar";
import { isLikelyMarkdown, parseMarkdownToTipTapBlocks } from "@/lib/editor-markdown";
import {
  CURRENT_DOC_SCHEMA_VERSION,
  type TipTapDocument,
  type VersionedPageDocument,
} from "@/lib/editor-schema";

interface BlockEditorProps {
  workspaceId: string;
  pageId: string;
  initialContent: VersionedPageDocument;
}

export function BlockEditor({ workspaceId, pageId, initialContent }: BlockEditorProps) {
  const [saveStatus, setSaveStatus] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const containerRef = React.useRef<HTMLDivElement>(null);
  const saveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const uploadImage = React.useCallback(
    async (file: File): Promise<string | null> => {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/assets`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { url: string };
      return data.url;
    },
    [workspaceId, pageId]
  );

  const resolveBookmark = React.useCallback(
    async (url: string) => {
      const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/bookmark`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      if (!res.ok) return null;
      return (await res.json()) as { url: string; title: string; description: string };
    },
    [workspaceId, pageId]
  );

  const persistDocument = React.useCallback(
    async (doc: TipTapDocument) => {
      setSaveStatus("saving");
      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/content`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            schemaVersion: CURRENT_DOC_SCHEMA_VERSION,
            doc,
          }),
        });
        if (!res.ok) {
          throw new Error("Save failed");
        }
        setSaveStatus("saved");
      } catch {
        setSaveStatus("error");
      }
    },
    [workspaceId, pageId]
  );

  const extensions = React.useMemo(
    () => createEditorExtensions({ uploadImage, resolveBookmark }),
    [uploadImage, resolveBookmark]
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: initialContent.doc,
    editorProps: {
      attributes: {
        class: "tiptap focus:outline-none min-h-[320px] py-2",
        "data-testid": "block-editor-content",
      },
      handlePaste: (view, event) => {
        const clipboard = event.clipboardData;
        if (!clipboard) return false;

        // 1. Clipboard image paste
        const files = Array.from(clipboard.files ?? []);
        const imageFile = files.find((f) => f.type.startsWith("image/"));
        if (imageFile) {
          event.preventDefault();
          void uploadImage(imageFile).then((url) => {
            if (!url || !editor) return;
            editor
              .chain()
              .focus()
              .insertContent({
                type: "imageBlock",
                attrs: { src: url, alt: imageFile.name, caption: "", widthPercent: 100 },
              })
              .run();
          });
          return true;
        }

        // 2. Plain Markdown paste (when no rich HTML is provided)
        const html = clipboard.getData("text/html");
        const plain = clipboard.getData("text/plain");
        if (!html && plain && isLikelyMarkdown(plain)) {
          event.preventDefault();
          const blocks = parseMarkdownToTipTapBlocks(plain);
          const { state } = view;
          const pos = state.selection.from;
          if (editor) {
            editor.chain().focus().insertContentAt(pos, blocks).run();
          }
          return true;
        }

        // 3. Rich HTML & plain text fallback handled by ProseMirror
        return false;
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      setSaveStatus("saving");
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      const snapshot = currentEditor.getJSON() as TipTapDocument;
      saveTimerRef.current = setTimeout(() => {
        void persistDocument(snapshot);
      }, 800);
    },
  });

  React.useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  async function handleToolbarImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !editor) return;
    const url = await uploadImage(file);
    if (url) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "imageBlock",
          attrs: { src: url, alt: file.name, caption: "", widthPercent: 100 },
        })
        .run();
    }
    e.target.value = "";
  }

  return (
    <div className="space-y-2" data-testid="block-editor">
      <div className="flex items-center justify-between border-b border-border/60 pb-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Undo"
            disabled={!editor?.can().undo()}
            onClick={() => editor?.chain().focus().undo().run()}
            className="flex h-7 w-7 items-center justify-center rounded hover:bg-accent disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            disabled={!editor?.can().redo()}
            onClick={() => editor?.chain().focus().redo().run()}
            className="flex h-7 w-7 items-center justify-center rounded hover:bg-accent disabled:opacity-40 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <label className="ml-1 inline-flex h-7 cursor-pointer items-center gap-1.5 rounded px-2 hover:bg-accent hover:text-foreground">
            <ImagePlus className="h-3.5 w-3.5" />
            <span>Add image</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              data-testid="editor-image-upload-input"
              onChange={handleToolbarImageUpload}
            />
          </label>
        </div>

        <span data-testid="editor-save-status">
          {saveStatus === "saving" && "Saving..."}
          {saveStatus === "saved" && "Saved"}
          {saveStatus === "error" && "Save failed"}
        </span>
      </div>

      <div ref={containerRef} className="relative pl-10">
        {editor && (
          <>
            <FloatingToolbar editor={editor} />
            <BlockHandleOverlay editor={editor} containerRef={containerRef} />
          </>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
