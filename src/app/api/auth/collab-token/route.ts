import { NextRequest, NextResponse } from "next/server";
import { pickUserColor, signCollabToken } from "@/lib/collab-token";
import { requireUser } from "@/server/auth";
import { ForbiddenError, handleApiError } from "@/server/errors";
import { can } from "@/server/permissions";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const pageId = uuidParamSchema.parse(req.nextUrl.searchParams.get("pageId"));

    const viewCheck = await can(user.id, "view", pageId);
    if (!viewCheck.allowed) {
      throw new ForbiddenError("You do not have permission to view this page");
    }

    const editCheck = await can(user.id, "edit", pageId);
    const token = signCollabToken({
      userId: user.id,
      pageId,
      exp: Date.now() + 60 * 60 * 1000, // 1 hour
    });

    return NextResponse.json({
      token,
      readOnly: !editCheck.allowed,
      wsUrl: process.env.NEXT_PUBLIC_REALTIME_URL ?? "ws://localhost:1234",
      user: {
        id: user.id,
        name: user.name ?? user.email,
        email: user.email,
        avatarUrl: user.avatarUrl ?? null,
        color: pickUserColor(user.id),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
