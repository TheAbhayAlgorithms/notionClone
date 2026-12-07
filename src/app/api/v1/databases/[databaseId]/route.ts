import { NextRequest, NextResponse } from "next/server";
import { PageKind } from "@prisma/client";
import { db } from "@/lib/db";
import { handleApiError, NotFoundError } from "@/server/errors";
import { authenticateApiToken } from "@/server/services/public-api";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ databaseId: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { databaseId } = await context.params;
    const dbId = uuidParamSchema.parse(databaseId);
    const { token } = await authenticateApiToken(req.headers.get("authorization"), "read", dbId);

    const database = await db.page.findFirst({
      where: {
        id: dbId,
        workspaceId: token.workspaceId,
        kind: PageKind.database,
        isArchived: false,
      },
      select: {
        id: true,
        workspaceId: true,
        title: true,
        icon: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!database) throw new NotFoundError("Database not found");

    const [properties, views] = await Promise.all([
      db.dbProperty.findMany({
        where: { databaseId: dbId },
        orderBy: { position: "asc" },
      }),
      db.dbView.findMany({
        where: { databaseId: dbId },
        orderBy: { position: "asc" },
      }),
    ]);

    return NextResponse.json({
      database: {
        ...database,
        createdAt: database.createdAt.toISOString(),
        updatedAt: database.updatedAt.toISOString(),
      },
      properties,
      views,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
