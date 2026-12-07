import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { handleApiError, NotFoundError } from "@/server/errors";
import { authenticateApiToken } from "@/server/services/public-api";
import { emitWebhookEvent } from "@/server/services/webhooks";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ pageId: string }> };

const patchSchema = z.object({
  title: z.string().max(500).optional(),
  icon: z.string().max(32).nullable().optional(),
});

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { pageId } = await context.params;
    const pId = uuidParamSchema.parse(pageId);
    const { token } = await authenticateApiToken(req.headers.get("authorization"), "read", pId);

    const page = await db.page.findFirst({
      where: { id: pId, workspaceId: token.workspaceId, isArchived: false },
      select: {
        id: true,
        workspaceId: true,
        parentId: true,
        databaseId: true,
        kind: true,
        title: true,
        icon: true,
        properties: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!page) throw new NotFoundError("Page not found");

    return NextResponse.json({
      page: {
        ...page,
        createdAt: page.createdAt.toISOString(),
        updatedAt: page.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { pageId } = await context.params;
    const pId = uuidParamSchema.parse(pageId);
    const { token } = await authenticateApiToken(req.headers.get("authorization"), "write", pId);
    const body = patchSchema.parse(await req.json());

    const existing = await db.page.findFirst({
      where: { id: pId, workspaceId: token.workspaceId, isArchived: false },
      select: { id: true },
    });
    if (!existing) throw new NotFoundError("Page not found");

    const updated = await db.page.update({
      where: { id: pId },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.icon !== undefined ? { icon: body.icon } : {}),
      },
      select: {
        id: true,
        workspaceId: true,
        parentId: true,
        databaseId: true,
        kind: true,
        title: true,
        icon: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    void emitWebhookEvent(token.workspaceId, "page.updated", {
      pageId: updated.id,
      title: updated.title,
    });

    return NextResponse.json({
      page: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const { pageId } = await context.params;
    const pId = uuidParamSchema.parse(pageId);
    const { token } = await authenticateApiToken(req.headers.get("authorization"), "write", pId);

    const existing = await db.page.findFirst({
      where: { id: pId, workspaceId: token.workspaceId, isArchived: false },
      select: { id: true },
    });
    if (!existing) throw new NotFoundError("Page not found");

    await db.page.update({
      where: { id: pId },
      data: { isArchived: true, archivedAt: new Date() },
    });

    return NextResponse.json({ archived: true, id: pId });
  } catch (error) {
    return handleApiError(error);
  }
}
