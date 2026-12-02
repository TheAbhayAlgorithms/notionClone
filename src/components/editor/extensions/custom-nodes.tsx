"use client";

import * as React from "react";
import { Node, mergeAttributes, wrappingInputRule } from "@tiptap/core";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { ChevronDown, ChevronRight, ExternalLink, ImagePlus, Link2, Trash2 } from "lucide-react";
import { CODE_LANGUAGES, getBlockBgColor } from "@/lib/editor-schema";

const CALLOUT_EMOJIS = ["💡", "📌", "⚠️", "✅", "🔥", "📝", "🚀"];

/* -------------------------------------------------------------------------- */
/* Toggle Block                                                               */
/* -------------------------------------------------------------------------- */

function ToggleNodeView({ node, updateAttributes }: NodeViewProps) {
  const open = Boolean(node.attrs.open);
  const summary = String(node.attrs.summary ?? "");

  return (
    <NodeViewWrapper
      data-testid="block-toggle"
      className="my-1.5 rounded-md border border-border/60 bg-muted/20 px-3 py-2"
    >
      <div className="flex items-center gap-1.5" contentEditable={false}>
        <button
          type="button"
          onClick={() => updateAttributes({ open: !open })}
          aria-label={open ? "Collapse toggle" : "Expand toggle"}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-accent cursor-pointer"
        >
          {open ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          )}
        </button>
        <input
          type="text"
          value={summary}
          onChange={(e) => updateAttributes({ summary: e.target.value })}
          placeholder="Toggle heading..."
          className="w-full bg-transparent text-sm font-medium focus:outline-none"
        />
      </div>
      {open && (
        <div className="mt-1.5 pl-6">
          <NodeViewContent />
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const ToggleNode = Node.create({
  name: "toggle",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      summary: { default: "Toggle" },
      open: { default: true },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="toggle"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "toggle" }), 0];
  },

  addInputRules() {
    return [
      wrappingInputRule({
        find: /^>>>\s$/,
        type: this.type,
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ToggleNodeView);
  },
});

/* -------------------------------------------------------------------------- */
/* Callout Block                                                              */
/* -------------------------------------------------------------------------- */

function CalloutNodeView({ node, updateAttributes }: NodeViewProps) {
  const emoji = String(node.attrs.emoji ?? "💡");
  const bg = getBlockBgColor(node.attrs.blockColor) ?? "rgba(120, 119, 116, 0.1)";

  function cycleEmoji() {
    const idx = CALLOUT_EMOJIS.indexOf(emoji);
    const next = CALLOUT_EMOJIS[(idx + 1) % CALLOUT_EMOJIS.length] ?? "💡";
    updateAttributes({ emoji: next });
  }

  return (
    <NodeViewWrapper
      data-testid="block-callout"
      className="my-2 flex items-start gap-3 rounded-lg border border-border/60 p-3"
      style={{ backgroundColor: bg }}
    >
      <button
        type="button"
        contentEditable={false}
        onClick={cycleEmoji}
        title="Click to change callout emoji"
        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
      >
        <span className="text-lg">{emoji}</span>
      </button>
      <div className="min-w-0 flex-1">
        <NodeViewContent />
      </div>
    </NodeViewWrapper>
  );
}

export const CalloutNode = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      emoji: { default: "💡" },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "callout" }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },
});

/* -------------------------------------------------------------------------- */
/* Code Block with Language Picker                                            */
/* -------------------------------------------------------------------------- */

function CodeBlockNodeView({ node, updateAttributes }: NodeViewProps) {
  const language = String(node.attrs.language ?? "plaintext");

  return (
    <NodeViewWrapper
      data-testid="block-code"
      className="my-2 overflow-hidden rounded-lg border border-border bg-muted/50"
    >
      <div
        contentEditable={false}
        className="flex items-center justify-between border-b border-border/60 px-3 py-1.5 text-xs text-muted-foreground"
      >
        <span>Code</span>
        <select
          aria-label="Code language"
          value={language}
          onChange={(e) => updateAttributes({ language: e.target.value })}
          className="rounded border border-border bg-background px-2 py-0.5 text-xs text-foreground focus:outline-none"
        >
          {CODE_LANGUAGES.map((lang) => (
            <option key={lang.value} value={lang.value}>
              {lang.label}
            </option>
          ))}
        </select>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-sm">
        <NodeViewContent />
      </pre>
    </NodeViewWrapper>
  );
}

