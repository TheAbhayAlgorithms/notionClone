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
    for (let j = n - 1; j >= 0; j--) {
      if (oldBlocks[i].signature === newBlocks[j].signature) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const diff: BlockDiffItem[] = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    if (oldBlocks[i].signature === newBlocks[j].signature) {
      diff.push({
        kind: "unchanged",
        type: newBlocks[j].type,
        text: newBlocks[j].text,
      });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      diff.push({
        kind: "removed",
        type: oldBlocks[i].type,
        text: oldBlocks[i].text,
      });
      i++;
    } else {
      diff.push({
        kind: "added",
        type: newBlocks[j].type,
        text: newBlocks[j].text,
      });
      j++;
    }
  }

  while (i < m) {
    diff.push({
      kind: "removed",
      type: oldBlocks[i].type,
      text: oldBlocks[i].text,
    });
    i++;
  }

  while (j < n) {
    diff.push({
      kind: "added",
      type: newBlocks[j].type,
      text: newBlocks[j].text,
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
