import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AI_EDITOR_ACTIONS } from "@/lib/ai";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { streamEditorAiAction } from "@/server/services/ai";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

const generateSchema = z.object({
  pageId: z.string().uuid(),
  action: z.enum(AI_EDITOR_ACTIONS),
  text: z.string().max(20_000).default(""),
  tone: z.string().max(64).optional(),
  language: z.string().max(64).optional(),
  instruction: z.string().max(2000).optional(),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const body = generateSchema.parse(await req.json());
    await requirePageCan(body.pageId, "view");

    const encoder = new TextEncoder();
    const iterator = streamEditorAiAction(wsId, body.pageId, {
      action: body.action,
      text: body.text,
      tone: body.tone,
      language: body.language,
      instruction: body.instruction,
    });

    // Pull the first chunk before returning 200 so rate-limit/kill-switch errors return proper HTTP status
    const first = await iterator.next();

    const stream = new ReadableStream({
      async start(controller) {
        try {
          if (!first.done && first.value) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ chunk: first.value })}\n\n`)
            );
          }
          for await (const chunk of iterator) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ chunk })}\n\n`));
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true })}\n\n`));
          controller.close();
        } catch (err) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                error: err instanceof Error ? err.message : "AI stream error",
              })}\n\n`
            )
          );
          controller.close();
        }
      },
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
