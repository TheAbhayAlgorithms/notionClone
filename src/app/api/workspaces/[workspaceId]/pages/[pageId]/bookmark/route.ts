import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { resolveBookmarkMetadata } from "@/server/services/blocks";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { bookmarkRequestSchema } from "@/server/validation/blocks";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    const body: unknown = await req.json();
    const parsed = bookmarkRequestSchema.parse(body);
    const meta = await resolveBookmarkMetadata(wsId, pid, parsed.url);
    return NextResponse.json(meta);
  } catch (error) {
    return handleApiError(error);
  }
}
