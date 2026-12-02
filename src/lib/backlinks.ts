import type { TipTapNode } from "@/lib/editor-schema";

/**
 * Extracts unique target page IDs referenced by `pageLink` or page `mention`
 * nodes inside a TipTap JSON tree.
 */
export function extractLinkedPageIds(node: TipTapNode | { content?: TipTapNode[] }): string[] {
  const ids = new Set<string>();

  function walk(
    curr: TipTapNode | { type?: string; attrs?: Record<string, unknown>; content?: TipTapNode[] }
  ) {
    if (curr.type === "pageLink" && typeof curr.attrs?.pageId === "string") {
      ids.add(curr.attrs.pageId);
    } else if (
      curr.type === "mention" &&
      curr.attrs?.kind === "page" &&
      typeof curr.attrs?.id === "string"
    ) {
      ids.add(curr.attrs.id);
    }

    if (Array.isArray(curr.content)) {
      for (const child of curr.content) {
        walk(child);
      }
    }
  }

  walk(node);
  return Array.from(ids);
}
