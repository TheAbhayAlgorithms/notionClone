import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";
import { db } from "@/lib/db";
import { CURRENT_DOC_SCHEMA_VERSION } from "@/lib/editor-schema";
import { markdownToBlocks } from "@/lib/import-export/converters";
import { handleApiError } from "@/server/errors";
import { authenticateApiToken } from "@/server/services/public-api";
import { indexPageForSearch } from "@/server/services/search";
import { emitWebhookEvent } from "@/server/services/webhooks";

const createPageSchema = z.object({
  title: z.string().max(500).default("Untitled"),
  parentId: z.string().uuid().nullable().optional(),
  icon: z.string().max(32).nullable().optional(),
  markdown: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const { token, rateLimit } = await authenticateApiToken(
      req.headers.get("authorization"),
      "read"
    );

    const parentId = req.nextUrl.searchParams.get("parentId");
    const limit = Math.min(100, Math.max(1, Number(req.nextUrl.searchParams.get("limit") ?? 50)));

    const pages = await db.page.findMany({
      where: {
        workspaceId: token.workspaceId,
        isArchived: false,
        databaseId: null,
        ...(parentId ? { parentId } : {}),
        ...(token.allowedPageIds.length > 0 ? { id: { in: token.allowedPageIds } } : {}),
      },
      take: limit,
      orderBy: { position: "asc" },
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

    return NextResponse.json(
      {
        pages: pages.map((p) => ({
          ...p,
          createdAt: p.createdAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
        })),
      },
      {
        headers: {
          "X-RateLimit-Limit": String(rateLimit.limit),
          "X-RateLimit-Remaining": String(rateLimit.remaining),
          "X-RateLimit-Reset": String(rateLimit.resetAtSeconds),
        },
      }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json().catch(() => ({}));
    const body = createPageSchema.parse(raw);

    const { token, rateLimit } = await authenticateApiToken(
      req.headers.get("authorization"),
      "write",
      body.parentId ?? undefined
    );

    const lastSibling = await db.page.findFirst({
      where: { workspaceId: token.workspaceId, parentId: body.parentId ?? null, isArchived: false },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const position = generateKeyBetween(lastSibling?.position ?? null, null);

    const created = await db.page.create({
      data: {
        workspaceId: token.workspaceId,
        parentId: body.parentId ?? null,
        title: body.title,
        icon: body.icon ?? null,
        position,
        createdBy: token.createdBy,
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

    if (body.markdown) {
      const parsed = markdownToBlocks(body.markdown);
      let bPos: string | null = null;
      const blockRows = parsed.output.content.map((node) => {
        bPos = generateKeyBetween(bPos, null);
        return {
          pageId: created.id,
          type: node.type,
          content: {
            schemaVersion: CURRENT_DOC_SCHEMA_VERSION,
            node,
          } as unknown as Prisma.InputJsonValue,
          position: bPos,
        };
      });
      if (blockRows.length > 0) {
        await db.block.createMany({ data: blockRows });
      }
    }

    await indexPageForSearch(created.id);
    void emitWebhookEvent(token.workspaceId, "page.created", {
      pageId: created.id,
      title: created.title,
    });

    return NextResponse.json(
      {
        page: {
          ...created,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      {
        status: 201,
        headers: {
          "X-RateLimit-Limit": String(rateLimit.limit),
          "X-RateLimit-Remaining": String(rateLimit.remaining),
          "X-RateLimit-Reset": String(rateLimit.resetAtSeconds),
        },
      }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
