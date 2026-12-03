"use client";

import * as React from "react";
import {
  Activity,
  BellPlus,
  CheckCircle2,
  MessageSquare,
  RotateCcw,
  Send,
  Share2,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CommentDTO, PageActivityDTO } from "@/server/services/comments";
import type { QuickFindMember } from "@/server/services/quick-find";

interface CommentsPanelProps {
  workspaceId: string;
  pageId: string;
  initialQuotedText?: string | null;
  onClearQuotedText?: () => void;
}

export function CommentsPanel({
  workspaceId,
  pageId,
  initialQuotedText,
  onClearQuotedText,
}: CommentsPanelProps) {
  const [tab, setTab] = React.useState<"comments" | "updates">("comments");
  const [comments, setComments] = React.useState<CommentDTO[]>([]);
  const [activities, setActivities] = React.useState<PageActivityDTO[]>([]);
  const [members, setMembers] = React.useState<QuickFindMember[]>([]);
  const [newText, setNewText] = React.useState("");
  const [selectedMentionIds, setSelectedMentionIds] = React.useState<string[]>([]);
  const [replyTargetId, setReplyTargetId] = React.useState<string | null>(null);
  const [replyText, setReplyText] = React.useState("");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingText, setEditingText] = React.useState("");
  const [lacksAccessUsers, setLacksAccessUsers] = React.useState<
    Array<{ id: string; name: string | null; email: string }>
  >([]);
  const [reminderOpen, setReminderOpen] = React.useState(false);
  const [remindAt, setRemindAt] = React.useState("");
  const [reminderMsg, setReminderMsg] = React.useState("");

  const loadAll = React.useCallback(async () => {
    const [cRes, aRes, qRes] = await Promise.all([
      fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/comments`),
      fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/activity`),
      fetch(`/api/workspaces/${workspaceId}/quick-find`),
    ]);
    if (cRes.ok) {
      const cData = (await cRes.json()) as { comments: CommentDTO[] };
      setComments(cData.comments);
    }
    if (aRes.ok) {
      const aData = (await aRes.json()) as { activities: PageActivityDTO[] };
      setActivities(aData.activities);
    }
    if (qRes.ok) {
      const qData = (await qRes.json()) as { members: QuickFindMember[] };
      setMembers(qData.members);
    }
  }, [workspaceId, pageId]);

  React.useEffect(() => {
    let cancelled = false;
    void Promise.all([
      fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/comments`),
      fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/activity`),
      fetch(`/api/workspaces/${workspaceId}/quick-find`),
    ]).then(async ([cRes, aRes, qRes]) => {
      if (cancelled) return;
      if (cRes.ok) {
        const cData = (await cRes.json()) as { comments: CommentDTO[] };
        if (!cancelled) setComments(cData.comments);
      }
      if (aRes.ok) {
        const aData = (await aRes.json()) as { activities: PageActivityDTO[] };
        if (!cancelled) setActivities(aData.activities);
      }
      if (qRes.ok) {
        const qData = (await qRes.json()) as { members: QuickFindMember[] };
        if (!cancelled) setMembers(qData.members);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, pageId]);

  async function handleCreateComment(e: React.FormEvent) {
    e.preventDefault();
    const text = newText.trim();
    if (!text) return;
    const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        quotedText: initialQuotedText ?? null,
        mentionedUserIds: selectedMentionIds,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        lacksAccessUsers?: Array<{ id: string; name: string | null; email: string }>;
      };
      setLacksAccessUsers(data.lacksAccessUsers ?? []);
      setNewText("");
      setSelectedMentionIds([]);
      onClearQuotedText?.();
      await loadAll();
    }
  }

  async function handleReplySubmit(e: React.FormEvent, parentId: string) {
    e.preventDefault();
    const text = replyText.trim();
    if (!text) return;
    const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ parentCommentId: parentId, text }),
    });
    if (res.ok) {
      setReplyTargetId(null);
      setReplyText("");
      await loadAll();
    }
  }

  async function handleResolveToggle(commentId: string, resolved: boolean) {
    const res = await fetch(
      `/api/workspaces/${workspaceId}/pages/${pageId}/comments/${commentId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolved }),
      }
    );
    if (res.ok) await loadAll();
  }

  async function handleSaveEdit(commentId: string) {
    const text = editingText.trim();
    if (!text) return;
    const res = await fetch(
      `/api/workspaces/${workspaceId}/pages/${pageId}/comments/${commentId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      }
    );
    if (res.ok) {
      setEditingId(null);
      setEditingText("");
      await loadAll();
    }
  }

  async function handleDelete(commentId: string) {
    const res = await fetch(
      `/api/workspaces/${workspaceId}/pages/${pageId}/comments/${commentId}`,
      { method: "DELETE" }
    );
    if (res.ok) await loadAll();
  }

  async function handleGrantMentionAccess(email: string, userId: string) {
    const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, level: "comment" }),
    });
    if (res.ok) {
      setLacksAccessUsers((prev) => prev.filter((u) => u.id !== userId));
    }
  }

  async function handleCreateReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!remindAt || !reminderMsg.trim()) return;
    const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/reminders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ remindAt: new Date(remindAt).toISOString(), message: reminderMsg }),
    });
    if (res.ok) {
      setReminderOpen(false);
      setRemindAt("");
      setReminderMsg("");
    }
  }

  return (
    <section data-testid="comments-panel" className="border-t border-border pt-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant={tab === "comments" ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab("comments")}
            data-testid="comments-tab-button"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Comments ({comments.length})
          </Button>
          <Button
            type="button"
            variant={tab === "updates" ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab("updates")}
            data-testid="updates-tab-button"
          >
            <Activity className="h-3.5 w-3.5" />
            Updates ({activities.length})
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setReminderOpen((v) => !v)}
          data-testid="toggle-reminder-button"
        >
          <BellPlus className="h-3.5 w-3.5" />
          Remind me
        </Button>
      </div>

      {reminderOpen && (
        <form
          onSubmit={handleCreateReminder}
          data-testid="reminder-form"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/20 p-2.5"
        >
          <Input
            type="datetime-local"
            value={remindAt}
            onChange={(e) => setRemindAt(e.target.value)}
            required
            className="h-7 w-48 text-xs"
            data-testid="reminder-datetime-input"
          />
          <Input
            value={reminderMsg}
            onChange={(e) => setReminderMsg(e.target.value)}
            placeholder="Reminder note..."
            required
            className="h-7 flex-1 text-xs"
            data-testid="reminder-message-input"
          />
          <Button type="submit" size="sm" data-testid="reminder-submit-button">
            Set reminder
          </Button>
        </form>
      )}

      {tab === "updates" ? (
        <div className="space-y-2" data-testid="page-activity-feed">
          {activities.length === 0 ? (
            <p className="text-xs text-muted-foreground">No recent updates on this page.</p>
          ) : (
            activities.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 rounded border border-border px-3 py-2 text-xs"
              >
                <span>{a.summary}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {new Date(a.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {lacksAccessUsers.length > 0 && (
            <div
              data-testid="mention-lacks-access-banner"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs"
            >
              <span>
                Mentioned user(s) don&apos;t have access to this page:{" "}
                {lacksAccessUsers.map((u) => u.name ?? u.email).join(", ")}
              </span>
              <div className="flex gap-1.5">
                {lacksAccessUsers.map((u) => (
                  <Button
                    key={u.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleGrantMentionAccess(u.email, u.id)}
                    data-testid={`share-with-mentioned-${u.email}`}
                  >
                    <Share2 className="h-3 w-3" />
                    Share with {u.name ?? u.email}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* New Comment Form */}
          <form onSubmit={handleCreateComment} className="space-y-2">
            {initialQuotedText && (
              <div
                data-testid="comment-quoted-preview"
                className="flex items-center justify-between rounded border-l-2 border-amber-400 bg-amber-500/10 px-2.5 py-1 text-xs italic"
              >
                <span className="truncate">&ldquo;{initialQuotedText}&rdquo;</span>
                <button
                  type="button"
                  onClick={onClearQuotedText}
                  className="text-[11px] text-muted-foreground hover:text-foreground"
                >
                  Clear
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <Input
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                placeholder="Add a comment... (use @ below to mention someone)"
                className="h-8 flex-1 text-xs"
                data-testid="new-comment-input"
              />
              <Button type="submit" size="sm" data-testid="submit-comment-button">
                <Send className="h-3.5 w-3.5" />
                Comment
              </Button>
            </div>

            {members.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <span className="text-muted-foreground">Mention:</span>
                {members.map((m) => {
                  const selected = selectedMentionIds.includes(m.userId);
                  return (
                    <button
                      key={m.userId}
                      type="button"
                      data-testid={`comment-mention-member-${m.email}`}
                      onClick={() => {
                        if (selected) {
                          setSelectedMentionIds((prev) => prev.filter((id) => id !== m.userId));
                        } else {
                          setSelectedMentionIds((prev) => [...prev, m.userId]);
                          setNewText((prev) => `${prev ? `${prev} ` : ""}@${m.name ?? m.email} `);
                        }
                      }}
                      className={`rounded border px-1.5 py-0.5 cursor-pointer ${
                        selected
                          ? "border-primary bg-primary/10 font-medium"
                          : "border-border text-muted-foreground hover:bg-accent"
                      }`}
                    >
                      @{m.name ?? m.email}
                    </button>
                  );
                })}
              </div>
            )}
          </form>

          {/* Comment Threads */}
          <div className="space-y-3">
            {comments.map((c) => (
              <div
                key={c.id}
                data-testid={`comment-thread-${c.id}`}
                className={`rounded-lg border p-3 space-y-2 ${
                  c.resolved
                    ? "border-border/60 bg-muted/20 opacity-75"
                    : "border-border bg-background"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{c.authorName}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                    {c.resolved && (
                      <span
                        data-testid={`comment-resolved-badge-${c.id}`}
                        className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                      >
                        Resolved
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleResolveToggle(c.id, !c.resolved)}
                      data-testid={`resolve-comment-${c.id}`}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                    >
                      {c.resolved ? (
                        <>
                          <RotateCcw className="h-3 w-3" />
                          Reopen
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          Resolve
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(c.id);
                        setEditingText(c.text);
                      }}
                      className="rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(c.id)}
                      aria-label="Delete comment"
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {c.quotedText && (
                  <div className="border-l-2 border-amber-400 pl-2 text-xs italic text-muted-foreground">
                    &ldquo;{c.quotedText}&rdquo;
                  </div>
                )}

                {editingId === c.id ? (
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      className="h-7 flex-1 text-xs"
                    />
                    <Button type="button" size="sm" onClick={() => void handleSaveEdit(c.id)}>
                      Save
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <p className="text-xs whitespace-pre-wrap">{c.text}</p>
                )}

                {/* Replies */}
                {c.replies.length > 0 && (
                  <div className="ml-4 space-y-2 border-l border-border pl-3">
                    {c.replies.map((r) => (
                      <div key={r.id} data-testid={`comment-reply-${r.id}`} className="space-y-0.5">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="font-semibold">{r.authorName}</span>
                          <span className="text-muted-foreground">
                            {new Date(r.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs">{r.text}</p>
                      </div>
                    ))}
                  </div>
                )}

                {replyTargetId === c.id ? (
                  <form
                    onSubmit={(e) => void handleReplySubmit(e, c.id)}
                    className="ml-4 flex items-center gap-1.5"
                  >
                    <Input
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a reply..."
                      className="h-7 flex-1 text-xs"
                      autoFocus
                      data-testid={`reply-input-${c.id}`}
                    />
                    <Button type="submit" size="sm" data-testid={`reply-submit-${c.id}`}>
                      Reply
                    </Button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setReplyTargetId(c.id)}
                    data-testid={`reply-button-${c.id}`}
                    className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Reply
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
