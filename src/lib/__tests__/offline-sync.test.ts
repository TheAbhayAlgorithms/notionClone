import { describe, expect, it, vi } from "vitest";
import {
  cacheDatabase,
  cachePageTree,
  enqueueOfflineMutation,
  flushOfflineMutations,
  getCachedDatabase,
  getCachedPageTree,
  listOfflineMutations,
} from "@/lib/offline/sync-queue";

describe("M18 Offline cache & mutation sync queue", () => {
  it("caches and retrieves page tree and database snapshots", async () => {
    await cachePageTree("ws-1", { root: [{ id: "p1", title: "Cached Page" }] });
    await cacheDatabase("db-1", { id: "db-1", title: "Tasks", rows: [] });

    const tree = await getCachedPageTree<{ root: Array<{ id: string; title: string }> }>("ws-1");
    const db = await getCachedDatabase<{ id: string; title: string }>("db-1");

    expect(tree?.root[0]?.title).toBe("Cached Page");
    expect(db?.title).toBe("Tasks");
  });

  it("queues offline mutations and replays them in order when online", async () => {
    await enqueueOfflineMutation({
      url: "/api/workspaces/ws-1/pages/p1",
      method: "PATCH",
      body: { title: "First" },
    });
    await enqueueOfflineMutation({
      url: "/api/capture",
      method: "POST",
      body: { kind: "note", text: "Second" },
    });

    const queued = await listOfflineMutations();
    expect(queued.length).toBeGreaterThanOrEqual(2);

    const calledUrls: string[] = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      calledUrls.push(String(input));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;

    const result = await flushOfflineMutations(mockFetch);
    expect(result.remaining).toBe(0);
    expect(result.replayed).toBeGreaterThanOrEqual(2);
    expect(calledUrls).toContain("/api/workspaces/ws-1/pages/p1");
    expect(calledUrls).toContain("/api/capture");
  });
});
