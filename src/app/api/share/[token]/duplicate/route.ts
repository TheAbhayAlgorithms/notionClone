import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { duplicatePublicPageToWorkspace } from "@/server/services/sharing";

type RouteContext = { params: Promise<{ token: string }> };

const bodySchema = z.object({
  targetWorkspaceId: z.string().uuid(),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { token } = await context.params;
    const body = bodySchema.parse(await req.json());
    const page = await duplicatePublicPageToWorkspace(token, body.targetWorkspaceId);
    return NextResponse.json({ page }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
