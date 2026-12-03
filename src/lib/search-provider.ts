export type SearchFilterKind = "all" | "page" | "database" | "row";

export interface SearchFilters {
  createdBy?: string;
  dateFrom?: string;
  dateTo?: string;
  inPageId?: string;
  kind?: SearchFilterKind;
}

export interface SearchQuery {
  workspaceId: string;
  userId: string;
  query: string;
  filters?: SearchFilters;
  limit?: number;
}

export interface SearchBreadcrumbItem {
  id: string;
  title: string;
  icon: string | null;
}

export interface SearchHit {
  id: string;
  title: string;
  icon: string | null;
  kind: "page" | "database";
  databaseId: string | null;
  breadcrumb: SearchBreadcrumbItem[];
  snippet: string;
  updatedAt: string;
  createdBy: string | null;
  score: number;
}

/**
 * Provider-agnostic workspace search interface so PostgreSQL FTS can be
 * swapped for Meilisearch or another engine without touching the UI.
 */
export interface SearchProvider {
  readonly name: string;
  search(input: SearchQuery): Promise<SearchHit[]>;
  indexPage(pageId: string): Promise<void>;
}

function collectTextFromNode(node: unknown, out: string[]): void {
  if (!node) return;
  if (typeof node === "string") {
    const trimmed = node.trim();
    if (trimmed) out.push(trimmed);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectTextFromNode(item, out);
    return;
  }
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if (typeof obj.text === "string" && obj.text.trim()) {
      out.push(obj.text.trim());
    }
    if (obj.attrs && typeof obj.attrs === "object") {
      const attrs = obj.attrs as Record<string, unknown>;
      if (typeof attrs.label === "string" && attrs.label.trim()) {
        out.push(attrs.label.trim());
      }
      if (typeof attrs.caption === "string" && attrs.caption.trim()) {
        out.push(attrs.caption.trim());
      }
    }
    if (Array.isArray(obj.content)) {
      collectTextFromNode(obj.content, out);
    } else if (obj.node) {
      collectTextFromNode(obj.node, out);
    }
  }
}

/**
 * Extracts plain searchable text from stored block JSON records.
 */
export function extractPlainTextFromBlocks(blocks: ReadonlyArray<{ content: unknown }>): string {
  const parts: string[] = [];
  for (const block of blocks) {
    collectTextFromNode(block.content, parts);
  }
  return parts.join(" ");
}

/**
 * Extracts plain searchable text from `pages.properties` JSONB values.
 */
export function extractPlainTextFromProperties(properties: unknown): string {
  if (!properties || typeof properties !== "object") return "";
  const parts: string[] = [];
  for (const val of Object.values(properties as Record<string, unknown>)) {
    if (!val || typeof val !== "object") continue;
    const entry = val as { type?: unknown; value?: unknown };
    const v = entry.value;
    if (typeof v === "string" && v.trim()) {
      parts.push(v.trim());
    } else if (typeof v === "number") {
      parts.push(String(v));
    } else if (v && typeof v === "object" && "start" in v) {
      const start = (v as { start?: unknown }).start;
      if (typeof start === "string" && start.trim()) parts.push(start.trim());
    }
  }
  return parts.join(" ");
}

/**
 * Pure ranking comparator implementing M11's ranking order:
 * 1. Title match tier (exact/prefix/substring > none)
 * 2. Recency (updatedAt desc)
 * 3. Full-text `ts_rank` / similarity score
 */
export function compareSearchHits(
  a: { titleMatchTier: number; updatedAtMs: number; rank: number },
  b: { titleMatchTier: number; updatedAtMs: number; rank: number }
): number {
  if (a.titleMatchTier !== b.titleMatchTier) {
    return b.titleMatchTier - a.titleMatchTier;
  }
  if (a.updatedAtMs !== b.updatedAtMs) {
    return b.updatedAtMs - a.updatedAtMs;
  }
  return b.rank - a.rank;
}
