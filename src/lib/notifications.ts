export interface FanoutInput {
  actorId: string;
  mentionedUserIds: ReadonlyArray<string>;
  threadParticipantIds: ReadonlyArray<string>;
  canView: (userId: string) => Promise<boolean>;
}

export interface FanoutPlan {
  mentionRecipients: string[];
  replyRecipients: string[];
  lacksAccessUserIds: string[];
}

/**
 * Computes deduplicated notification recipients while strictly enforcing page-view
 * permissions so no notification ever leaks to an unauthorized user.
 * Mentioned users who lack page access are returned in `lacksAccessUserIds` so the
 * UI can offer to share the page with them.
 */
export async function planNotificationRecipients(input: FanoutInput): Promise<FanoutPlan> {
  const mentionSet = new Set<string>();
  const replySet = new Set<string>();
  const lacksAccessSet = new Set<string>();

  for (const uid of input.mentionedUserIds) {
    if (!uid || uid === input.actorId) continue;
    const allowed = await input.canView(uid);
    if (allowed) {
      mentionSet.add(uid);
    } else {
      lacksAccessSet.add(uid);
    }
  }

  for (const uid of input.threadParticipantIds) {
    if (!uid || uid === input.actorId || mentionSet.has(uid)) continue;
    const allowed = await input.canView(uid);
    if (allowed) {
      replySet.add(uid);
    }
  }

  return {
    mentionRecipients: [...mentionSet],
    replyRecipients: [...replySet],
    lacksAccessUserIds: [...lacksAccessSet],
  };
}

export function extractCommentPlainText(body: unknown): string {
  if (typeof body === "string") return body;
  if (body && typeof body === "object" && "text" in body) {
    const t = (body as { text?: unknown }).text;
    return typeof t === "string" ? t : "";
  }
  return "";
}
