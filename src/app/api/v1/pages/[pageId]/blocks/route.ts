import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { generateKeyBetween } from "fractional-indexing";
import { yXmlFragmentToProsemirrorJSON } from "y-prosemirror";
import * as Y from "yjs";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  buildDocumentFromStoredBlocks,
  CURRENT_DOC_SCHEMA_VERSION,
  type TipTapDocument,
  type TipTapNode,
} from "@/lib/editor-schema";
import { markdownToBlocks } from "@/lib/import-export/converters";
import { compareFractionalPositions } from "@/lib/page-tree";
import { handleApiError, NotFoundError } from "@/server/errors";
import { authenticateApiToken } from "@/server/services/public-api";
import { indexPageForSearch } from "@/server/services/search";
import { emitWebhookEvent } from "@/server/services/webhooks";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ pageId: string }> };

const putBlocksSchema = z.object({
  mode: z.enum(["replace", "append"]).default("replace"),
  blocks: z.array(z.record(z.string(), z.unknown())).optional(),
  markdown: z.string().optional(),
});

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { pageId } = await context.params;
    const pId = uuidParamSchema.parse(pageId);
    const { token } = await authenticateApiToken(req.headers.get("authorization"), "read", pId);

    const page = await db.page.findFirst({
      where: { id: pId, workspaceId: token.workspaceId, isArchived: false },
      select: { id: true },
    });
    if (!page) throw new NotFoundError("Page not found");

    const storedYdoc = await db.pageYdoc.findUnique({
      where: { pageId: pId },
      select: { state: true },
    });
    if (storedYdoc) {
      const ydoc = new Y.Doc();
      Y.applyUpdate(ydoc, new Uint8Array(storedYdoc.state));
      const fragment = ydoc.getXmlFragment("default");
      const raw =
        fragment.length > 0 ? (yXmlFragmentToProsemirrorJSON(fragment) as TipTapDocument) : null;
      const doc: TipTapDocument =
        raw && Array.isArray(raw.content) && raw.content.length > 0
          ? raw
          : { type: "doc", content: [{ type: "paragraph" }] };
      return NextResponse.json({ pageId: pId, doc });
    }

    const rawBlocks = await db.block.findMany({
      where: { pageId: pId },
      select: { id: true, type: true, content: true, position: true },
    });
    const sorted = [...rawBlocks].sort((a, b) =>
      compareFractionalPositions(a.position, b.position)
    );
    const versioned = buildDocumentFromStoredBlocks(sorted);
    return NextResponse.json({ pageId: pId, doc: versioned.doc });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest, context: RouteContext) {
  try {
    const { pageId } = await context.params;
    const pId = uuidParamSchema.parse(pageId);
    const { token } = await authenticateApiToken(req.headers.get("authorization"), "write", pId);
    const body = putBlocksSchema.parse(await req.json());

    const page = await db.page.findFirst({
      where: { id: pId, workspaceId: token.workspaceId, isArchived: false },
      select: { id: true, title: true },
    });
    if (!page) throw new NotFoundError("Page not found");

    const incomingNodes: TipTapNode[] = body.markdown
      ? markdownToBlocks(body.markdown).output.content
      : ((body.blocks ?? []) as unknown as TipTapNode[]);

    let finalNodes = incomingNodes;
    if (body.mode === "append") {
      const existing = await db.block.findMany({
        where: { pageId: pId },
        select: { type: true, content: true, position: true },
      });
      const sorted = [...existing].sort((a, b) =>
        compareFractionalPositions(a.position, b.position)
      );
      const current = buildDocumentFromStoredBlocks(sorted).doc.content ?? [];
      finalNodes = [...current, ...incomingNodes];
    }

    await db.block.deleteMany({ where: { pageId: pId } });
    let pos: string | null = null;
    const rows = finalNodes.map((node) => {
      pos = generateKeyBetween(pos, null);
      return {
        pageId: pId,
        type: node.type || "paragraph",
        content: {
          schemaVersion: CURRENT_DOC_SCHEMA_VERSION,
          node,
        } as unknown as Prisma.InputJsonValue,
        position: pos,
      };
    });
    if (rows.length > 0) {
      await db.block.createMany({ data: rows });
    }
    await db.pageYdoc.deleteMany({ where: { pageId: pId } });

    await indexPageForSearch(pId);
    void emitWebhookEvent(token.workspaceId, "page.updated", {
      pageId: pId,
      title: page.title,
    });

    return NextResponse.json({
      pageId: pId,
      doc: { type: "doc", content: finalNodes },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
