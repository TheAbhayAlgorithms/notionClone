import * as React from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PageKind } from "@prisma/client";
import { DatabaseCoreView } from "@/components/database/database-core-view";
import { PageEditorShell } from "@/components/workspace/page-editor-shell";
import type { VersionedPageDocument } from "@/lib/editor-schema";
import { NotFoundError } from "@/server/errors";
import { getPageBacklinks, loadPageContent, type BacklinkItem } from "@/server/services/blocks";
import { getDatabase, type DatabaseDetailDTO } from "@/server/services/databases";
import { getPage, type PageDetail } from "@/server/services/pages";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

async function PageDetailLoader({
  params,
}: {
  params: Promise<{ workspaceId: string; pageId: string }>;
}) {
  await connection();
  const { workspaceId, pageId } = await params;

  const wsParsed = uuidParamSchema.safeParse(workspaceId);
  const pageParsed = uuidParamSchema.safeParse(pageId);
  if (!wsParsed.success || !pageParsed.success) {
    notFound();
  }

  let page: PageDetail;
  try {
    page = await getPage(wsParsed.data, pageParsed.data);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  if (page.kind === PageKind.database) {
    const database = await getDatabase(wsParsed.data, page.id);
    return (
      <DatabaseCoreView
        workspaceId={wsParsed.data}
        databaseId={page.id}
        initialDatabase={database}
      />
    );
  }

  const [content, backlinks, parentDatabase]: [
    VersionedPageDocument,
    BacklinkItem[],
    DatabaseDetailDTO | null,
  ] = await Promise.all([
    loadPageContent(wsParsed.data, page.id),
    getPageBacklinks(wsParsed.data, page.id),
    page.databaseId ? getDatabase(wsParsed.data, page.databaseId) : Promise.resolve(null),
  ]);

  return (
    <PageEditorShell
      key={page.id}
      initialPage={page}
      initialContent={content}
      initialBacklinks={backlinks}
      parentDatabase={parentDatabase}
    />
  );
}

export default function WorkspacePageRoute({
  params,
}: {
  params: Promise<{ workspaceId: string; pageId: string }>;
}) {
  return (
    <React.Suspense fallback={<div className="text-sm text-muted-foreground">Loading page...</div>}>
      <PageDetailLoader params={params} />
    </React.Suspense>
  );
}
