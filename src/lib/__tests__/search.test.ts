import { describe, expect, it, vi } from "vitest";
import {
  compareSearchHits,
  extractPlainTextFromBlocks,
  extractPlainTextFromProperties,
} from "@/lib/search-provider";

const mockExecuteRawUnsafe = vi.fn().mockResolvedValue(1);
const mockQueryRawUnsafe = vi.fn().mockResolvedValue([]);
const mockFindUnique = vi.fn().mockResolvedValue({
  id: "11111111-1111-4111-8111-111111111111",
  title: "Q4 Roadmap",
  properties: {
    p1: { type: "text", value: "Launch search" },
  },
  blocks: [
    {
      content: {
        schemaVersion: 1,
        node: {
          type: "paragraph",
          content: [{ type: "text", text: "Postgres full-text search with pg_trgm" }],
        },
      },
    },
  ],
});
const mockFindMany = vi.fn().mockResolvedValue([]);

vi.mock("@/server/permissions", () => ({
  requireMember: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    $executeRawUnsafe: (...args: unknown[]) => mockExecuteRawUnsafe(...args),
    $queryRawUnsafe: (...args: unknown[]) => mockQueryRawUnsafe(...args),
    page: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      findMany: (...args: unknown[]) => mockFindMany(...args),
    },
  },
}));

import { PostgresSearchProvider } from "@/server/services/search";

describe("search text extraction", () => {
  it("extracts plain text from nested TipTap block JSON and properties", () => {
    const text = extractPlainTextFromBlocks([
      {
        content: {
          schemaVersion: 1,
          node: {
            type: "paragraph",
            content: [
              { type: "text", text: "Hello" },
              { type: "pageMention", attrs: { pageId: "abc", label: "Design Doc" } },
            ],
          },
        },
      },
    ]);
    expect(text).toBe("Hello Design Doc");

    const propsText = extractPlainTextFromProperties({
      a: { type: "text", value: "Urgent" },
      b: { type: "number", value: 42 },
      c: { type: "date", value: { start: "2026-12-03" } },
    });
    expect(propsText).toBe("Urgent 42 2026-12-03");
  });
});

describe("ranking order", () => {
  it("ranks title matches first, then recency, then ts_rank", () => {
    const hits = [
      { id: "body-old", titleMatchTier: 0, updatedAtMs: 1000, rank: 0.9 },
      { id: "title-old", titleMatchTier: 2, updatedAtMs: 1000, rank: 0.2 },
      { id: "title-new", titleMatchTier: 2, updatedAtMs: 2000, rank: 0.1 },
      { id: "body-new-low", titleMatchTier: 0, updatedAtMs: 2000, rank: 0.1 },
      { id: "body-new-high", titleMatchTier: 0, updatedAtMs: 2000, rank: 0.8 },
    ];

    const sorted = [...hits].sort(compareSearchHits).map((h) => h.id);
    expect(sorted).toEqual(["title-new", "title-old", "body-new-high", "body-new-low", "body-old"]);
  });
});

describe("PostgresSearchProvider permission guard & index freshness", () => {
  it("scopes search SQL to workspaceId and page_permissions so inaccessible pages never leak", async () => {
    mockQueryRawUnsafe.mockClear();
    const provider = new PostgresSearchProvider();

    await provider.search({
      workspaceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      query: "secret",
    });

    expect(mockQueryRawUnsafe).toHaveBeenCalledTimes(1);
    const [sql, wsParam, userParam] = mockQueryRawUnsafe.mock.calls[0] as [string, string, string];
    expect(wsParam).toBe("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    expect(userParam).toBe("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    expect(sql).toContain("p.workspace_id = $1::uuid");
    expect(sql).toContain("page_permissions");
    expect(sql).toContain("pp_me.user_id = $2::uuid");
    expect(sql).toContain("similarity(p.title");
  });

  it("updates search_tsv immediately on indexPage with weighted title, blocks, and properties", async () => {
    mockExecuteRawUnsafe.mockClear();
    const provider = new PostgresSearchProvider();

    const start = performance.now();
    await provider.indexPage("11111111-1111-4111-8111-111111111111");
    const elapsedMs = performance.now() - start;

    expect(elapsedMs).toBeLessThan(2000);
    expect(mockExecuteRawUnsafe).toHaveBeenCalledTimes(1);
    const [sql, title, contentText, propsText, pageId] = mockExecuteRawUnsafe.mock.calls[0] as [
      string,
      string,
      string,
      string,
      string,
    ];
    expect(sql).toContain("SET search_tsv");
    expect(title).toBe("Q4 Roadmap");
    expect(contentText).toContain("Postgres full-text search with pg_trgm");
    expect(propsText).toContain("Launch search");
    expect(pageId).toBe("11111111-1111-4111-8111-111111111111");
  });
});
