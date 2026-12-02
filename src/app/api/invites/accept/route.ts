import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { handleApiError } from "@/server/errors";
import { acceptInvite } from "@/server/services/members";
import { acceptInviteSchema } from "@/server/validation/auth-workspaces";

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body: unknown = await req.json();
    const parsed = acceptInviteSchema.parse(body);
    const result = await acceptInvite(user.id, user.email, parsed.token);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
