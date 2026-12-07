import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { extractCommentPlainText, planNotificationRecipients } from "@/lib/notifications";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { can, requirePageCan } from "@/server/permissions";
import {
  getOrCreateNotificationPreferences,
  notifyUserRealtime,
  sendNotificationEmail,
} from "@/server/services/notifications";
import { emitWebhookEvent } from "@/server/services/webhooks";

export interface CommentDTO {
  id: string;
  pageId: string;
  blockId: string | null;
  parentCommentId: string | null;
  authorId: string | null;
  authorName: string;
  authorEmail: string | null;
  quotedText: string | null;
  text: string;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
  replies: CommentDTO[];
}

export interface PageActivityDTO {
  id: string;
  kind: string;
  summary: string;
  actorId: string | null;
  createdAt: string;
}

export async function recordPageActivity(
  workspaceId: string,
  pageId: string,
  actorId: string | null,
  kind: "edit" | "comment" | "property_change",
  summary: string
): Promise<void> {
  try {
    await db.pageActivity.create({
      data: { workspaceId, pageId, actorId, kind, summary },
    });
  } catch {
    // Non-fatal
  }
}

export async function listPageActivity(
  workspaceId: string,
  pageId: string
): Promise<PageActivityDTO[]> {
  await requirePageCan(pageId, "view");
  const rows = await db.pageActivity.findMany({
    where: { workspaceId, pageId },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    summary: r.summary,
    actorId: r.actorId,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function listPageComments(
  _workspaceId: string,
  pageId: string
): Promise<CommentDTO[]> {
  await requirePageCan(pageId, "view");

  const rows = await db.comment.findMany({
    where: { pageId },
    include: {
      author: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const mapped = rows.map((r): CommentDTO => ({
    id: r.id,
    pageId: r.pageId,
    blockId: r.blockId,
    parentCommentId: r.parentCommentId,
    authorId: r.authorId,
    authorName: r.author?.name ?? r.author?.email ?? "Unknown",
    authorEmail: r.author?.email ?? null,
    quotedText: r.quotedText,
    text: extractCommentPlainText(r.body),
    resolved: r.resolved,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    replies: [],
  }));

  const byId = new Map(mapped.map((c) => [c.id, c]));
  const roots: CommentDTO[] = [];
  for (const c of mapped) {
    if (c.parentCommentId && byId.has(c.parentCommentId)) {
      byId.get(c.parentCommentId)!.replies.push(c);
    } else {
      roots.push(c);
    }
  }

  return roots;
}

export async function createComment(
  workspaceId: string,
  pageId: string,
  input: {
    blockId?: string | null;
    parentCommentId?: string | null;
    quotedText?: string | null;
    text: string;
    mentionedUserIds?: string[];
  }
): Promise<{
  comment: CommentDTO;
  lacksAccessUsers: Array<{ id: string; name: string | null; email: string }>;
}> {
  const actor = await requirePageCan(pageId, "comment");

  const page = await db.page.findFirst({
    where: { id: pageId, workspaceId, isArchived: false },
    select: { id: true, title: true },
  });
  if (!page) throw new NotFoundError("Page not found");

  const created = await db.comment.create({
    data: {
      pageId,
      blockId: input.blockId ?? null,
      parentCommentId: input.parentCommentId ?? null,
      authorId: actor.userId,
      quotedText: input.quotedText ?? null,
      body: { text: input.text } as Prisma.InputJsonValue,
    },
    include: {
      author: { select: { id: true, name: true, email: true } },
    },
  });

  await recordPageActivity(
    workspaceId,
    pageId,
    actor.userId,
    "comment",
    `${created.author?.name ?? created.author?.email ?? "Someone"} commented: "${input.text.slice(0, 60)}"`
  );

  // Collect thread participants if replying
  let threadParticipantIds: string[] = [];
  if (input.parentCommentId) {
    const thread = await db.comment.findMany({
      where: {
        OR: [{ id: input.parentCommentId }, { parentCommentId: input.parentCommentId }],
      },
      select: { authorId: true },
    });
    threadParticipantIds = thread.map((t) => t.authorId).filter((id): id is string => Boolean(id));
  }

  const fanout = await planNotificationRecipients({
    actorId: actor.userId,
    mentionedUserIds: input.mentionedUserIds ?? [],
    threadParticipantIds,
    canView: async (uid) => (await can(uid, "view", pageId)).allowed,
  });

  const actorName = created.author?.name ?? created.author?.email ?? "Someone";

  for (const uid of fanout.mentionRecipients) {
    const notif = await db.notification.create({
      data: {
        userId: uid,
        workspaceId,
        pageId,
        type: "mention",
        payload: {
          commentId: created.id,
          pageTitle: page.title || "Untitled",
          actorName,
          excerpt: input.text.slice(0, 120),
        } as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    await notifyUserRealtime(uid, notif.id);

    const prefs = await getOrCreateNotificationPreferences(uid);
    if (prefs.instantMentions) {
      const targetUser = await db.user.findUnique({ where: { id: uid }, select: { email: true } });
      if (targetUser?.email) {
        await sendNotificationEmail({
          to: targetUser.email,
          subject: `${actorName} mentioned you in "${page.title || "Untitled"}"`,
          text: input.text,
          unsubscribeToken: prefs.unsubscribeToken,
        });
      }
    }
  }

  for (const uid of fanout.replyRecipients) {
    const notif = await db.notification.create({
      data: {
        userId: uid,
        workspaceId,
        pageId,
        type: "reply",
        payload: {
          commentId: created.id,
          pageTitle: page.title || "Untitled",
          actorName,
          excerpt: input.text.slice(0, 120),
        } as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    await notifyUserRealtime(uid, notif.id);
  }

  const lacksAccessUsers =
    fanout.lacksAccessUserIds.length > 0
      ? await db.user.findMany({
          where: { id: { in: fanout.lacksAccessUserIds } },
          select: { id: true, name: true, email: true },
        })
      : [];

  void emitWebhookEvent(workspaceId, "comment.created", {
    pageId,
    commentId: created.id,
    authorId: actor.userId,
  });

  return {
    comment: {
      id: created.id,
      pageId: created.pageId,
      blockId: created.blockId,
      parentCommentId: created.parentCommentId,
      authorId: created.authorId,
      authorName: actorName,
      authorEmail: created.author?.email ?? null,
      quotedText: created.quotedText,
      text: input.text,
      resolved: created.resolved,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
      replies: [],
    },
    lacksAccessUsers,
  };
}

export async function updateComment(
  workspaceId: string,
  pageId: string,
  commentId: string,
  input: { text?: string; resolved?: boolean }
): Promise<CommentDTO> {
  const actor = await requirePageCan(pageId, "comment");

  const existing = await db.comment.findFirst({
    where: { id: commentId, pageId, page: { workspaceId } },
  });
  if (!existing) throw new NotFoundError("Comment not found");

  if (input.text !== undefined && existing.authorId !== actor.userId) {
    throw new ForbiddenError("You can only edit your own comments");
  }

  const updated = await db.comment.update({
    where: { id: commentId },
    data: {
      ...(input.text !== undefined ? { body: { text: input.text } as Prisma.InputJsonValue } : {}),
      ...(input.resolved !== undefined ? { resolved: input.resolved } : {}),
    },
    include: {
      author: { select: { id: true, name: true, email: true } },
    },
  });

  return {
    id: updated.id,
    pageId: updated.pageId,
    blockId: updated.blockId,
    parentCommentId: updated.parentCommentId,
    authorId: updated.authorId,
    authorName: updated.author?.name ?? updated.author?.email ?? "Unknown",
    authorEmail: updated.author?.email ?? null,
    quotedText: updated.quotedText,
    text: extractCommentPlainText(updated.body),
    resolved: updated.resolved,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
    replies: [],
  };
}

export async function deleteComment(
  workspaceId: string,
  pageId: string,
  commentId: string
): Promise<void> {
  const actor = await requirePageCan(pageId, "comment");

  const existing = await db.comment.findFirst({
    where: { id: commentId, pageId, page: { workspaceId } },
  });
  if (!existing) throw new NotFoundError("Comment not found");

  if (existing.authorId !== actor.userId && actor.level !== "full") {
    throw new ForbiddenError("You can only delete your own comments");
  }

  await db.comment.delete({ where: { id: commentId } });
}
