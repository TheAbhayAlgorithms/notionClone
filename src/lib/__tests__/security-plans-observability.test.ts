import { describe, expect, it } from "vitest";
import { getPlanLimits, isWithinPlanLimit, PLAN_LIMITS } from "@/lib/plans";
import {
  checkCsrfOrigin,
  sanitizeEmbedUrl,
  scanUploadForViruses,
  validateUploadedFile,
} from "@/lib/security";
import {
  getMetricsSnapshot,
  recordRequestMetric,
  resetMetricsForTest,
  withTraceSpan,
} from "@/server/observability/logger";

describe("M20 Security, Plans & Observability", () => {
  it("sanitizes embed URLs and blocks dangerous schemes", () => {
    expect(sanitizeEmbedUrl("https://example.com/embed")).toBe("https://example.com/embed");
    expect(sanitizeEmbedUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeEmbedUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeEmbedUrl("not-a-url")).toBeNull();
  });

  it("validates file upload MIME, size, magic bytes, and virus hook", async () => {
    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    expect(validateUploadedFile({ mimeType: "image/png", sizeBytes: 6, bytes: validPng }).ok).toBe(
      true
    );
    expect(validateUploadedFile({ mimeType: "application/x-msdownload", sizeBytes: 10 }).ok).toBe(
      false
    );
    expect(
      validateUploadedFile({
        mimeType: "image/png",
        sizeBytes: 10,
        bytes: new Uint8Array([0x00, 0x00, 0x00, 0x00]),
      }).ok
    ).toBe(false);

    expect((await scanUploadForViruses(validPng)).clean).toBe(true);
    const eicar = new TextEncoder().encode(
      "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
    );
    expect((await scanUploadForViruses(eicar)).clean).toBe(false);
  });

  it("enforces CSRF origin checks on mutating methods", () => {
    expect(checkCsrfOrigin("GET", "https://evil.com", "app.example.com")).toBe(true);
    expect(checkCsrfOrigin("POST", "https://app.example.com", "app.example.com")).toBe(true);
    expect(checkCsrfOrigin("POST", "https://evil.com", "app.example.com")).toBe(false);
  });

  it("enforces workspace plan limits", () => {
    expect(getPlanLimits("free")).toEqual(PLAN_LIMITS.free);
    expect(getPlanLimits("team").maxPages).toBe(50_000);
    expect(isWithinPlanLimit(999, PLAN_LIMITS.free.maxPages)).toBe(true);
    expect(isWithinPlanLimit(1000, PLAN_LIMITS.free.maxPages)).toBe(false);
  });

  it("computes p95 latency and error rate in observability metrics", async () => {
    resetMetricsForTest();
    for (let i = 1; i <= 20; i++) {
      recordRequestMetric({
        route: "/api/test",
        status: i === 20 ? 500 : 200,
        durationMs: i * 10,
        timestamp: Date.now(),
      });
    }
    const snap = getMetricsSnapshot();
    expect(snap.totalRequests).toBe(20);
    expect(snap.errorCount).toBe(1);
    expect(snap.errorRate).toBe(0.05);
    expect(snap.p95LatencyMs).toBeGreaterThanOrEqual(190);

    const val = await withTraceSpan("test.span", async (traceId) => {
      expect(traceId.length).toBeGreaterThan(10);
      return 42;
    });
    expect(val).toBe(42);
  });
});
