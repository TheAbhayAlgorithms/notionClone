import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";
import { db } from "@/lib/db";
import { CURRENT_DOC_SCHEMA_VERSION, type TipTapNode } from "@/lib/editor-schema";
import { handleApiError, UnauthorizedError } from "@/server/errors";
import { auth } from "@/server/auth";
import { requireMember } from "@/server/permissions";
import { indexPageForSearch } from "@/server/services/search";

const captureSchema = z.object({
  workspaceId: z.string().uuid().optional(),
  kind: z.enum(["note", "link", "photo"]).default("note"),
  title: z.string().max(300).optional(),
  text: z.string().max(10_000).optional(),
  url: z.string().url().optional(),
  imageUrl: z.string().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      throw new UnauthorizedError("Authentication required");
    }

    const body = captureSchema.parse(await req.json());

    let workspaceId = body.workspaceId;
    if (!workspaceId) {
      const firstMembership = await db.membership.findFirst({
        where: { userId: session.user.id },
        orderBy: { workspace: { createdAt: "asc" } },
        select: { workspaceId: true },
      });
      if (!firstMembership) {
        return NextResponse.json({ error: "No workspace found" }, { status: 400 });
      }
      workspaceId = firstMembership.workspaceId;
    }

    await requireMember(workspaceId, "member");

    // Find or create the "Inbox" page
    let inbox = await db.page.findFirst({
      where: {
        workspaceId,
        databaseId: null,
        isArchived: false,
        title: "Inbox",
      },
      select: { id: true, title: true },
    });

    if (!inbox) {
      const lastRoot = await db.page.findFirst({
        where: { workspaceId, parentId: null, isArchived: false },
        orderBy: { position: "desc" },
        select: { position: true },
      });
      inbox = await db.page.create({
        data: {
          workspaceId,
          title: "Inbox",
          icon: "📥",
          position: generateKeyBetween(lastRoot?.position ?? null, null),
          createdBy: session.user.id,
        },
        select: { id: true, title: true },
      });
    }

    const nodesToAppend: TipTapNode[] = [];
    if (body.kind === "link" && body.url) {
      nodesToAppend.push({
        type: "bookmark",
        attrs: {
          url: body.url,
          title: body.title || body.url,
          description: body.text || "",
        },
      });
    } else if (body.kind === "photo" && body.imageUrl) {
      nodesToAppend.push({
        type: "imageBlock",
        attrs: {
          src: body.imageUrl,
          alt: body.title || "Captured photo",
          caption: body.text || "",
          widthPercent: 100,
        },
      });
    } else {
      const line = [body.title, body.text, body.url].filter(Boolean).join(" — ") || "Quick note";
      nodesToAppend.push({
        type: "paragraph",
        content: [{ type: "text", text: line }],
      });
    }

    const lastBlock = await db.block.findFirst({
      where: { pageId: inbox.id },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    let pos: string | null = lastBlock?.position ?? null;

    const blockRows = nodesToAppend.map((node) => {
      pos = generateKeyBetween(pos, null);
      return {
        pageId: inbox.id,
        type: node.type,
        content: {
          schemaVersion: CURRENT_DOC_SCHEMA_VERSION,
          node,
        } as unknown as Prisma.InputJsonValue,
        position: pos,
      };
    });

    await db.block.createMany({ data: blockRows });
    await db.pageYdoc.deleteMany({ where: { pageId: inbox.id } });
    await indexPageForSearch(inbox.id);

    return NextResponse.json(
      {
        captured: true,
        workspaceId,
        inboxPageId: inbox.id,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
