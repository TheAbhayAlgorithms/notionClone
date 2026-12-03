import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { handleApiError } from "@/server/errors";
import {
  getOrCreateNotificationPreferences,
  updateNotificationPreferences,
} from "@/server/services/notifications";

const prefsSchema = z.object({
  instantMentions: z.boolean().optional(),
  dailyDigest: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    const prefs = await getOrCreateNotificationPreferences(user.id);
    return NextResponse.json({ preferences: prefs });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = prefsSchema.parse(await req.json());
    const prefs = await updateNotificationPreferences(user.id, body);
    return NextResponse.json({ preferences: prefs });
  } catch (error) {
    return handleApiError(error);
  }
}
