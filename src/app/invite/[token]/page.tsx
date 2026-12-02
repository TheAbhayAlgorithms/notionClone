import * as React from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AcceptInviteCard } from "@/components/workspace/accept-invite-card";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/lib/db";
import { auth } from "@/server/auth";

async function InviteLoader({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;

  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    redirect(`/sign-in?callbackUrl=/invite/${encodeURIComponent(token)}`);
  }

  const invite = await db.workspaceInvite.findUnique({
    where: { token },
    include: {
      workspace: {
        select: { id: true, name: true, icon: true },
      },
    },
  });

  if (!invite || invite.acceptedAt || invite.expiresAt <= new Date()) {
    return (
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <CardTitle>Invite unavailable</CardTitle>
          <CardDescription>
            This invitation link is invalid, expired, or has already been accepted.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <AcceptInviteCard
      token={token}
      workspaceName={invite.workspace.name}
      workspaceIcon={invite.workspace.icon}
      role={invite.role}
      invitedEmail={invite.email}
      currentUserEmail={session.user.email}
    />
  );
}

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <React.Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
        <InviteLoader params={params} />
      </React.Suspense>
    </div>
  );
}
