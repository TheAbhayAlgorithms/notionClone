import { describe, expect, it, vi } from "vitest";
import {
  checkAiRateLimit,
  chunkPageText,
  computeDeterministicEmbedding,
  estimateAutofillCost,
  interpolatePromptTemplate,
  resetAiRateLimitsForTest,
} from "@/lib/ai";

vi.mock("@/server/permissions", () => ({
  can: vi.fn(async (_userId: string, _action: string, pageId: string) => ({
    allowed: pageId === "page-public",
    effectiveLevel: pageId === "page-public" ? "view" : null,
  })),
  requireMember: vi.fn(),
  requirePageCan: vi.fn(),
}));

describe("M19 AI Features", () => {
  it("filters retrieved workspace chunks strictly by user view permissions", async () => {
    const publicVec = computeDeterministicEmbedding("quarterly roadmap launch milestones");
    const secretVec = computeDeterministicEmbedding("quarterly roadmap confidential salary");

    vi.doMock("@/lib/db", () => ({
      db: {
        pageEmbeddingChunk: {
          findMany: vi.fn().mockResolvedValue([
            {
              pageId: "page-public",
              content: "Public roadmap launch milestones",
              embedding: publicVec,
            },
            { pageId: "page-secret", content: "Confidential salary roadmap", embedding: secretVec },
          ]),
        },
        page: {
          findMany: vi.fn().mockResolvedValue([
            { id: "page-public", title: "Public Roadmap" },
            { id: "page-secret", title: "Secret Compensation" },
          ]),
        },
      },
    }));

    const { retrieveAllowedChunks } = await import("@/server/services/ai");
    const hits = await retrieveAllowedChunks("ws-1", "user-guest", "quarterly roadmap", 5);

    expect(hits).toHaveLength(1);
    expect(hits[0]!.pageId).toBe("page-public");
    expect(hits[0]!.content).toContain("Public roadmap");

    vi.doUnmock("@/lib/db");
  });

  it("streams output from a mocked LLM provider and logs usage", async () => {
    vi.resetModules();
    const createUsage = vi.fn().mockResolvedValue({ id: "log-1" });
    vi.doMock("@/lib/db", () => ({
      db: {
        workspace: { findUnique: vi.fn().mockResolvedValue({ aiEnabled: true }) },
        aiUsageLog: { create: createUsage },
      },
    }));

    resetAiRateLimitsForTest();
    const { streamAiText } = await import("@/server/ai/llm");

    const mockProvider = {
      name: "mock-test",
      generate: vi.fn().mockResolvedValue({ text: "Hello world", tokensUsed: 5 }),
      async *stream() {
        yield "Hello ";
        yield "world!";
      },
    };

    const chunks: string[] = [];
    for await (const chunk of streamAiText(
      "ws-1",
      "user-1",
      "summarize",
      { prompt: "Summarize this" },
      mockProvider
    )) {
      chunks.push(chunk);
    }

    expect(chunks.join("")).toBe("Hello world!");
    expect(createUsage).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          workspaceId: "ws-1",
          userId: "user-1",
          provider: "mock-test",
          action: "summarize",
        }),
      })
    );

    vi.doUnmock("@/lib/db");
  });

  it("enforces per-user and per-workspace AI rate limits", () => {
    resetAiRateLimitsForTest();
    expect(
      checkAiRateLimit("u1", "w1", { nowMs: 1000, userLimit: 2, workspaceLimit: 10 }).allowed
    ).toBe(true);
    expect(
      checkAiRateLimit("u1", "w1", { nowMs: 1001, userLimit: 2, workspaceLimit: 10 }).allowed
    ).toBe(true);

    const userExceeded = checkAiRateLimit("u1", "w1", {
      nowMs: 1002,
      userLimit: 2,
      workspaceLimit: 10,
    });
    expect(userExceeded.allowed).toBe(false);
    expect(userExceeded.reason).toContain("Per-user");

    // Different user in same workspace hits workspaceLimit
    resetAiRateLimitsForTest();
    expect(
      checkAiRateLimit("u1", "w2", { nowMs: 1000, userLimit: 10, workspaceLimit: 1 }).allowed
    ).toBe(true);
    const wsExceeded = checkAiRateLimit("u2", "w2", {
      nowMs: 1001,
      userLimit: 10,
      workspaceLimit: 1,
    });
    expect(wsExceeded.allowed).toBe(false);
    expect(wsExceeded.reason).toContain("Per-workspace");
  });

  it("interpolates autofill templates, estimates cost, and chunks text", () => {
    const prompt = interpolatePromptTemplate("Summarize {{Title}} for {{Owner}}", "Launch", {
      Owner: "Alice",
    });
    expect(prompt).toBe("Summarize Launch for Alice");

    const est = estimateAutofillCost(10, 120);
    expect(est.estimatedTokens).toBe(900);
    expect(est.estimatedUsd).toBe("$0.0027");

    const chunks = chunkPageText("a ".repeat(400), 200);
    expect(chunks.length).toBeGreaterThan(2);
  });
});
