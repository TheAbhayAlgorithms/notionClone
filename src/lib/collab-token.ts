import crypto from "node:crypto";

const CURSOR_COLORS = [
  "#2563eb",
  "#dc2626",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#db2777",
  "#0891b2",
  "#4f46e5",
] as const;

export function pickUserColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return CURSOR_COLORS[hash % CURSOR_COLORS.length]!;
}

function getCollabSecret(overrideSecret?: string): string {
  return (
    overrideSecret ??
    process.env.AUTH_SECRET ??
    process.env.NEXTAUTH_SECRET ??
    "dev-collab-hmac-secret-change-me"
  );
}

export interface CollabTokenPayload {
  userId: string;
  pageId: string;
  exp: number;
}

export function signCollabToken(payload: CollabTokenPayload, secret?: string): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getCollabSecret(secret)).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyCollabToken(
  token: string,
  expectedPageId: string,
  secret?: string,
  nowMs: number = Date.now()
): CollabTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getCollabSecret(secret))
    .update(body)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as CollabTokenPayload;
    if (
      typeof decoded.userId !== "string" ||
      typeof decoded.pageId !== "string" ||
      typeof decoded.exp !== "number"
    ) {
      return null;
    }
    if (decoded.pageId !== expectedPageId) return null;
    if (decoded.exp <= nowMs) return null;
    return decoded;
  } catch {
    return null;
  }
}
