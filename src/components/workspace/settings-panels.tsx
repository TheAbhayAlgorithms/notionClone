"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2, Upload } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { IntegrationsPanel } from "@/components/workspace/integrations-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SettingsPanelsProps {
  user: {
    id: string;
    name: string | null;
    email: string;
    avatarUrl: string | null;
  };
  workspace: {
    id: string;
    name: string;
    icon: string | null;
    role: "owner" | "admin" | "member" | "guest";
  };
}

export function SettingsPanels({ user, workspace }: SettingsPanelsProps) {
  const router = useRouter();
  const [profileName, setProfileName] = React.useState(user.name ?? "");
  const [avatarUrl, setAvatarUrl] = React.useState<string | null>(user.avatarUrl);
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [profileMsg, setProfileMsg] = React.useState<string | null>(null);

  const [wsName, setWsName] = React.useState(workspace.name);
  const [wsIcon, setWsIcon] = React.useState(workspace.icon ?? "📝");
  const [savingWs, setSavingWs] = React.useState(false);
  const [deletingWs, setDeletingWs] = React.useState(false);
  const [aiEnabled, setAiEnabled] = React.useState(true);
  const [wsMsg, setWsMsg] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    void fetch(`/api/workspaces/${workspace.id}/ai/settings`).then(async (res) => {
      if (!res.ok || cancelled) return;
      const d = (await res.json()) as { aiEnabled?: boolean };
      if (!cancelled && typeof d.aiEnabled === "boolean") {
        setAiEnabled(d.aiEnabled);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [workspace.id]);

  const canEditWorkspace = workspace.role === "owner" || workspace.role === "admin";
  const isOwner = workspace.role === "owner";

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    setProfileMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: profileName }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to update profile");
      }
      setProfileMsg("Profile updated.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAvatar(true);
    setError(null);
    setProfileMsg(null);
    try {
      const formData = new FormData();
      formData.append("avatar", file);
      const res = await fetch("/api/profile", {
        method: "PATCH",
        body: formData,
      });
      const data = (await res.json()) as { avatarUrl?: string; error?: string };
      if (!res.ok || !data.avatarUrl) {
        throw new Error(data.error ?? "Failed to upload avatar");
      }
      setAvatarUrl(data.avatarUrl);
      setProfileMsg("Avatar uploaded.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload avatar");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveWorkspace(e: React.FormEvent) {
    e.preventDefault();
    setSavingWs(true);
    setError(null);
    setWsMsg(null);
    try {
      const res = await fetch(`/api/workspaces/${workspace.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: wsName, icon: wsIcon }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to update workspace");
      }
      setWsMsg("Workspace updated.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update workspace");
    } finally {
      setSavingWs(false);
    }
  }

  async function handleDeleteWorkspace() {
    setDeletingWs(true);
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${workspace.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Failed to delete workspace");
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete workspace");
      setDeletingWs(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Manage your account profile and workspace preferences.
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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Profile</CardTitle>
          <CardDescription>Signed in as {user.email}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar
              src={avatarUrl}
              fallback={profileName || user.email}
              className="h-14 w-14 text-base"
            />
            <div>
              <Label
                htmlFor="avatar-upload"
                className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-xs font-medium hover:bg-accent"
              >
                {uploadingAvatar ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Upload avatar
              </Label>
              <input
                id="avatar-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={handleAvatarChange}
                disabled={uploadingAvatar}
                data-testid="avatar-upload-input"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                PNG, JPEG, WebP, or GIF up to 2 MB.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="profile-name">Display name</Label>
              <Input
                id="profile-name"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Your name"
                required
                data-testid="profile-name-input"
              />
            </div>
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={savingProfile} data-testid="save-profile-button">
                {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                Save profile
              </Button>
              {profileMsg && <span className="text-xs text-muted-foreground">{profileMsg}</span>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Workspace</CardTitle>
          <CardDescription>
            {canEditWorkspace
              ? "Rename your workspace or change its icon."
              : "Only admins and owners can modify workspace settings."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleSaveWorkspace} className="space-y-3">
            <div className="flex gap-3">
              <div className="w-20 space-y-1.5">
                <Label htmlFor="ws-icon">Icon</Label>
                <Input
                  id="ws-icon"
                  value={wsIcon}
                  onChange={(e) => setWsIcon(e.target.value)}
                  maxLength={4}
                  disabled={!canEditWorkspace}
                  className="text-center"
                />
              </div>
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="ws-name">Workspace name</Label>
                <Input
                  id="ws-name"
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  required
                  disabled={!canEditWorkspace}
                  data-testid="settings-workspace-name-input"
                />
              </div>
            </div>
            {canEditWorkspace && (
              <div className="flex items-center gap-3">
                <Button type="submit" disabled={savingWs} data-testid="save-workspace-button">
                  {savingWs && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save workspace
                </Button>
                {wsMsg && <span className="text-xs text-muted-foreground">{wsMsg}</span>}
              </div>
            )}
          </form>

          {isOwner && (
            <div className="border-t border-border pt-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-medium text-red-600 dark:text-red-400">
                    Delete workspace
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Permanently deletes this workspace and all memberships. Owner only.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={deletingWs}
                  onClick={handleDeleteWorkspace}
                  data-testid="delete-workspace-button"
                  className="border-red-500/40 text-red-600 hover:bg-red-500/10 dark:text-red-400"
                >
                  {deletingWs ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Delete workspace
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <IntegrationsPanel workspaceId={workspace.id} canManage={canEditWorkspace} />

      {canEditWorkspace && (
        <Card data-testid="ai-settings-card">
          <CardHeader>
            <CardTitle>AI Features</CardTitle>
            <CardDescription>
              Enable or disable AI writing, autofill, and workspace Q&amp;A for this workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <span className="text-sm">
              Workspace AI is currently <strong>{aiEnabled ? "enabled" : "disabled"}</strong>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="ai-enabled-toggle"
              onClick={async () => {
                const next = !aiEnabled;
                const res = await fetch(`/api/workspaces/${workspace.id}/ai/settings`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ aiEnabled: next }),
                });
                if (res.ok) {
                  setAiEnabled(next);
                }
              }}
            >
              {aiEnabled ? "Disable AI" : "Enable AI"}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
