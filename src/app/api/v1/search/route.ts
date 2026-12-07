import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handleApiError } from "@/server/errors";
import { authenticateApiToken } from "@/server/services/public-api";

export async function GET(req: NextRequest) {
  try {
    const { token } = await authenticateApiToken(req.headers.get("authorization"), "read");
    const q = (req.nextUrl.searchParams.get("q") ?? "").trim();

    const pages = await db.page.findMany({
      where: {
        workspaceId: token.workspaceId,
        isArchived: false,
        ...(token.allowedPageIds.length > 0 ? { id: { in: token.allowedPageIds } } : {}),
        ...(q ? { title: { contains: q, mode: "insensitive" } } : {}),
      },
      take: 25,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        icon: true,
        kind: true,
        databaseId: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      results: pages.map((p) => ({
        ...p,
        updatedAt: p.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
