"use client";

import * as React from "react";
import type { Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  Bold,
  Code,
  Highlighter,
  Italic,
  Link2,
  MessageSquarePlus,
  Palette,
  Sparkles,
  Strikethrough,
  Underline,
} from "lucide-react";
import type { AiEditorAction } from "@/lib/ai";
import { BLOCK_COLORS } from "@/lib/editor-schema";
import { cn } from "@/lib/utils";

const HIGHLIGHT_SWATCHES = [
  { id: "none", label: "None", hex: null },
  { id: "yellow", label: "Yellow", hex: "#fef08a" },
  { id: "green", label: "Green", hex: "#bbf7d0" },
  { id: "blue", label: "Blue", hex: "#bfdbfe" },
  { id: "pink", label: "Pink", hex: "#fbcfe8" },
];

export function FloatingToolbar({
  editor,
  onCommentSelection,
  onAiAction,
}: {
  editor: Editor;
  onCommentSelection?: (quotedText: string) => void;
  onAiAction?: (action: AiEditorAction, selectedText: string) => void;
}) {
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [colorOpen, setColorOpen] = React.useState(false);
  const [aiOpen, setAiOpen] = React.useState(false);
  const [linkUrl, setLinkUrl] = React.useState("");

  function openLinkEditor() {
    const existing = editor.getAttributes("link").href as string | undefined;
    setLinkUrl(existing ?? "");
    setLinkOpen((prev) => !prev);
    setColorOpen(false);
  }

  function applyLink(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: trimmed }).run();
    }
    setLinkOpen(false);
  }

  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ state }) => !state.selection.empty && !editor.isActive("codeBlock")}
    >
      <div
        data-testid="floating-toolbar"
        className="flex flex-col gap-1.5 rounded-lg border border-border bg-background p-1 shadow-lg"
      >
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Bold"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded hover:bg-accent cursor-pointer",
              editor.isActive("bold") && "bg-accent font-bold"
            )}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Italic"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded hover:bg-accent cursor-pointer",
              editor.isActive("italic") && "bg-accent"
            )}
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Underline"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded hover:bg-accent cursor-pointer",
              editor.isActive("underline") && "bg-accent"
            )}
          >
            <Underline className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Strikethrough"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded hover:bg-accent cursor-pointer",
              editor.isActive("strike") && "bg-accent"
            )}
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Inline code"
            onClick={() => editor.chain().focus().toggleCode().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded hover:bg-accent cursor-pointer",
              editor.isActive("code") && "bg-accent"
            )}
          >
            <Code className="h-3.5 w-3.5" />
          </button>

          <div className="mx-0.5 h-4 w-px bg-border" />

          <button
            type="button"
            aria-label="Link"
            onClick={openLinkEditor}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded hover:bg-accent cursor-pointer",
              editor.isActive("link") && "bg-accent"
            )}
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Text color and highlight"
            onClick={() => {
              setColorOpen((prev) => !prev);
              setLinkOpen(false);
            }}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded hover:bg-accent cursor-pointer",
              colorOpen && "bg-accent"
            )}
          >
            <Palette className="h-3.5 w-3.5" />
          </button>
          {onCommentSelection && (
            <button
              type="button"
              aria-label="Comment on selection"
              data-testid="floating-comment-button"
              onClick={() => {
                const { from, to } = editor.state.selection;
                const selected = editor.state.doc.textBetween(from, to, " ").trim();
                if (selected) {
                  editor.chain().focus().setHighlight({ color: "#fef08a" }).run();
                  onCommentSelection(selected);
                }
              }}
              className="flex h-7 items-center gap-1 rounded px-1.5 text-xs hover:bg-accent cursor-pointer"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>Comment</span>
            </button>
          )}
          {onAiAction && (
            <button
              type="button"
              aria-label="Ask AI on selection"
              data-testid="floating-ai-button"
              onClick={() => {
                setAiOpen((prev) => !prev);
                setLinkOpen(false);
                setColorOpen(false);
              }}
              className="flex h-7 items-center gap-1 rounded px-2 text-xs text-primary hover:bg-accent cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI</span>
            </button>
          )}
        </div>

        {aiOpen && onAiAction && (
          <div
            data-testid="floating-ai-menu"
            className="flex flex-wrap gap-1 border-t border-border p-1.5"
          >
            {(
              [
                { id: "improve", label: "Improve writing" },
                { id: "fix_grammar", label: "Fix grammar" },
                { id: "shorten", label: "Shorten" },
                { id: "expand", label: "Expand" },
                { id: "change_tone", label: "Change tone" },
                { id: "translate", label: "Translate" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`ai-action-${opt.id}`}
                onClick={() => {
                  const { from, to } = editor.state.selection;
                  const text = editor.state.doc.textBetween(from, to, " ").trim();
                  setAiOpen(false);
                  onAiAction(opt.id, text);
                }}
                className="rounded border border-border px-2 py-0.5 text-[11px] hover:bg-accent cursor-pointer"
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {linkOpen && (
          <form
            onSubmit={applyLink}
            className="flex items-center gap-1 border-t border-border pt-1"
          >
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://example.com"
              className="h-7 w-44 rounded border border-border bg-background px-2 text-xs focus:outline-none"
              autoFocus
            />
            <button
              type="submit"
              className="h-7 rounded bg-foreground px-2 text-xs font-medium text-background cursor-pointer"
            >
              Set
            </button>
          </form>
        )}

        {colorOpen && (
          <div className="space-y-1.5 border-t border-border p-1.5">
            <div className="text-[10px] font-medium uppercase text-muted-foreground">
              Text color
            </div>
            <div className="flex flex-wrap gap-1">
              {BLOCK_COLORS.map((c) => (
                <button
                  key={`tc-${c.id}`}
                  type="button"
                  title={c.label}
                  onClick={() => {
                    if (!c.textHex) {
                      editor.chain().focus().unsetColor().run();
                    } else {
                      editor.chain().focus().setColor(c.textHex).run();
                    }
                    setColorOpen(false);
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded border border-border text-xs font-semibold hover:bg-accent cursor-pointer"
                  style={{ color: c.textHex ?? "inherit" }}
                >
                  A
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 text-[10px] font-medium uppercase text-muted-foreground">
              <Highlighter className="h-3 w-3" />
              Highlight
            </div>
            <div className="flex flex-wrap gap-1">
              {HIGHLIGHT_SWATCHES.map((sw) => (
                <button
                  key={`hl-${sw.id}`}
                  type="button"
                  title={sw.label}
                  onClick={() => {
                    if (!sw.hex) {
                      editor.chain().focus().unsetHighlight().run();
                    } else {
                      editor.chain().focus().setHighlight({ color: sw.hex }).run();
                    }
                    setColorOpen(false);
                  }}
                  className="h-5 w-5 rounded border border-border cursor-pointer"
                  style={{ backgroundColor: sw.hex ?? "transparent" }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </BubbleMenu>
  );
}
