import crypto from "node:crypto";
import { MembershipRole } from "@prisma/client";
import { db } from "@/lib/db";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "@/server/errors";
import { requireMember } from "@/server/permissions";

export type ApiTokenScope = "read" | "write";

export interface AuthenticatedApiToken {
  id: string;
  workspaceId: string;
  createdBy: string;
  scopes: ApiTokenScope[];
  allowedPageIds: string[];
}

export interface ApiTokenDTO {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: string[];
  allowedPageIds: string[];
  lastUsedAt: string | null;
  createdAt: string;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtSeconds: number;
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const rateBuckets = new Map<string, { count: number; windowStartMs: number }>();

export function hashApiToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

/**
 * Sliding/fixed-window per-token rate limiter (default 60 req/min).
 */
export function checkRateLimit(
  tokenId: string,
  nowMs: number = Date.now(),
  maxRequests: number = RATE_LIMIT_MAX_REQUESTS,
  windowMs: number = RATE_LIMIT_WINDOW_MS
): RateLimitResult {
  const existing = rateBuckets.get(tokenId);
  if (!existing || nowMs - existing.windowStartMs >= windowMs) {
    rateBuckets.set(tokenId, { count: 1, windowStartMs: nowMs });
    return {
      allowed: true,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - 1),
      resetAtSeconds: Math.ceil((nowMs + windowMs) / 1000),
    };
  }

  existing.count += 1;
  const remaining = Math.max(0, maxRequests - existing.count);
  return {
    allowed: existing.count <= maxRequests,
    limit: maxRequests,
    remaining,
    resetAtSeconds: Math.ceil((existing.windowStartMs + windowMs) / 1000),
  };
}

export function resetRateLimitsForTest(): void {
  rateBuckets.clear();
}

/**
 * Enforces scope (`read` vs `write`) and optional `allowedPageIds` restrictions on a token.
 */
export function assertTokenScope(
  token: Pick<AuthenticatedApiToken, "scopes" | "allowedPageIds">,
  requiredScope: ApiTokenScope,
  pageId?: string
): void {
  const hasScope =
    token.scopes.includes(requiredScope) ||
    (requiredScope === "read" && token.scopes.includes("write"));
  if (!hasScope) {
    throw new ForbiddenError(`Token lacks required scope: ${requiredScope}`);
  }
  if (pageId && token.allowedPageIds.length > 0 && !token.allowedPageIds.includes(pageId)) {
    throw new ForbiddenError("Token does not have access to this page");
  }
}

/**
 * Authenticates a `Bearer ntn_...` token from an HTTP Authorization header.
 */
export async function authenticateApiToken(
  authHeader: string | null,
  requiredScope: ApiTokenScope,
  pageId?: string
): Promise<{ token: AuthenticatedApiToken; rateLimit: RateLimitResult }> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new UnauthorizedError("Missing Bearer token");
  }
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) {
    throw new UnauthorizedError("Empty Bearer token");
  }

  const hash = hashApiToken(rawToken);
  const record = await db.apiToken.findUnique({
    where: { tokenHash: hash },
    select: {
      id: true,
      workspaceId: true,
      createdBy: true,
      scopes: true,
      allowedPageIds: true,
    },
  });
  if (!record) {
    throw new UnauthorizedError("Invalid API token");
  }

  const token: AuthenticatedApiToken = {
    id: record.id,
    workspaceId: record.workspaceId,
    createdBy: record.createdBy,
    scopes: record.scopes as ApiTokenScope[],
    allowedPageIds: record.allowedPageIds,
  };

  const rateLimit = checkRateLimit(token.id);
  if (!rateLimit.allowed) {
    throw new ForbiddenError("Rate limit exceeded");
  }

  assertTokenScope(token, requiredScope, pageId);

  void db.apiToken
    .update({
      where: { id: token.id },
      data: { lastUsedAt: new Date() },
    })
    .catch(() => {});

  return { token, rateLimit };
}

export async function listApiTokens(workspaceId: string): Promise<ApiTokenDTO[]> {
  await requireMember(workspaceId, MembershipRole.admin);
  const tokens = await db.apiToken.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      tokenPrefix: true,
      scopes: true,
      allowedPageIds: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });
  return tokens.map((t) => ({
    id: t.id,
    name: t.name,
    tokenPrefix: t.tokenPrefix,
    scopes: t.scopes,
    allowedPageIds: t.allowedPageIds,
    lastUsedAt: t.lastUsedAt ? t.lastUsedAt.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
  }));
}

export async function createApiToken(
  workspaceId: string,
  input: {
    name: string;
    scopes: ApiTokenScope[];
    allowedPageIds?: string[];
  }
): Promise<{ token: ApiTokenDTO; plaintextToken: string }> {
  const actor = await requireMember(workspaceId, MembershipRole.admin);
  const rawSecret = crypto.randomBytes(24).toString("hex");
  const plaintextToken = `ntn_${rawSecret}`;
  const tokenPrefix = plaintextToken.slice(0, 12);
  const tokenHash = hashApiToken(plaintextToken);

  const created = await db.apiToken.create({
    data: {
      workspaceId,
      createdBy: actor.userId,
      name: input.name.trim(),
      tokenPrefix,
      tokenHash,
      scopes: input.scopes,
      allowedPageIds: input.allowedPageIds ?? [],
    },
    select: {
      id: true,
      name: true,
      tokenPrefix: true,
      scopes: true,
      allowedPageIds: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  return {
    token: {
      id: created.id,
      name: created.name,
      tokenPrefix: created.tokenPrefix,
      scopes: created.scopes,
      allowedPageIds: created.allowedPageIds,
      lastUsedAt: null,
      createdAt: created.createdAt.toISOString(),
    },
    plaintextToken,
  };
}

export async function revokeApiToken(workspaceId: string, tokenId: string): Promise<void> {
  await requireMember(workspaceId, MembershipRole.admin);
  const existing = await db.apiToken.findFirst({
    where: { id: tokenId, workspaceId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("API token not found");
  }
  await db.apiToken.delete({ where: { id: tokenId } });
}
