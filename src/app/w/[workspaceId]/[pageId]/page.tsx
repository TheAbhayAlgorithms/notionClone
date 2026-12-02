import * as React from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PageEditorShell } from "@/components/workspace/page-editor-shell";
import type { VersionedPageDocument } from "@/lib/editor-schema";
import { NotFoundError } from "@/server/errors";
import { getPageBacklinks, loadPageContent, type BacklinkItem } from "@/server/services/blocks";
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
  let content: VersionedPageDocument;
  let backlinks: BacklinkItem[];
  try {
    [page, content, backlinks] = await Promise.all([
      getPage(wsParsed.data, pageParsed.data),
      loadPageContent(wsParsed.data, pageParsed.data),
      getPageBacklinks(wsParsed.data, pageParsed.data),
    ]);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  return (
    <PageEditorShell
      key={page.id}
      initialPage={page}
      initialContent={content}
      initialBacklinks={backlinks}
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
