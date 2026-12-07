import crypto from "node:crypto";

export const WEBHOOK_EVENTS = [
  "page.created",
  "page.updated",
  "row.created",
  "row.updated",
  "comment.created",
] as const;

export type WebhookEventType = (typeof WEBHOOK_EVENTS)[number];

/**
 * Signs a webhook payload with HMAC-SHA256 using timestamp + "." + body.
 */
export function signWebhookPayload(
  secret: string,
  payloadString: string,
  timestampSeconds: number = Math.floor(Date.now() / 1000)
): string {
  const signedContent = `${timestampSeconds}.${payloadString}`;
  const signature = crypto.createHmac("sha256", secret).update(signedContent, "utf8").digest("hex");
  return `t=${timestampSeconds},v1=${signature}`;
}

/**
 * Verifies an incoming `X-Webhook-Signature` header against a secret and payload.
 */
export function verifyWebhookSignature(
  secret: string,
  payloadString: string,
  headerValue: string,
  toleranceSeconds: number = 300,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  const parts = headerValue.split(",").reduce<Record<string, string>>((acc, part) => {
    const [k, v] = part.split("=");
    if (k && v) acc[k.trim()] = v.trim();
    return acc;
  }, {});

  const ts = Number(parts.t);
  const sig = parts.v1;
  if (!Number.isFinite(ts) || !sig) return false;
  if (Math.abs(nowSeconds - ts) > toleranceSeconds) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${ts}.${payloadString}`, "utf8")
    .digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Computes exponential backoff delay in milliseconds (1s, 2s, 4s, 8s...).
 */
export function computeBackoffMs(attempt: number, baseMs: number = 1000): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  return baseMs * Math.pow(2, safeAttempt - 1);
}
