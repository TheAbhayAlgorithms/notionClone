import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getMetricsSnapshot } from "@/server/observability/logger";

export async function GET() {
  const start = performance.now();
  try {
    await db.$queryRaw`SELECT 1`;
    const dbLatencyMs = Number((performance.now() - start).toFixed(2));
    return NextResponse.json({
      status: "ok",
      db: "connected",
      dbLatencyMs,
      uptimeSeconds: Math.floor(process.uptime()),
      metrics: getMetricsSnapshot(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "degraded",
        db: "unreachable",
        error: err instanceof Error ? err.message : "Database check failed",
      },
      { status: 503 }
    );
  }
}
