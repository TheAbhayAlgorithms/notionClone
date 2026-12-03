import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { handleApiError } from "@/server/errors";
import { listNotifications, updateNotificationState } from "@/server/services/notifications";

const patchNotifSchema = z.object({
  id: z.string().uuid(),
  read: z.boolean().optional(),
  archived: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const filterParam = req.nextUrl.searchParams.get("filter");
    const filter = filterParam === "unread" || filterParam === "mentions" ? filterParam : "all";
    const result = await listNotifications(user.id, filter);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = patchNotifSchema.parse(await req.json());
    await updateNotificationState(user.id, body.id, {
      read: body.read,
      archived: body.archived,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
