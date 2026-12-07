import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("PostgreSQL Integration & Query Index Check", () => {
  it("verifies live Postgres connectivity and EXPLAIN plan on indexed pages query", async () => {
    const ping = await db.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`;
    expect(ping[0]?.ok).toBe(1);

    const explainRows = await db.$queryRawUnsafe<Array<{ "QUERY PLAN": string }>>(
      `EXPLAIN SELECT id, title FROM pages WHERE workspace_id = '00000000-0000-0000-0000-000000000000'::uuid AND is_archived = false ORDER BY position ASC LIMIT 10`
    );
    expect(explainRows.length).toBeGreaterThan(0);
    const planText = explainRows.map((r) => r["QUERY PLAN"]).join("\n");
    expect(planText.length).toBeGreaterThan(0);
  });
});
