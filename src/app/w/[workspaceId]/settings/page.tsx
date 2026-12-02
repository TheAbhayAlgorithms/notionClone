import * as React from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SettingsPanels } from "@/components/workspace/settings-panels";
import { auth } from "@/server/auth";
import { getWorkspaceForMember } from "@/server/services/workspaces";

async function SettingsContent({ params }: { params: Promise<{ workspaceId: string }> }) {
  await connection();
  const { workspaceId } = await params;
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    redirect(`/sign-in?callbackUrl=/w/${workspaceId}/settings`);
  }

  const workspace = await getWorkspaceForMember(workspaceId);

  return (
    <SettingsPanels
      user={{
        id: session.user.id,
        name: session.user.name ?? null,
        email: session.user.email,
        avatarUrl: session.user.avatarUrl ?? session.user.image ?? null,
      }}
      workspace={workspace}
    />
  );
}

export default function WorkspaceSettingsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <React.Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
      <SettingsContent params={params} />
    </React.Suspense>
  );
}
