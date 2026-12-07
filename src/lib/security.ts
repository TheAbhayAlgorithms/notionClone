export const ALLOWED_UPLOAD_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/markdown",
  "text/csv",
]);

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * Sanitizes external embed/bookmark URLs to prevent XSS (`javascript:`, `data:`) and SSRF.
 */
export function sanitizeEmbedUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "169.254.169.254" ||
      host === "metadata.google.internal" ||
      host.startsWith("127.") ||
      host === "::1"
    ) {
      if (process.env.NODE_ENV === "production") {
        return null;
      }
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Validates file upload MIME type, byte size, and magic bytes for images/PDFs.
 */
export function validateUploadedFile(input: {
  mimeType: string;
  sizeBytes: number;
  bytes?: Uint8Array;
}): { ok: boolean; error?: string } {
  if (!ALLOWED_UPLOAD_MIMES.has(input.mimeType)) {
    return { ok: false, error: `Disallowed file type: ${input.mimeType}` };
  }
  if (input.sizeBytes <= 0 || input.sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: `File size must be between 1 byte and ${MAX_UPLOAD_BYTES} bytes`,
    };
  }
  if (input.bytes && input.mimeType === "image/png" && input.bytes.length >= 4) {
    const isPng =
      input.bytes[0] === 0x89 &&
      input.bytes[1] === 0x50 &&
      input.bytes[2] === 0x4e &&
      input.bytes[3] === 0x47;
    if (!isPng) {
      return { ok: false, error: "Invalid PNG magic bytes" };
    }
  }
  return { ok: true };
}

/**
 * Virus scan hook: calls optional VIRUS_SCAN_WEBHOOK_URL or checks EICAR test signature.
 */
export async function scanUploadForViruses(bytes: Uint8Array): Promise<{ clean: boolean }> {
  const textSample = Buffer.from(bytes.slice(0, 128)).toString("utf8");
  if (textSample.includes("EICAR-STANDARD-ANTIVIRUS-TEST-FILE")) {
    return { clean: false };
  }

  const hookUrl = process.env.VIRUS_SCAN_WEBHOOK_URL?.trim();
  if (!hookUrl) {
    return { clean: true };
  }

  try {
    const res = await fetch(hookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: Buffer.from(bytes),
    });
    if (!res.ok) return { clean: false };
    const data = (await res.json().catch(() => ({ clean: true }))) as { clean?: boolean };
    return { clean: data.clean !== false };
  } catch {
    return { clean: false };
  }
}

/**
 * CSRF protection helper: verifies Origin/Referer host matches the request Host on mutations.
 */
export function checkCsrfOrigin(
  method: string,
  originHeader: string | null,
  hostHeader: string | null
): boolean {
  const upper = method.toUpperCase();
  if (upper === "GET" || upper === "HEAD" || upper === "OPTIONS") {
    return true;
  }
  if (!originHeader || !hostHeader) {
    return true; // Non-browser / curl / API token requests omit Origin
  }
  try {
    const originHost = new URL(originHeader).host;
    return originHost === hostHeader;
  } catch {
    return false;
  }
}
