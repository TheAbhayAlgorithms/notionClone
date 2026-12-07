import { NextResponse } from "next/server";
import { getMetricsSnapshot } from "@/server/observability/logger";

export async function GET() {
  return NextResponse.json({
    timestamp: new Date().toISOString(),
    ...getMetricsSnapshot(),
  });
}
