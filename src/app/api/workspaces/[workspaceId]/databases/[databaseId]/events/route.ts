import { NextRequest } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { subscribeDatabaseUpdates } from "@/server/realtime/db-pubsub";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; databaseId: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId } = await context.params;
    uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    await requirePageCan(dbId, "view");

    const encoder = new TextEncoder();
    let unsubscribe: (() => void) | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const stream = new ReadableStream({
      async start(controller) {
        controller.enqueue(encoder.encode(`: connected\n\n`));
        unsubscribe = await subscribeDatabaseUpdates(dbId, (payload) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        });
        heartbeat = setInterval(() => {
          controller.enqueue(encoder.encode(`: ping\n\n`));
        }, 25000);

        req.signal.addEventListener("abort", () => {
          if (heartbeat) clearInterval(heartbeat);
          if (unsubscribe) unsubscribe();
          try {
            controller.close();
          } catch {
            // already closed
          }
        });
      },
      cancel() {
        if (heartbeat) clearInterval(heartbeat);
        if (unsubscribe) unsubscribe();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
