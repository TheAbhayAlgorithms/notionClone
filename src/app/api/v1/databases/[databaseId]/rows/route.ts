import { NextRequest, NextResponse } from "next/server";
import { PageKind, Prisma } from "@prisma/client";
import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";
import { coerceValue, type PropertyType, type PropertyValue } from "@/lib/database-properties";
import { db } from "@/lib/db";
import { handleApiError, NotFoundError } from "@/server/errors";
import { dispatchIntegrationEvent } from "@/server/integrations/adapter";
import { authenticateApiToken } from "@/server/services/public-api";
import { emitWebhookEvent } from "@/server/services/webhooks";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ databaseId: string }> };

const createRowSchema = z.object({
  title: z.string().max(500).default("Untitled"),
  properties: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { databaseId } = await context.params;
    const dbId = uuidParamSchema.parse(databaseId);
    const { token } = await authenticateApiToken(req.headers.get("authorization"), "write", dbId);
    const body = createRowSchema.parse(await req.json());

    const database = await db.page.findFirst({
      where: {
        id: dbId,
        workspaceId: token.workspaceId,
        kind: PageKind.database,
        isArchived: false,
      },
      select: { id: true },
    });
    if (!database) throw new NotFoundError("Database not found");

    const props = await db.dbProperty.findMany({
      where: { databaseId: dbId },
      select: { id: true, name: true, type: true },
    });
    const propById = new Map(props.map((p) => [p.id, p]));
    const propByName = new Map(props.map((p) => [p.name, p]));

    const normalizedProps: Record<string, PropertyValue> = {};
    for (const [key, val] of Object.entries(body.properties ?? {})) {
      const def = propById.get(key) ?? propByName.get(key);
      if (!def) continue;
      normalizedProps[def.id] = coerceValue(def.type as PropertyType, val);
    }

    const lastRow = await db.page.findFirst({
      where: { workspaceId: token.workspaceId, databaseId: dbId, isArchived: false },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const position = generateKeyBetween(lastRow?.position ?? null, null);

    const row = await db.page.create({
      data: {
        workspaceId: token.workspaceId,
        databaseId: dbId,
        title: body.title,
        properties: normalizedProps as unknown as Prisma.InputJsonValue,
        position,
        createdBy: token.createdBy,
      },
      select: {
        id: true,
        databaseId: true,
        title: true,
        properties: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    void emitWebhookEvent(token.workspaceId, "row.created", {
      databaseId: dbId,
      rowId: row.id,
      title: row.title,
    });
    void dispatchIntegrationEvent(token.workspaceId, {
      event: "row.created",
      workspaceId: token.workspaceId,
      databaseId: dbId,
      pageId: row.id,
      title: row.title,
    });

    return NextResponse.json(
      {
        row: {
          ...row,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
