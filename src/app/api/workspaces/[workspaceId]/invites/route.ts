import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { inviteMember } from "@/server/services/members";
import { createInviteSchema, uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const id = uuidParamSchema.parse(workspaceId);
    const body: unknown = await req.json();
    const parsed = createInviteSchema.parse(body);
    const invite = await inviteMember(id, parsed);
    return NextResponse.json({ invite }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
