import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { createReminder } from "@/server/services/notifications";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

const reminderSchema = z.object({
  remindAt: z.string().min(1),
  message: z.string().trim().min(1).max(300),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    const actor = await requirePageCan(pid, "view");
    const body = reminderSchema.parse(await req.json());
    const reminder = await createReminder(wsId, pid, actor.userId, body);
    return NextResponse.json({ reminder }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
