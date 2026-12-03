"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, Bell, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { NotificationDTO } from "@/server/services/notifications";

export function NotificationsInbox() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [filter, setFilter] = React.useState<"unread" | "all" | "mentions">("all");
  const [notifications, setNotifications] = React.useState<NotificationDTO[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);

  const fetchNotifications = React.useCallback(async (f: "unread" | "all" | "mentions") => {
    const res = await fetch(`/api/notifications?filter=${f}`);
    if (!res.ok) return;
    const data = (await res.json()) as {
      notifications: NotificationDTO[];
      unreadCount: number;
    };
    setNotifications(data.notifications);
    setUnreadCount(data.unreadCount);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void fetch(`/api/notifications?filter=${filter}`).then(async (res) => {
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as {
        notifications: NotificationDTO[];
        unreadCount: number;
      };
      if (!cancelled) {
        setNotifications(data.notifications);
        setUnreadCount(data.unreadCount);
      }
    });

    let es: EventSource | null = null;
    if (typeof EventSource !== "undefined") {
      es = new EventSource("/api/notifications/events");
      es.onmessage = () => {
        void fetchNotifications(filter);
      };
    }

    return () => {
      cancelled = true;
      es?.close();
    };
  }, [filter, fetchNotifications]);

  async function markNotification(id: string, patch: { read?: boolean; archived?: boolean }) {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      await fetchNotifications(filter);
    }
  }

  return (
    <div className="relative">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Notifications inbox"
        onClick={() => setOpen((v) => !v)}
        data-testid="notifications-inbox-button"
        className="relative"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notifications-unread-badge"
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white"
          >
            {unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div
          data-testid="notifications-inbox-popover"
          className="absolute right-0 top-full z-50 mt-1 w-80 rounded-xl border border-border bg-background p-3 shadow-2xl space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Inbox</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-muted-foreground hover:bg-accent"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex gap-1 border-b border-border pb-2">
            {(["all", "unread", "mentions"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                data-testid={`inbox-tab-${tab}`}
                className={`rounded px-2 py-1 text-[11px] capitalize cursor-pointer ${
                  filter === tab
                    ? "bg-accent font-medium text-foreground"
                    : "text-muted-foreground hover:bg-accent/50"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="max-h-64 overflow-y-auto space-y-1.5">
            {notifications.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">No notifications.</p>
            ) : (
              notifications.map((n) => {
                const actor = String(n.payload.actorName ?? "Someone");
                const pageTitle = String(n.payload.pageTitle ?? "a page");
                const excerpt = String(n.payload.excerpt ?? n.payload.message ?? "");
                return (
                  <div
                    key={n.id}
                    data-testid={`notification-item-${n.id}`}
                    className={`rounded-md border p-2 text-xs space-y-1 ${
                      n.readAt ? "border-border/60 opacity-75" : "border-border bg-muted/30"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.readAt) void markNotification(n.id, { read: true });
                          if (n.workspaceId && n.pageId) {
                            setOpen(false);
                            router.push(`/w/${n.workspaceId}/${n.pageId}`);
                          }
                        }}
                        className="text-left hover:underline cursor-pointer"
                      >
                        <span className="font-medium">{actor}</span>{" "}
                        {n.type === "mention"
                          ? `mentioned you in ${pageTitle}`
                          : n.type === "reply"
                            ? `replied in ${pageTitle}`
                            : `reminder on ${pageTitle}`}
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => void markNotification(n.id, { read: !n.readAt })}
                          title={n.readAt ? "Mark unread" : "Mark read"}
                          className="rounded p-1 text-muted-foreground hover:bg-accent"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void markNotification(n.id, { archived: true })}
                          title="Archive"
                          className="rounded p-1 text-muted-foreground hover:bg-accent"
                        >
                          <Archive className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    {excerpt && (
                      <p className="truncate text-[11px] text-muted-foreground">{excerpt}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
