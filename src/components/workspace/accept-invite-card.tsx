"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface AcceptInviteCardProps {
  token: string;
  workspaceName: string;
  workspaceIcon: string | null;
  role: string;
  invitedEmail: string;
  currentUserEmail: string;
}

export function AcceptInviteCard({
  token,
  workspaceName,
  workspaceIcon,
  role,
  invitedEmail,
  currentUserEmail,
}: AcceptInviteCardProps) {
  const router = useRouter();
  const [accepting, setAccepting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const emailMatches = invitedEmail.toLowerCase() === currentUserEmail.toLowerCase();

  async function handleAccept() {
    setAccepting(true);
    setError(null);
    try {
      const res = await fetch("/api/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      const data = (await res.json()) as { workspaceId?: string; error?: string };
      if (!res.ok || !data.workspaceId) {
        throw new Error(data.error ?? "Failed to accept invite");
      }

      router.push(`/w/${data.workspaceId}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to accept invite");
      setAccepting(false);
    }
  }

  return (
    <Card className="w-full max-w-sm" data-testid="accept-invite-card">
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 text-3xl">{workspaceIcon ?? "📝"}</div>
        <CardTitle>Join {workspaceName}</CardTitle>
        <CardDescription>
          You have been invited as a <strong className="capitalize">{role}</strong> ({invitedEmail}
          ).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!emailMatches && (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">
            You are signed in as <strong>{currentUserEmail}</strong>, but this invite is for{" "}
            <strong>{invitedEmail}</strong>.
          </p>
        )}
        {error && <p className="text-sm text-red-500">{error}</p>}
        <Button
          type="button"
          className="w-full"
          disabled={accepting || !emailMatches}
          onClick={handleAccept}
          data-testid="accept-invite-button"
        >
          {accepting && <Loader2 className="h-4 w-4 animate-spin" />}
          Accept Invite
        </Button>
      </CardContent>
    </Card>
  );
}
