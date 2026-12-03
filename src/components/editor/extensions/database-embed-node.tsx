"use client";

import * as React from "react";
import { Node, mergeAttributes } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { DatabaseCoreView } from "@/components/database/database-core-view";

export interface DatabaseEmbedOptions {
  workspaceId: string;
  pageId: string;
}

function DatabaseEmbedNodeView({ node, updateAttributes, extension }: NodeViewProps) {
  const databaseId = String(node.attrs.databaseId ?? "");
  const { workspaceId, pageId } = extension.options as DatabaseEmbedOptions;
  const creatingRef = React.useRef(false);

  React.useEffect(() => {
    if (databaseId || creatingRef.current || !workspaceId) return;
    creatingRef.current = true;

    void fetch(`/api/workspaces/${workspaceId}/databases`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        parentId: pageId || null,
        title: "Inline Database",
        inline: true,
      }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { database: { id: string } };
        updateAttributes({ databaseId: data.database.id });
      })
      .catch(() => {
        creatingRef.current = false;
      });
  }, [databaseId, workspaceId, pageId, updateAttributes]);

  return (
    <NodeViewWrapper contentEditable={false} data-testid="block-database-embed">
      {!databaseId ? (
        <div className="my-2 rounded-lg border border-border p-4 text-xs text-muted-foreground">
          Creating inline database...
        </div>
      ) : (
        <DatabaseCoreView workspaceId={workspaceId} databaseId={databaseId} inline />
      )}
    </NodeViewWrapper>
  );
}

export const DatabaseEmbedNode = Node.create<DatabaseEmbedOptions>({
  name: "databaseEmbed",
  group: "block",
  atom: true,
  draggable: true,

  addOptions() {
    return {
      workspaceId: "",
      pageId: "",
    };
  },

  addAttributes() {
    return {
      databaseId: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="database-embed"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "database-embed" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DatabaseEmbedNodeView);
  },
});
