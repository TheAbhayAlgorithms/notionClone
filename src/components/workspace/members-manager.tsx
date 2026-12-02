"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, Trash2, UserPlus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

export interface MemberView {
  userId: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  role: "owner" | "admin" | "member" | "guest";
}

export interface InviteView {
  id: string;
  email: string;
  role: "owner" | "admin" | "member" | "guest";
  token: string;
  expiresAt: string;
}

interface MembersManagerProps {
  workspaceId: string;
  currentUserId: string;
  currentUserRole: "owner" | "admin" | "member" | "guest";
  initialMembers: MemberView[];
  initialInvites: InviteView[];
}

export function MembersManager({
  workspaceId,
  currentUserId,
  currentUserRole,
  initialMembers,
  initialInvites,
}: MembersManagerProps) {
  const router = useRouter();
  const [members, setMembers] = React.useState<MemberView[]>(initialMembers);
  const [invites, setInvites] = React.useState<InviteView[]>(initialInvites);
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<"admin" | "member" | "guest">("member");
  const [inviting, setInviting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [copiedToken, setCopiedToken] = React.useState<string | null>(null);

  const canManage = currentUserRole === "owner" || currentUserRole === "admin";

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    const email = inviteEmail.trim();
    if (!email) return;

    setInviting(true);
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/invites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role: inviteRole }),
      });

      const data = (await res.json()) as { invite?: InviteView; error?: string };
      if (!res.ok || !data.invite) {
        throw new Error(data.error ?? "Failed to send invite");
      }

      setInvites((prev) => [data.invite!, ...prev]);
      setInviteEmail("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send invite");
    } finally {
      setInviting(false);
    }
  }

  async function handleRoleChange(userId: string, role: "owner" | "admin" | "member" | "guest") {
    setError(null);
    const previous = members;
    setMembers((prev) => prev.map((m) => (m.userId === userId ? { ...m, role } : m)));

    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/members/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Failed to update role");
      }
      router.refresh();
    } catch (err) {
      setMembers(previous);
      setError(err instanceof Error ? err.message : "Failed to update role");
    }
  }

  async function handleRemoveMember(userId: string) {
    setError(null);
    const previous = members;
    setMembers((prev) => prev.filter((m) => m.userId !== userId));

    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/members/${userId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Failed to remove member");
      }
      router.refresh();
    } catch (err) {
      setMembers(previous);
      setError(err instanceof Error ? err.message : "Failed to remove member");
    }
  }

  async function copyInviteLink(token: string) {
    const url = `${window.location.origin}/invite/${token}`;
    await navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Members</h1>
        <p className="text-sm text-muted-foreground">
          Manage workspace members, roles, and pending email invitations.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400"
        >
          {error}
        </div>
      )}

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Invite a member</CardTitle>
            <CardDescription>
              Create a pending invitation link for an email address.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleInvite} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="invite-email">Email</Label>
                <Input
                  id="invite-email"
                  type="email"
                  placeholder="teammate@example.com"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  data-testid="invite-email-input"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-role">Role</Label>
                <Select
                  id="invite-role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as "admin" | "member" | "guest")}
                  data-testid="invite-role-select"
                >
                  <option value="admin">Admin</option>
                  <option value="member">Member</option>
                  <option value="guest">Guest</option>
                </Select>
              </div>
              <Button type="submit" disabled={inviting} data-testid="invite-submit-button">
                {inviting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                Send invite
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Workspace members ({members.length})</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {members.map((member) => {
            const isSelf = member.userId === currentUserId;
            const canEditTarget =
              canManage && (currentUserRole === "owner" || member.role !== "owner");

            return (
              <div
                key={member.userId}
                data-testid={`member-row-${member.email}`}
                className="flex flex-col justify-between gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-3">
                  <Avatar src={member.avatarUrl} fallback={member.name ?? member.email} />
                  <div>
                    <p className="text-sm font-medium">
                      {member.name ?? member.email}
                      {isSelf && (
                        <span className="ml-1.5 text-xs text-muted-foreground">(you)</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">{member.email}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {canEditTarget ? (
                    <Select
                      aria-label={`Role for ${member.email}`}
                      value={member.role}
                      onChange={(e) =>
                        handleRoleChange(
                          member.userId,
                          e.target.value as "owner" | "admin" | "member" | "guest"
                        )
                      }
                      data-testid={`member-role-select-${member.email}`}
                    >
                      {currentUserRole === "owner" && <option value="owner">Owner</option>}
                      <option value="admin">Admin</option>
                      <option value="member">Member</option>
                      <option value="guest">Guest</option>
                    </Select>
                  ) : (
                    <span className="rounded-md border border-border px-2.5 py-1 text-xs capitalize text-muted-foreground">
                      {member.role}
                    </span>
                  )}

                  {canEditTarget && !isSelf && (
                    <Button
                      variant="ghost"
                      size="icon"
                      type="button"
                      aria-label={`Remove ${member.email}`}
                      data-testid={`remove-member-${member.email}`}
                      onClick={() => handleRemoveMember(member.userId)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-red-500" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {invites.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pending invites ({invites.length})</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {invites.map((invite) => (
              <div
                key={invite.id}
                data-testid={`pending-invite-${invite.email}`}
                className="flex flex-col justify-between gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-medium">{invite.email}</p>
                  <p className="text-xs capitalize text-muted-foreground">Role: {invite.role}</p>
                </div>
                <div className="flex items-center gap-2">
                  <code
                    className="rounded bg-muted px-2 py-1 text-xs"
                    data-testid={`invite-link-${invite.email}`}
                  >
                    /invite/{invite.token}
                  </code>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    onClick={() => copyInviteLink(invite.token)}
                  >
                    {copiedToken === invite.token ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy link
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