export const CodeBlockWithPicker = CodeBlockLowlight.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockNodeView);
  },
});

/* -------------------------------------------------------------------------- */
/* Image Block (upload, resize, caption)                                      */
/* -------------------------------------------------------------------------- */

export interface ImageBlockOptions {
  uploadImage?: (file: File) => Promise<string | null>;
}

function ImageBlockNodeView({ node, updateAttributes, deleteNode, extension }: NodeViewProps) {
  const src = String(node.attrs.src ?? "");
  const caption = String(node.attrs.caption ?? "");
  const widthPercent = Number(node.attrs.widthPercent ?? 100);
  const [uploading, setUploading] = React.useState(false);
  const [urlInput, setUrlInput] = React.useState("");
  const containerRef = React.useRef<HTMLDivElement>(null);

  const uploadImage = (extension.options as ImageBlockOptions).uploadImage;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !uploadImage) return;
    setUploading(true);
    try {
      const uploadedUrl = await uploadImage(file);
      if (uploadedUrl) {
        updateAttributes({ src: uploadedUrl, alt: file.name });
      }
    } finally {
      setUploading(false);
    }
  }

  function startResize(e: React.MouseEvent) {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = widthPercent;
    const parentWidth = containerRef.current?.parentElement?.clientWidth ?? 600;

    function onMove(moveEvent: MouseEvent) {
      const deltaPx = moveEvent.clientX - startX;
      const deltaPct = (deltaPx / parentWidth) * 100;
      const next = Math.round(Math.max(25, Math.min(100, startWidth + deltaPct)));
      updateAttributes({ widthPercent: next });
    }

    function onUp() {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    }

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }

  if (!src) {
    return (
      <NodeViewWrapper
        contentEditable={false}
        data-testid="block-image-empty"
        className="my-2 rounded-lg border border-dashed border-border bg-muted/20 p-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <ImagePlus className="h-4 w-4" />
            <span>{uploading ? "Uploading image..." : "Add an image"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-accent">
              Upload image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                data-testid="image-block-file-input"
                onChange={handleFileChange}
              />
            </label>
            <input
              type="url"
              placeholder="or paste image URL..."
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && urlInput.trim()) {
                  e.preventDefault();
                  updateAttributes({ src: urlInput.trim() });
                }
              }}
              className="h-8 rounded-md border border-border bg-background px-2.5 text-xs focus:outline-none"
            />
            {urlInput.trim() && (
              <button
                type="button"
                onClick={() => updateAttributes({ src: urlInput.trim() })}
                className="h-8 rounded-md bg-foreground px-2.5 text-xs font-medium text-background cursor-pointer"
              >
                Embed
              </button>
            )}
            <button
              type="button"
              onClick={deleteNode}
              aria-label="Remove image block"
              className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
          </div>
        </div>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper contentEditable={false} data-testid="block-image" className="my-3">
      <div
        ref={containerRef}
        style={{ width: `${widthPercent}%` }}
        className="group relative mx-auto max-w-full"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={String(node.attrs.alt ?? caption ?? "Uploaded image")}
          className="w-full rounded-lg border border-border object-contain"
        />
        <div
          onMouseDown={startResize}
          title="Drag to resize"
          className="absolute right-1 top-1/2 h-10 w-2 -translate-y-1/2 cursor-ew-resize rounded-full bg-black/50 opacity-0 transition-opacity group-hover:opacity-100"
        />
        <input
          type="text"
          value={caption}
          onChange={(e) => updateAttributes({ caption: e.target.value })}
          placeholder="Write a caption..."
          data-testid="image-block-caption"
          className="mt-1.5 w-full bg-transparent text-center text-xs text-muted-foreground focus:outline-none"
        />
      </div>
    </NodeViewWrapper>
  );
}

