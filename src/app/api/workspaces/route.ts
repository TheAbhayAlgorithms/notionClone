import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { handleApiError } from "@/server/errors";
import { createWorkspace, listUserWorkspaces } from "@/server/services/workspaces";
import { createWorkspaceSchema } from "@/server/validation/auth-workspaces";

export async function GET() {
  try {
    const user = await requireUser();
    const workspaces = await listUserWorkspaces(user.id);
    return NextResponse.json({ workspaces });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body: unknown = await req.json();
    const parsed = createWorkspaceSchema.parse(body);
    const workspace = await createWorkspace(user.id, parsed);
    return NextResponse.json({ workspace }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
