import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { WEBHOOK_EVENTS } from "@/lib/webhooks";
import { handleApiError } from "@/server/errors";
import { createWebhook, listWebhooks } from "@/server/services/webhooks";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

const createWebhookSchema = z.object({
  url: z.string().url(),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1),
});

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const data = await listWebhooks(wsId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const body = createWebhookSchema.parse(await req.json());
    const result = await createWebhook(wsId, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
