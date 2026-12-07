import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handleApiError } from "@/server/errors";
import { authenticateApiToken } from "@/server/services/public-api";

export async function GET(req: NextRequest) {
  try {
    const { token } = await authenticateApiToken(req.headers.get("authorization"), "read");
    const memberships = await db.membership.findMany({
      where: { workspaceId: token.workspaceId },
      include: {
        user: { select: { id: true, name: true, email: true, avatarUrl: true } },
      },
    });
    return NextResponse.json({
      users: memberships.map((m) => ({
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        avatarUrl: m.user.avatarUrl,
        role: m.role,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
