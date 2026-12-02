import * as React from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Settings, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getWorkspaceForMember } from "@/server/services/workspaces";

async function WorkspaceOverviewContent({ params }: { params: Promise<{ workspaceId: string }> }) {
  await connection();
  const { workspaceId } = await params;
  const workspace = await getWorkspaceForMember(workspaceId);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-1">
        <h1
          className="flex items-center gap-2 text-3xl font-bold tracking-tight"
          data-testid="workspace-heading"
        >
          <span>{workspace.icon ?? "📝"}</span>
          <span>{workspace.name}</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          Your role:{" "}
          <span className="capitalize font-medium text-foreground">{workspace.role}</span>. Pages
          and the block editor will arrive in Modules M3 & M4.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href={`/w/${workspace.id}/members`} className="block">
          <Card className="transition-colors hover:bg-accent/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4" />
                Members & Invites
              </CardTitle>
              <CardDescription>
                Invite teammates by email and manage workspace roles.
              </CardDescription>
            </CardHeader>
            <CardContent />
          </Card>
        </Link>

        <Link href={`/w/${workspace.id}/settings`} className="block">
          <Card className="transition-colors hover:bg-accent/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Settings className="h-4 w-4" />
                Settings
              </CardTitle>
              <CardDescription>
                Update your profile, avatar, and workspace configuration.
              </CardDescription>
            </CardHeader>
            <CardContent />
          </Card>
        </Link>
      </div>
    </div>
  );
}

export default function WorkspaceOverviewPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <React.Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
      <WorkspaceOverviewContent params={params} />
    </React.Suspense>
  );
}
