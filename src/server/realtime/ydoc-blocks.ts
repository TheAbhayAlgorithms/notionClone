import { getSchema } from "@tiptap/core";
import { Prisma } from "@prisma/client";
import { generateKeyBetween } from "fractional-indexing";
import { prosemirrorJSONToYXmlFragment, yXmlFragmentToProsemirrorJSON } from "y-prosemirror";
import * as Y from "yjs";
import { createEditorExtensions } from "@/components/editor/extensions";
import { db } from "@/lib/db";
import {
  buildDocumentFromStoredBlocks,
  CURRENT_DOC_SCHEMA_VERSION,
  type TipTapDocument,
  type TipTapNode,
} from "@/lib/editor-schema";
import { compareFractionalPositions } from "@/lib/page-tree";
import { indexPageForSearch } from "@/server/services/search";

let cachedSchema: ReturnType<typeof getSchema> | null = null;

function getEditorSchema() {
  if (!cachedSchema) {
    cachedSchema = getSchema(
      createEditorExtensions({
        uploadImage: async () => null,
        resolveBookmark: async (url) => ({ url, title: url, description: "" }),
        suggestionSource: {
          getQuickFind: async () => ({ pages: [], members: [] }),
          createPageFromLink: async () => null,
        },
      })
    );
  }
  return cachedSchema;
}

/**
 * One-time migration: populates a Y.Doc's `"default"` XmlFragment from stored JSON blocks.
 */
export function populateYDocFromTipTapJson(ydoc: Y.Doc, docJson: TipTapDocument): void {
  const fragment = ydoc.getXmlFragment("default");
  if (fragment.length > 0) return;
  const schema = getEditorSchema();
  prosemirrorJSONToYXmlFragment(schema, docJson, fragment);
}

/**
 * Extracts a TipTap JSON document from a Y.Doc's `"default"` XmlFragment.
 */
export function extractTipTapJsonFromYDoc(ydoc: Y.Doc): TipTapDocument {
  const fragment = ydoc.getXmlFragment("default");
  if (fragment.length === 0) {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }
  const raw = yXmlFragmentToProsemirrorJSON(fragment) as TipTapDocument;
  return {
    type: "doc",
    content:
      Array.isArray(raw?.content) && raw.content.length > 0 ? raw.content : [{ type: "paragraph" }],
  };
}

/**
 * Loads an existing Y.Doc from `page_ydocs` or migrates existing `blocks` rows one time.
 */
export async function loadOrMigratePageYDoc(pageId: string, ydoc: Y.Doc): Promise<void> {
  const stored = await db.pageYdoc.findUnique({
    where: { pageId },
    select: { state: true },
  });

  if (stored) {
    Y.applyUpdate(ydoc, new Uint8Array(stored.state));
    return;
  }

  const rawBlocks = await db.block.findMany({
    where: { pageId },
    select: { id: true, type: true, content: true, position: true },
  });
  const sorted = [...rawBlocks].sort((a, b) => compareFractionalPositions(a.position, b.position));
  const versioned = buildDocumentFromStoredBlocks(sorted);

  populateYDocFromTipTapJson(ydoc, versioned.doc);
  const initialUpdate = Buffer.from(Y.encodeStateAsUpdate(ydoc));

  await db.pageYdoc.upsert({
    where: { pageId },
    create: { pageId, state: initialUpdate },
    update: { state: initialUpdate },
  });
}

/**
 * Background derivation: updates `blocks` table and `pages.search_tsv` from the Y.Doc
 * so workspace search and REST API reads keep working seamlessly.
 */
export async function deriveBlocksAndSearchFromYDoc(pageId: string, ydoc: Y.Doc): Promise<void> {
  const docJson = extractTipTapJsonFromYDoc(ydoc);
  const nodes: TipTapNode[] = docJson.content ?? [];

  const rowsToInsert: Array<{
    pageId: string;
    parentBlockId: null;
    type: string;
    content: Prisma.InputJsonValue;
    position: string;
  }> = [];

  let prevPos: string | null = null;
  for (const node of nodes) {
    const position = generateKeyBetween(prevPos, null);
    prevPos = position;
    rowsToInsert.push({
      pageId,
      parentBlockId: null,
      type: node.type,
      content: {
        schemaVersion: CURRENT_DOC_SCHEMA_VERSION,
        node,
      } as unknown as Prisma.InputJsonValue,
      position,
    });
  }

  await db.$transaction(async (tx) => {
    await tx.block.deleteMany({ where: { pageId } });
    if (rowsToInsert.length > 0) {
      await tx.block.createMany({ data: rowsToInsert });
    }
    await tx.page.update({
      where: { id: pageId },
      data: { updatedAt: new Date() },
    });
  });

  await indexPageForSearch(pageId);
}
