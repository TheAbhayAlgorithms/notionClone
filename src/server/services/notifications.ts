import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { Prisma } from "@prisma/client";
import nodemailer from "nodemailer";
import { Client } from "pg";
import { db } from "@/lib/db";
import { can } from "@/server/permissions";

const NOTIF_CHANNEL = "user_notifications";
const notifEmitter = new EventEmitter();
notifEmitter.setMaxListeners(200);

let notifListener: Client | null = null;
let notifInitPromise: Promise<void> | null = null;

async function ensureNotifListener(): Promise<void> {
  if (notifListener) return;
  if (notifInitPromise) return notifInitPromise;
  const url = process.env.DATABASE_URL;
  if (!url) return;

  notifInitPromise = (async () => {
    const client = new Client({ connectionString: url });
    client.on("notification", (msg) => {
      if (msg.channel !== NOTIF_CHANNEL || !msg.payload) return;
      try {
        const parsed = JSON.parse(msg.payload) as { userId?: string };
        if (parsed.userId) notifEmitter.emit(parsed.userId, parsed);
      } catch {
        // ignore
      }
    });
    client.on("error", () => {
      notifListener = null;
      notifInitPromise = null;
    });
    await client.connect();
    await client.query(`LISTEN ${NOTIF_CHANNEL}`);
    notifListener = client;
  })().catch(() => {
    notifListener = null;
    notifInitPromise = null;
  });

  return notifInitPromise;
}

export async function notifyUserRealtime(userId: string, notificationId: string): Promise<void> {
  try {
    await db.$executeRawUnsafe(
      `SELECT pg_notify($1, $2)`,
      NOTIF_CHANNEL,
      JSON.stringify({ userId, notificationId })
    );
  } catch {
    // Non-fatal
  }
}

export async function subscribeUserNotifications(
  userId: string,
  onEvent: (payload: unknown) => void
): Promise<() => void> {
  await ensureNotifListener();
  notifEmitter.on(userId, onEvent);
  return () => {
    notifEmitter.off(userId, onEvent);
  };
}

export interface NotificationDTO {
  id: string;
  userId: string;
  workspaceId: string | null;
  pageId: string | null;
  type: string;
  payload: Record<string, unknown>;
  isArchived: boolean;
  readAt: string | null;
  createdAt: string;
}

export async function listNotifications(
  userId: string,
  filter: "unread" | "all" | "mentions" = "all"
): Promise<{ notifications: NotificationDTO[]; unreadCount: number }> {
  const [rows, unreadCount] = await Promise.all([
    db.notification.findMany({
      where: {
        userId,
        isArchived: false,
        ...(filter === "unread" ? { readAt: null } : {}),
        ...(filter === "mentions" ? { type: "mention" } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    db.notification.count({
      where: { userId, isArchived: false, readAt: null },
    }),
  ]);

  return {
    notifications: rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      workspaceId: r.workspaceId,
      pageId: r.pageId,
      type: r.type ?? "info",
      payload: (r.payload && typeof r.payload === "object" ? r.payload : {}) as Record<
        string,
        unknown
      >,
      isArchived: r.isArchived,
      readAt: r.readAt ? r.readAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    })),
    unreadCount,
  };
}

export async function updateNotificationState(
  userId: string,
  notificationId: string,
  input: { read?: boolean; archived?: boolean }
): Promise<void> {
  await db.notification.updateMany({
    where: { id: notificationId, userId },
    data: {
      ...(input.read !== undefined ? { readAt: input.read ? new Date() : null } : {}),
      ...(input.archived !== undefined ? { isArchived: input.archived } : {}),
    },
  });
}

export async function getOrCreateNotificationPreferences(userId: string) {
  const existing = await db.notificationPreference.findUnique({ where: { userId } });
  if (existing) return existing;
  return db.notificationPreference.create({
    data: {
      userId,
      instantMentions: true,
      dailyDigest: true,
      unsubscribeToken: crypto.randomBytes(24).toString("base64url"),
    },
  });
}

export async function updateNotificationPreferences(
  userId: string,
  input: { instantMentions?: boolean; dailyDigest?: boolean }
) {
  const prefs = await getOrCreateNotificationPreferences(userId);
  return db.notificationPreference.update({
    where: { userId: prefs.userId },
    data: {
      ...(input.instantMentions !== undefined ? { instantMentions: input.instantMentions } : {}),
      ...(input.dailyDigest !== undefined ? { dailyDigest: input.dailyDigest } : {}),
    },
  });
}

export async function unsubscribeByToken(token: string): Promise<boolean> {
  const res = await db.notificationPreference.updateMany({
    where: { unsubscribeToken: token },
    data: { instantMentions: false, dailyDigest: false },
  });
  return res.count > 0;
}

export async function sendNotificationEmail(input: {
  to: string;
  subject: string;
  text: string;
  unsubscribeToken: string;
}): Promise<void> {
  const smtpUrl = process.env.EMAIL_SERVER ?? process.env.SMTP_URL;
  if (!smtpUrl) return;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const unsubUrl = `${appUrl}/api/notifications/unsubscribe?token=${encodeURIComponent(
    input.unsubscribeToken
  )}`;
  try {
    const transporter = nodemailer.createTransport(smtpUrl);
    await transporter.sendMail({
      from: process.env.EMAIL_FROM ?? "notifications@notionclone.local",
      to: input.to,
      subject: input.subject,
      text: `${input.text}\n\nUnsubscribe: ${unsubUrl}`,
    });
  } catch {
    // Non-fatal if SMTP is not reachable in local/test mode
  }
}

export async function createReminder(
  workspaceId: string,
  pageId: string,
  userId: string,
  input: { remindAt: string; message: string }
) {
  return db.reminder.create({
    data: {
      workspaceId,
      pageId,
      userId,
      remindAt: new Date(input.remindAt),
      message: input.message,
    },
  });
}

/**
 * Processes due reminders (`remindAt <= now`) and dispatches notifications
 * only if the user still has view access to the page.
 */
export async function processDueReminders(now: Date = new Date()): Promise<number> {
  const due = await db.reminder.findMany({
    where: { sentAt: null, remindAt: { lte: now } },
    take: 100,
  });

  let sent = 0;
  for (const r of due) {
    const perm = await can(r.userId, "view", r.pageId);
    if (perm.allowed) {
      const notif = await db.notification.create({
        data: {
          userId: r.userId,
          workspaceId: r.workspaceId,
          pageId: r.pageId,
          type: "reminder",
          payload: { message: r.message, pageId: r.pageId } as Prisma.InputJsonValue,
        },
        select: { id: true },
      });
      await notifyUserRealtime(r.userId, notif.id);
      sent += 1;
    }

    await db.reminder.update({
      where: { id: r.id },
      data: { sentAt: now },
    });
  }
  return sent;
}
