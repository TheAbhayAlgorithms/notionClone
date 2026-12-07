"use client";

import * as React from "react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { EditorContent, useEditor } from "@tiptap/react";
import { ImagePlus, Redo2, Sparkles, Undo2, Wifi, WifiOff } from "lucide-react";
import { IndexeddbPersistence } from "y-indexeddb";
import * as Y from "yjs";
import { AiAssistantPopover } from "@/components/editor/ai-assistant-popover";
import { BlockHandleOverlay } from "@/components/editor/block-handle-overlay";
import { createEditorExtensions } from "@/components/editor/extensions";
import type { WorkspaceSuggestionSource } from "@/components/editor/extensions/trigger-menus";
import { FloatingToolbar } from "@/components/editor/floating-toolbar";
import type { AiEditorAction } from "@/lib/ai";
import { isLikelyMarkdown, parseMarkdownToTipTapBlocks } from "@/lib/editor-markdown";
import {
  CURRENT_DOC_SCHEMA_VERSION,
  type TipTapDocument,
  type VersionedPageDocument,
} from "@/lib/editor-schema";
import type { QuickFindMember, QuickFindPage } from "@/server/services/quick-find";

interface BlockEditorProps {
  workspaceId: string;
  pageId: string;
  initialContent: VersionedPageDocument;
  onRequestComment?: (quotedText: string) => void;
  restoredContent?: { key: number; doc: TipTapDocument } | null;
}

const quickFindCache = new Map<string, { pages: QuickFindPage[]; members: QuickFindMember[] }>();

interface CollabUserInfo {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  color: string;
}

interface CollabBundle {
  ydoc: Y.Doc;
  provider: HocuspocusProvider;
  indexeddb: IndexeddbPersistence;
  user: CollabUserInfo;
  readOnly: boolean;
}

interface PresenceUser {
  clientId: number;
  id: string;
  name: string;
  color: string;
  isTyping: boolean;
}

