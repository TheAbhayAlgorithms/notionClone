export const AI_EDITOR_ACTIONS = [
  "improve",
  "fix_grammar",
  "shorten",
  "expand",
  "change_tone",
  "translate",
  "ask_ai",
  "summarize",
  "action_items",
  "outline",
  "continue_writing",
] as const;

export type AiEditorAction = (typeof AI_EDITOR_ACTIONS)[number];

const EMBEDDING_DIMS = 64;

/**
 * Splits page text into overlapping chunks for embedding & retrieval.
 */
export function chunkPageText(text: string, maxChunkChars = 600): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChunkChars) return [cleaned];

  const chunks: string[] = [];
  let start = 0;
  while (start < cleaned.length) {
    const end = Math.min(cleaned.length, start + maxChunkChars);
    chunks.push(cleaned.slice(start, end));
    if (end >= cleaned.length) break;
    start = Math.max(start + 1, end - 80);
  }
  return chunks;
}

/**
 * Deterministic normalized bag-of-trigrams/words embedding vector (64-dim).
 * Used as a local/test embedding representation compatible with cosine similarity.
 */
export function computeDeterministicEmbedding(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_DIMS).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  for (const tok of tokens) {
    let h = 2166136261;
    for (let i = 0; i < tok.length; i++) {
      h ^= tok.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % EMBEDDING_DIMS;
    vec[idx] = (vec[idx] ?? 0) + 1;
  }

  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
  if (norm === 0) return vec;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function interpolatePromptTemplate(
  template: string,
  rowTitle: string,
  propertyValuesByName: Record<string, string>
): string {
  return template.replace(/\{\{([^}]+)\}\}/g, (_m, rawKey: string) => {
    const key = rawKey.trim();
    if (key.toLowerCase() === "title" || key.toLowerCase() === "name") {
      return rowTitle || "Untitled";
    }
    return propertyValuesByName[key] ?? "";
  });
}

export function estimateAutofillCost(
  rowCount: number,
  avgPromptChars = 120
): {
  estimatedTokens: number;
  estimatedUsd: string;
} {
  const perRowTokens = Math.ceil(avgPromptChars / 4) + 60;
  const estimatedTokens = Math.max(0, rowCount) * perRowTokens;
  const usd = (estimatedTokens / 1_000_000) * 3.0;
  return {
    estimatedTokens,
    estimatedUsd: `$${usd.toFixed(4)}`,
  };
}

// Per-user and per-workspace sliding window rate limiter
const userBuckets = new Map<string, { count: number; windowStart: number }>();
const workspaceBuckets = new Map<string, { count: number; windowStart: number }>();

export function checkAiRateLimit(
  userId: string,
  workspaceId: string,
  options?: {
    nowMs?: number;
    userLimit?: number;
    workspaceLimit?: number;
    windowMs?: number;
  }
): { allowed: boolean; reason?: string } {
  const now = options?.nowMs ?? Date.now();
  const windowMs = options?.windowMs ?? 60_000;
  const userLimit = options?.userLimit ?? 20;
  const workspaceLimit = options?.workspaceLimit ?? 100;

  const u = userBuckets.get(userId);
  if (!u || now - u.windowStart >= windowMs) {
    userBuckets.set(userId, { count: 1, windowStart: now });
  } else {
    u.count += 1;
    if (u.count > userLimit) {
      return { allowed: false, reason: "Per-user AI rate limit exceeded" };
    }
  }

  const w = workspaceBuckets.get(workspaceId);
  if (!w || now - w.windowStart >= windowMs) {
    workspaceBuckets.set(workspaceId, { count: 1, windowStart: now });
  } else {
    w.count += 1;
    if (w.count > workspaceLimit) {
      return { allowed: false, reason: "Per-workspace AI rate limit exceeded" };
    }
  }

  return { allowed: true };
}

export function resetAiRateLimitsForTest(): void {
  userBuckets.clear();
  workspaceBuckets.clear();
}
