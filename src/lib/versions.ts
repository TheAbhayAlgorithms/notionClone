import type { TipTapDocument, TipTapNode } from "@/lib/editor-schema";

export const DEFAULT_RETENTION_DAYS = 30;
export const ACTIVE_EDIT_SNAPSHOT_INTERVAL_MS = 10 * 60 * 1000;

export type VersionReason = "auto" | "manual" | "before_restore" | "before_import";

export interface VersionBlockSummary {
  type: string;
  text: string;
  signature: string;
}

export interface BlockDiffItem {
  kind: "unchanged" | "added" | "removed";
  type: string;
  text: string;
}

function collectNodeText(node: TipTapNode): string {
  const parts: string[] = [];
  if (typeof node.text === "string" && node.text.length > 0) {
    parts.push(node.text);
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      const t = collectNodeText(child);
      if (t) parts.push(t);
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Extracts top-level blocks from a TipTapDocument for preview and diffing.
 */
export function extractBlockSummaries(doc: TipTapDocument): VersionBlockSummary[] {
  const nodes = Array.isArray(doc.content) ? doc.content : [];
  return nodes.map((node) => {
    const text = collectNodeText(node);
    const attrsPart = node.attrs ? JSON.stringify(node.attrs) : "";
    return {
      type: node.type || "paragraph",
      text,
      signature: `${node.type}:${text}:${attrsPart}`,
    };
  });
}

/**
 * Computes a block-level LCS diff between an older version (`oldDoc`) and a newer document (`newDoc`).
 */
export function computeBlockDiff(oldDoc: TipTapDocument, newDoc: TipTapDocument): BlockDiffItem[] {
  const oldBlocks = extractBlockSummaries(oldDoc);
  const newBlocks = extractBlockSummaries(newDoc);

  const m = oldBlocks.length;
  const n = newBlocks.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    const oldB = oldBlocks[i]!;
    const row = dp[i]!;
    const nextRow = dp[i + 1]!;
    for (let j = n - 1; j >= 0; j--) {
      const newB = newBlocks[j]!;
      if (oldB.signature === newB.signature) {
        row[j] = (nextRow[j + 1] ?? 0) + 1;
      } else {
        row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
      }
    }
  }

  const diff: BlockDiffItem[] = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    const oldB = oldBlocks[i]!;
    const newB = newBlocks[j]!;
    if (oldB.signature === newB.signature) {
      diff.push({
        kind: "unchanged",
        type: newB.type,
        text: newB.text,
      });
      i++;
      j++;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      diff.push({
        kind: "removed",
        type: oldB.type,
        text: oldB.text,
      });
      i++;
    } else {
      diff.push({
        kind: "added",
        type: newB.type,
        text: newB.text,
      });
      j++;
    }
  }

  while (i < m) {
    const oldB = oldBlocks[i]!;
    diff.push({
      kind: "removed",
      type: oldB.type,
      text: oldB.text,
    });
    i++;
  }

  while (j < n) {
    const newB = newBlocks[j]!;
    diff.push({
      kind: "added",
      type: newB.type,
      text: newB.text,
    });
    j++;
  }

  return diff;
}

/**
 * Computes the cutoff Date for retention-based expiration.
 */
export function computeRetentionCutoff(
  now: Date = new Date(),
  retentionDays: number = DEFAULT_RETENTION_DAYS
): Date {
  const days = Math.max(1, Math.floor(retentionDays));
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

/**
 * Returns true if a timestamp is strictly older than `retentionDays` relative to `now`.
 */
export function isExpiredAt(
  timestamp: Date,
  now: Date = new Date(),
  retentionDays: number = DEFAULT_RETENTION_DAYS
): boolean {
  return timestamp.getTime() < computeRetentionCutoff(now, retentionDays).getTime();
}