export const ImageBlockNode = Node.create<ImageBlockOptions>({
  name: "imageBlock",
  group: "block",
  atom: true,
  draggable: true,

  addOptions() {
    return {
      uploadImage: undefined,
    };
  },

  addAttributes() {
    return {
      src: { default: "" },
      alt: { default: "" },
      caption: { default: "" },
      widthPercent: { default: 100 },
    };
  },

  parseHTML() {
    return [{ tag: 'figure[data-type="image-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["figure", mergeAttributes(HTMLAttributes, { "data-type": "image-block" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageBlockNodeView);
  },
});

/* -------------------------------------------------------------------------- */
/* Bookmark / Link Preview Block                                              */
/* -------------------------------------------------------------------------- */

export interface BookmarkOptions {
  resolveBookmark?: (
    url: string
  ) => Promise<{ url: string; title: string; description: string } | null>;
}

function BookmarkNodeView({ node, updateAttributes, deleteNode, extension }: NodeViewProps) {
  const url = String(node.attrs.url ?? "");
  const title = String(node.attrs.title ?? "");
  const description = String(node.attrs.description ?? "");
  const [inputUrl, setInputUrl] = React.useState(url);
  const [loading, setLoading] = React.useState(false);

  const resolveBookmark = (extension.options as BookmarkOptions).resolveBookmark;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = inputUrl.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const meta = resolveBookmark ? await resolveBookmark(trimmed) : null;
      if (meta) {
        updateAttributes(meta);
      } else {
        updateAttributes({ url: trimmed, title: trimmed, description: "" });
      }
    } finally {
      setLoading(false);
    }
  }

  if (!url) {
    return (
      <NodeViewWrapper
        contentEditable={false}
        data-testid="block-bookmark-empty"
        className="my-2 rounded-lg border border-border bg-muted/20 p-3"
      >
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            type="url"
            required
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            placeholder="Paste a link URL (https://...) to create a bookmark"
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-md bg-foreground px-3 py-1 text-xs font-medium text-background cursor-pointer"
          >
            {loading ? "Loading..." : "Create bookmark"}
          </button>
          <button
            type="button"
            onClick={deleteNode}
            aria-label="Remove bookmark"
            className="flex h-7 w-7 items-center justify-center rounded hover:bg-accent cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
        </form>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper contentEditable={false} data-testid="block-bookmark" className="my-2">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background p-3 transition-colors hover:bg-accent/40"
      >
        <div className="min-w-0 space-y-0.5">
          <div className="truncate text-sm font-medium">{title || url}</div>
          {description && (
            <div className="line-clamp-2 text-xs text-muted-foreground">{description}</div>
          )}
          <div className="truncate text-[11px] text-muted-foreground">{url}</div>
        </div>
        <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
      </a>
    </NodeViewWrapper>
  );
}

export const BookmarkNode = Node.create<BookmarkOptions>({
  name: "bookmark",
  group: "block",
  atom: true,
  draggable: true,

  addOptions() {
    return {
      resolveBookmark: undefined,
    };
  },

  addAttributes() {
    return {
      url: { default: "" },
      title: { default: "" },
      description: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="bookmark"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "bookmark" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(BookmarkNodeView);
  },
});

/* -------------------------------------------------------------------------- */
/* Column Layout (2 & 3 columns)                                              */
/* -------------------------------------------------------------------------- */

export const ColumnNode = Node.create({
  name: "column",
  content: "block+",
  isolating: true,

  parseHTML() {
    return [{ tag: 'div[data-type="column"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "column",
        class: "min-w-0 flex-1 rounded-md border border-border/50 p-2",
      }),
      0,
    ];
  },
});

export const ColumnsNode = Node.create({
  name: "columns",
  group: "block",
  content: "column{2,3}",
  defining: true,

  addAttributes() {
    return {
      count: { default: 2 },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="columns"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const count = Number(node.attrs.count) === 3 ? 3 : 2;
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "columns",
        class:
          count === 3
            ? "my-2 grid grid-cols-1 gap-3 md:grid-cols-3"
            : "my-2 grid grid-cols-1 gap-3 md:grid-cols-2",
      }),
      0,
    ];
  },
});
