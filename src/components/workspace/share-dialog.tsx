"use client";

import * as React from "react";
import { Check, Copy, Globe, Lock, Shield, Trash2, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PageSharingStateDTO } from "@/server/services/sharing";

interface ShareDialogProps {
  workspaceId: string;
  pageId: string;
  open: boolean;
  onClose: () => void;
}

type LevelOption = "full" | "edit" | "comment" | "view";

export function ShareDialog({ workspaceId, pageId, open, onClose }: ShareDialogProps) {
  const [state, setState] = React.useState<PageSharingStateDTO | null>(null);
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteLevel, setInviteLevel] = React.useState<LevelOption>("view");
  const [copied, setCopied] = React.useState(false);
  const [copiedWeb, setCopiedWeb] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/share`).then(async (res) => {
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { state: PageSharingStateDTO };
      if (!cancelled) setState(data.state);
    });
    return () => {
      cancelled = true;
    };
  }, [open, workspaceId, pageId]);

  if (!open) return null;

  const canManage = state?.effectiveLevel === "full";

  async function patchShare(payload: Record<string, unknown>) {
    setErrorMsg(null);
    const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/share`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(data.error ?? "Permission denied");
      return;
    }
    const data = (await res.json()) as { state: PageSharingStateDTO };
    setState(data.state);
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    const email = inviteEmail.trim();
    if (!email) return;
    setErrorMsg(null);
    const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, level: inviteLevel }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(data.error ?? "Failed to invite");
      return;
    }
    const data = (await res.json()) as { state: PageSharingStateDTO };
    setState(data.state);
    setInviteEmail("");
  }

  async function handleRemoveUser(userId: string) {
    setErrorMsg(null);
    const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/share`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { state: PageSharingStateDTO };
      setState(data.state);
    }
  }

  function handleCopyPageLink() {
    const url = `${window.location.origin}/w/${workspaceId}/${pageId}`;
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function handleCopyWebLink(token: string) {
    const url = `${window.location.origin}/share/${token}`;
    void navigator.clipboard?.writeText(url);
    setCopiedWeb(true);
    window.setTimeout(() => setCopiedWeb(false), 1500);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      data-testid="share-dialog-backdrop"
    >
      <div
        role="dialog"
        aria-label="Share page"
        data-testid="share-dialog"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl border border-border bg-background p-4 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-border pb-2.5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">Share page</h2>
            {state?.inherited && !state.isRestricted && (
              <span
                data-testid="share-inherited-badge"
                className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
              >
                Inherited
              </span>
            )}
            {state?.isRestricted && (
              <span
                data-testid="share-restricted-badge"
                className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300"
              >
                <Lock className="h-2.5 w-2.5" />
                Restricted
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyPageLink}
              data-testid="share-copy-link"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy link"}
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share dialog"
              className="rounded p-1 text-muted-foreground hover:bg-accent"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {errorMsg && <p className="text-xs text-red-500">{errorMsg}</p>}

        {/* Restrict Access Toggle */}
        {state && (
          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
            <div className="flex items-center gap-2 text-xs">
              <Shield className="h-4 w-4 text-muted-foreground" />
              <div>
                <div className="font-medium">Restrict access</div>
                <div className="text-[11px] text-muted-foreground">
                  Only people explicitly listed below can access this page.
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="Restrict access"
              checked={state.isRestricted}
              disabled={!canManage}
              onChange={(e) => void patchShare({ isRestricted: e.target.checked })}
              data-testid="share-restrict-toggle"
              className="h-4 w-4 cursor-pointer accent-foreground"
            />
          </div>
        )}

        {/* Invite by Email */}
        {canManage && (
          <form onSubmit={handleInvite} className="flex items-center gap-1.5">
            <Input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Invite by email..."
              required
              className="h-8 flex-1 text-xs"
              data-testid="share-invite-email"
            />
            <select
              aria-label="Permission level"
              value={inviteLevel}
              onChange={(e) => setInviteLevel(e.target.value as LevelOption)}
              data-testid="share-invite-level"
              className="h-8 rounded border border-border bg-background px-2 text-xs"
            >
              <option value="full">Full access</option>
              <option value="edit">Can edit</option>
              <option value="comment">Can comment</option>
              <option value="view">Can view</option>
            </select>
            <Button type="submit" size="sm" data-testid="share-invite-submit">
              <UserPlus className="h-3.5 w-3.5" />
              Invite
            </Button>
          </form>
        )}

        {/* Explicit Permissions List */}
        {state && state.permissions.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-muted-foreground">People with access</div>
            {state.permissions.map((p) => (
              <div
                key={p.userId}
                data-testid={`share-perm-row-${p.email}`}
                className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5 text-xs"
              >
                <div className="truncate">
                  <div className="font-medium truncate">{p.name ?? p.email}</div>
                  {p.name && (
                    <div className="text-[11px] text-muted-foreground truncate">{p.email}</div>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label={`Access level for ${p.email}`}
                    value={p.level}
                    disabled={!canManage}
                    onChange={(e) =>
                      void fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/share`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ email: p.email, level: e.target.value }),
                      }).then(async (res) => {
                        if (res.ok) {
                          const data = (await res.json()) as { state: PageSharingStateDTO };
                          setState(data.state);
                        }
                      })
                    }
                    className="h-7 rounded border border-border bg-background px-1.5 text-xs"
                  >
                    <option value="full">Full access</option>
                    <option value="edit">Can edit</option>
                    <option value="comment">Can comment</option>
                    <option value="view">Can view</option>
                  </select>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveUser(p.userId)}
                      aria-label={`Remove ${p.email}`}
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Share to Web */}
        {state && (
          <div className="space-y-2.5 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs">
                <Globe className="h-4 w-4 text-muted-foreground" />
                <div>
                  <div className="font-medium">Share to web</div>
                  <div className="text-[11px] text-muted-foreground">
                    Anyone with the link can view without signing in.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Share to web"
                checked={Boolean(state.shareLink?.isActive)}
                disabled={!canManage}
                onChange={(e) => void patchShare({ shareLink: { isActive: e.target.checked } })}
                data-testid="share-web-toggle"
                className="h-4 w-4 cursor-pointer accent-foreground"
              />
            </div>

            {state.shareLink?.isActive && (
              <div className="space-y-2 border-t border-border pt-2">
                <div className="flex items-center gap-1.5">
                  <Input
                    readOnly
                    value={`/share/${state.shareLink.token}`}
                    data-testid="share-web-url"
                    className="h-7 flex-1 font-mono text-[11px]"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleCopyWebLink(state.shareLink!.token)}
                    data-testid="share-web-copy"
                  >
                    {copiedWeb ? "Copied" : "Copy"}
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.shareLink.allowDuplicate}
                      disabled={!canManage}
                      onChange={(e) =>
                        void patchShare({ shareLink: { allowDuplicate: e.target.checked } })
                      }
                      data-testid="share-allow-duplicate"
                    />
                    <span>Allow duplicate as template</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.shareLink.allowSearchIndex}
                      disabled={!canManage}
                      onChange={(e) =>
                        void patchShare({ shareLink: { allowSearchIndex: e.target.checked } })
                      }
                      data-testid="share-allow-search-index"
                    />
                    <span>Search engine indexing</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Recent Audit Log */}
        {state && state.auditLogs.length > 0 && (
          <div className="space-y-1 border-t border-border pt-2">
            <div className="text-[11px] font-medium text-muted-foreground">
              Permission audit log
            </div>
            <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-muted-foreground">
              {state.auditLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {log.action.replace(/_/g, " ")}
                    {log.targetEmail ? ` · ${log.targetEmail}` : ""}
                  </span>
                  <span className="shrink-0">{new Date(log.createdAt).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
