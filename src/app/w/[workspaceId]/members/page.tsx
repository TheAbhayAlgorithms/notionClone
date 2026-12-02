import * as React from "react";
import { connection } from "next/server";
import { MembersManager } from "@/components/workspace/members-manager";
import { requireMember } from "@/server/permissions";
import { listMembersAndInvites } from "@/server/services/members";

async function MembersContent({ params }: { params: Promise<{ workspaceId: string }> }) {
  await connection();
  const { workspaceId } = await params;
  const actor = await requireMember(workspaceId, "guest");
  const { members, invites } = await listMembersAndInvites(workspaceId);

  return (
    <MembersManager
      workspaceId={workspaceId}
      currentUserId={actor.userId}
      currentUserRole={actor.role}
      initialMembers={members}
      initialInvites={invites.map((invite) => ({
        id: invite.id,
        email: invite.email,
        role: invite.role,
        token: invite.token,
        expiresAt: invite.expiresAt.toISOString(),
      }))}
    />
  );
}

export default function WorkspaceMembersPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <React.Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
      <MembersContent params={params} />
    </React.Suspense>
  );
}
