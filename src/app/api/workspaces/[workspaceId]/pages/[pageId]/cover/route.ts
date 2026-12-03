import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { uploadPageCover } from "@/server/services/pages";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    await requirePageCan(pid, "edit");

    const formData = await req.formData();
    const file = formData.get("cover");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Cover file is required" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadPageCover(wsId, pid, {
      buffer,
      mimeType: file.type,
      size: file.size,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
