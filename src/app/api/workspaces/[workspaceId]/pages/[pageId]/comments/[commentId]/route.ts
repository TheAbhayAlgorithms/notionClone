import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { deleteComment, updateComment } from "@/server/services/comments";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = {
  params: Promise<{ workspaceId: string; pageId: string; commentId: string }>;
};

const updateCommentSchema = z.object({
  text: z.string().trim().min(1).max(4000).optional(),
  resolved: z.boolean().optional(),
});

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId, commentId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    const cid = uuidParamSchema.parse(commentId);
    await requirePageCan(pid, "comment");
    const body = updateCommentSchema.parse(await req.json());
    const comment = await updateComment(wsId, pid, cid, body);
    return NextResponse.json({ comment });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId, commentId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    const cid = uuidParamSchema.parse(commentId);
    await requirePageCan(pid, "comment");
    await deleteComment(wsId, pid, cid);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
