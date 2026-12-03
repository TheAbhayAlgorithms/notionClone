import * as React from "react";
import { connection } from "next/server";
import { TemplateGallery } from "@/components/templates/template-gallery";
import { requireMember } from "@/server/permissions";
import { listTemplates } from "@/server/services/templates";

async function TemplatesContent({ params }: { params: Promise<{ workspaceId: string }> }) {
  await connection();
  const { workspaceId } = await params;
  await requireMember(workspaceId, "guest");
  const templates = await listTemplates(workspaceId);

  return <TemplateGallery workspaceId={workspaceId} initialTemplates={templates} />;
}

export default function WorkspaceTemplatesPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <React.Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
      <TemplatesContent params={params} />
    </React.Suspense>
  );
}
