import { describe, expect, it, vi } from "vitest";
import { OPENAPI_SPEC } from "@/lib/openapi";
import { computeBackoffMs, signWebhookPayload, verifyWebhookSignature } from "@/lib/webhooks";

vi.mock("@/server/permissions", () => ({
  requireMember: vi.fn(),
  requirePageCan: vi.fn(),
}));

import {
  assertTokenScope,
  checkRateLimit,
  resetRateLimitsForTest,
} from "@/server/services/public-api";

describe("M17 Public API, Webhooks & Integrations", () => {
  it("OpenAPI spec defines all required v1 endpoints and bearerAuth security", () => {
    expect(OPENAPI_SPEC.openapi).toBe("3.1.0");
    expect(OPENAPI_SPEC.components.securitySchemes.bearerAuth.type).toBe("http");
    expect(OPENAPI_SPEC.components.securitySchemes.bearerAuth.scheme).toBe("bearer");

    const paths = Object.keys(OPENAPI_SPEC.paths);
    expect(paths).toEqual(
      expect.arrayContaining([
        "/pages",
        "/pages/{pageId}",
        "/pages/{pageId}/blocks",
        "/databases/{databaseId}",
        "/databases/{databaseId}/rows",
        "/databases/{databaseId}/query",
        "/users",
        "/search",
      ])
    );
  });

  it("signs and verifies HMAC webhook payloads and rejects tampered or expired ones", () => {
    const secret = "whsec_test_secret";
    const payload = JSON.stringify({ event: "page.created", data: { pageId: "p1" } });
    const now = 1_700_000_000;

    const sig = signWebhookPayload(secret, payload, now);
    expect(verifyWebhookSignature(secret, payload, sig, 300, now + 10)).toBe(true);
    expect(verifyWebhookSignature(secret, payload + "x", sig, 300, now + 10)).toBe(false);
    expect(verifyWebhookSignature(secret, payload, sig, 300, now + 600)).toBe(false);
  });

  it("computes exponential backoff and retries failed webhook deliveries", async () => {
    expect(computeBackoffMs(1, 1000)).toBe(1000);
    expect(computeBackoffMs(2, 1000)).toBe(2000);
    expect(computeBackoffMs(3, 1000)).toBe(4000);

    const createDelivery = vi.fn().mockResolvedValue({ id: "del-1" });
    vi.doMock("@/lib/db", () => ({
      db: {
        webhookDelivery: { create: createDelivery },
      },
    }));

    const { deliverWebhookWithRetry } = await import("@/server/services/webhooks");

    let calls = 0;
    const mockFetch: typeof fetch = (async () => {
      calls++;
      if (calls < 3) {
        return new Response("Server Error", { status: 500 });
      }
      return new Response("OK", { status: 200 });
    }) as typeof fetch;

    const result = await deliverWebhookWithRetry(
      { id: "wh-1", url: "https://example.com/hook", secret: "whsec_123" },
      "page.created",
      { pageId: "p1" },
      { maxAttempts: 3, baseBackoffMs: 1, fetchImpl: mockFetch }
    );

    expect(result).toEqual({ delivered: true, attempts: 3, httpStatus: 200 });
    expect(createDelivery).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          webhookId: "wh-1",
          event: "page.created",
          status: "delivered",
          attempt: 3,
          httpStatus: 200,
        }),
      })
    );

    vi.doUnmock("@/lib/db");
  });

  it("enforces token scopes, per-page access, and rate limits", () => {
    const readOnlyToken = { scopes: ["read" as const], allowedPageIds: [] };
    expect(() => assertTokenScope(readOnlyToken, "read")).not.toThrow();
    expect(() => assertTokenScope(readOnlyToken, "write")).toThrow(/scope/i);

    const scopedPageToken = {
      scopes: ["read" as const, "write" as const],
      allowedPageIds: ["page-allowed"],
    };
    expect(() => assertTokenScope(scopedPageToken, "write", "page-allowed")).not.toThrow();
    expect(() => assertTokenScope(scopedPageToken, "read", "page-other")).toThrow(/access/i);

    resetRateLimitsForTest();
    const r1 = checkRateLimit("tok-1", 1000, 2, 60_000);
    const r2 = checkRateLimit("tok-1", 1001, 2, 60_000);
    const r3 = checkRateLimit("tok-1", 1002, 2, 60_000);
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
  });
});