export function BlockEditor({
  workspaceId,
  pageId,
  initialContent,
  onRequestComment,
  restoredContent,
}: BlockEditorProps) {
  const [saveStatus, setSaveStatus] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const [collabBundle, setCollabBundle] = React.useState<CollabBundle | null>(null);
  const [connectionStatus, setConnectionStatus] = React.useState<
    "connecting" | "connected" | "disconnected"
  >("connecting");
  const [presenceUsers, setPresenceUsers] = React.useState<PresenceUser[]>([]);
  const [aiState, setAiState] = React.useState<{
    action: AiEditorAction;
    selectedText: string;
  } | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const saveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    let activeBundle: CollabBundle | null = null;

    void fetch(`/api/auth/collab-token?pageId=${encodeURIComponent(pageId)}`)
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          token: string;
          readOnly: boolean;
          wsUrl: string;
          user: CollabUserInfo;
        };
        if (cancelled) return;

        const ydoc = new Y.Doc();
        const indexeddb = new IndexeddbPersistence(`notion-clone-page-${pageId}`, ydoc);
        const provider = new HocuspocusProvider({
          url: data.wsUrl,
          name: pageId,
          document: ydoc,
          token: data.token,
        });

        provider.on(
          "status",
          ({ status }: { status: "connecting" | "connected" | "disconnected" }) => {
            if (!cancelled) setConnectionStatus(status);
          }
        );

        provider.on("synced", () => {
          if (!cancelled) setSaveStatus("saved");
        });

        const updatePresence = () => {
          if (cancelled || !provider.awareness) return;
          const list: PresenceUser[] = [];
          provider.awareness.getStates().forEach((state, clientId) => {
            const u = state?.user as { id?: string; name?: string; color?: string } | undefined;
            if (u?.name) {
              list.push({
                clientId,
                id: u.id ?? String(clientId),
                name: u.name,
                color: u.color ?? "#2563eb",
                isTyping: Boolean(state?.isTyping),
              });
            }
          });
          setPresenceUsers(list);
        };

        provider.awareness?.setLocalStateField("user", {
          id: data.user.id,
          name: data.user.name,
          color: data.user.color,
        });
        provider.awareness?.on("change", updatePresence);
        updatePresence();

        activeBundle = {
          ydoc,
          provider,
          indexeddb,
          user: data.user,
          readOnly: data.readOnly,
        };
        setCollabBundle(activeBundle);
      })
      .catch(() => {
        if (!cancelled) setConnectionStatus("disconnected");
      });

    return () => {
      cancelled = true;
      if (activeBundle) {
        activeBundle.provider.destroy();
        void activeBundle.indexeddb.destroy();
        activeBundle.ydoc.destroy();
      }
    };
  }, [pageId]);

  const fetchQuickFind = React.useCallback(async () => {
    const res = await fetch(`/api/workspaces/${workspaceId}/quick-find`);
    if (res.ok) {
      const data = (await res.json()) as {
        pages: QuickFindPage[];
        members: QuickFindMember[];
      };
      quickFindCache.set(workspaceId, data);
      return data;
    }
    return quickFindCache.get(workspaceId) ?? { pages: [], members: [] };
  }, [workspaceId]);

  React.useEffect(() => {
    void fetchQuickFind();
  }, [fetchQuickFind]);

  const suggestionSource = React.useMemo<WorkspaceSuggestionSource>(
    () => ({
      getQuickFind: async () => {
        const cached = quickFindCache.get(workspaceId);
        if (cached) {
          void fetchQuickFind();
          return cached;
        }
        return fetchQuickFind();
      },
      createPageFromLink: async (title: string) => {
        const res = await fetch(`/api/workspaces/${workspaceId}/pages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ parentId: pageId, title }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          page: { id: string; title: string; icon: string | null };
        };
        void fetchQuickFind();
        return data.page;
      },
    }),
    [workspaceId, pageId, fetchQuickFind]
  );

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
    () =>
      createEditorExtensions({
        workspaceId,
        pageId,
        uploadImage,
        resolveBookmark,
        suggestionSource,
        enableTriggers: true,
        ...(collabBundle
          ? {
              collaboration: {
                document: collabBundle.ydoc,
                provider: collabBundle.provider,
                user: {
                  name: collabBundle.user.name,
                  color: collabBundle.user.color,
                },
              },
            }
          : {}),
      }),
    [workspaceId, pageId, uploadImage, resolveBookmark, suggestionSource, collabBundle]
  );

  const editor = useEditor(
    {
      immediatelyRender: false,
      editable: collabBundle ? !collabBundle.readOnly : true,
      extensions,
      ...(collabBundle ? {} : { content: initialContent.doc }),
      editorProps: {
        attributes: {
          class: "tiptap focus:outline-none min-h-[320px] py-2",
          "data-testid": "block-editor-content",
        },
        handlePaste: (view, event) => {
          const clipboard = event.clipboardData;
          if (!clipboard) return false;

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

          return false;
        },
      },
      onUpdate: ({ editor: currentEditor }) => {
        if (collabBundle) {
          collabBundle.provider.awareness?.setLocalStateField("isTyping", true);
          if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
          typingTimerRef.current = setTimeout(() => {
            collabBundle.provider.awareness?.setLocalStateField("isTyping", false);
          }, 1200);
          setSaveStatus("saved");
          return;
        }

        setSaveStatus("saving");
        if (saveTimerRef.current) {
          clearTimeout(saveTimerRef.current);
        }
        const snapshot = currentEditor.getJSON() as TipTapDocument;
        saveTimerRef.current = setTimeout(() => {
          void persistDocument(snapshot);
        }, 800);
      },
    },
    [collabBundle]
  );

  React.useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    if (!editor || !restoredContent) return;
    editor.commands.setContent(restoredContent.doc);
  }, [editor, restoredContent]);

  React.useEffect(() => {
    function onAskAi() {
      setAiState({ action: "ask_ai", selectedText: "" });
    }
    window.addEventListener("notion-ask-ai", onAskAi);
    return () => window.removeEventListener("notion-ask-ai", onAskAi);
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

        <div className="flex items-center gap-3">
          {/* Presence Avatars & Typing Indicator */}
          {presenceUsers.length > 0 && (
            <div className="flex items-center gap-1.5" data-testid="collab-presence-avatars">
              <div className="flex -space-x-1.5">
                {presenceUsers.slice(0, 5).map((u) => (
                  <span
                    key={u.clientId}
                    title={u.name}
                    style={{ backgroundColor: u.color }}
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-background text-[10px] font-semibold text-white"
                  >
                    {u.name.charAt(0).toUpperCase()}
                  </span>
                ))}
              </div>
              {(() => {
                const typingOther = presenceUsers.find(
                  (u) => u.isTyping && u.id !== collabBundle?.user.id
                );
                return typingOther ? (
                  <span className="text-[11px] italic text-muted-foreground">
                    {typingOther.name} is typing...
                  </span>
                ) : null;
              })()}
            </div>
          )}

          {/* Connection Status Indicator */}
          <span
            data-testid="collab-connection-status"
            className="inline-flex items-center gap-1 text-[11px]"
          >
            {connectionStatus === "connected" ? (
              <>
                <Wifi className="h-3 w-3 text-emerald-500" />
                <span>Connected</span>
              </>
            ) : connectionStatus === "disconnected" ? (
              <>
                <WifiOff className="h-3 w-3 text-amber-500" />
                <span>Offline (saved locally)</span>
              </>
            ) : (
              <span>Connecting...</span>
            )}
          </span>

          <span data-testid="editor-save-status">
            {saveStatus === "saving" && "Saving..."}
            {saveStatus === "saved" && "Saved"}
            {saveStatus === "error" && "Save failed"}
          </span>
        </div>
      </div>

      {/* Page AI Actions */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
          <Sparkles className="h-3 w-3 text-primary" />
          AI:
        </span>
        {(
          [
            { id: "summarize", label: "Summarize page" },
            { id: "action_items", label: "Extract action items" },
            { id: "outline", label: "Generate outline" },
            { id: "continue_writing", label: "Continue writing" },
          ] as const
        ).map((act) => (
          <button
            key={act.id}
            type="button"
            data-testid={`page-ai-${act.id}`}
            onClick={() => {
              const pageText = editor?.getText() ?? "";
              setAiState({ action: act.id, selectedText: pageText });
            }}
            className="rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
          >
            {act.label}
          </button>
        ))}
      </div>

      {aiState && (
        <AiAssistantPopover
          workspaceId={workspaceId}
          pageId={pageId}
          initialAction={aiState.action}
          selectedText={aiState.selectedText}
          onInsert={(text) => {
            editor?.chain().focus().insertContent(text).run();
            setAiState(null);
          }}
          onReplace={(text) => {
            editor?.chain().focus().deleteSelection().insertContent(text).run();
            setAiState(null);
          }}
          onClose={() => setAiState(null)}
        />
      )}

      <div ref={containerRef} className="relative pl-10">
        {editor && (
          <>
            <FloatingToolbar
              editor={editor}
              onCommentSelection={onRequestComment}
              onAiAction={(action, selectedText) => setAiState({ action, selectedText })}
            />
            <BlockHandleOverlay editor={editor} containerRef={containerRef} />
          </>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
