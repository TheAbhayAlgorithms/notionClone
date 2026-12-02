"use client";

import * as React from "react";
import Link from "next/link";
import { Node, mergeAttributes } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";

function MentionNodeView({ node, extension }: NodeViewProps) {
  const kind = String(node.attrs.kind ?? "person") as "person" | "page" | "date";
  const id = String(node.attrs.id ?? "");
  const label = String(node.attrs.label ?? "");
  const workspaceId = (extension.options as { workspaceId?: string }).workspaceId ?? "";

  if (kind === "page" && workspaceId && id) {
    return (
      <NodeViewWrapper as="span" className="inline">
        <Link
          href={`/w/${workspaceId}/${id}`}
          data-testid={`mention-page-${id}`}
          className="inline-flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-xs font-medium text-foreground hover:underline"
        >
          <span>@{label || "Untitled"}</span>
        </Link>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      as="span"
      data-testid={`mention-${kind}-${id || label}`}
      className="inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-foreground"
    >
      @{label}
    </NodeViewWrapper>
  );
}

export const MentionNode = Node.create<{ workspaceId: string }>({
  name: "mention",
  group: "inline",
  inline: true,
  atom: true,
  selectable: false,

  addOptions() {
    return {
      workspaceId: "",
    };
  },

  addAttributes() {
    return {
      kind: { default: "person" },
      id: { default: "" },
      label: { default: "" },
      dateIso: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="mention"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-type": "mention" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MentionNodeView);
  },
});

function PageLinkNodeView({ node, extension }: NodeViewProps) {
  const pageId = String(node.attrs.pageId ?? "");
  const title = String(node.attrs.title ?? "Untitled");
  const icon = node.attrs.icon ? String(node.attrs.icon) : "📄";
  const workspaceId = (extension.options as { workspaceId?: string }).workspaceId ?? "";

  return (
    <NodeViewWrapper as="span" className="inline">
      <Link
        href={workspaceId && pageId ? `/w/${workspaceId}/${pageId}` : "#"}
        data-testid={`page-link-${pageId}`}
        className="inline-flex items-center gap-1 rounded border border-border bg-accent/60 px-1.5 py-0.5 text-xs font-medium text-foreground hover:bg-accent"
      >
        <span>{icon}</span>
        <span className="underline decoration-border underline-offset-2">
          {title || "Untitled"}
        </span>
      </Link>
    </NodeViewWrapper>
  );
}

export const PageLinkNode = Node.create<{ workspaceId: string }>({
  name: "pageLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: false,

  addOptions() {
    return {
      workspaceId: "",
    };
  },

  addAttributes() {
    return {
      pageId: { default: "" },
      title: { default: "Untitled" },
      icon: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="page-link"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-type": "page-link" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(PageLinkNodeView);
  },
});
