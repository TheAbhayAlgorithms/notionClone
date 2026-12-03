import { describe, expect, it } from "vitest";
import { extractCommentPlainText, planNotificationRecipients } from "@/lib/notifications";

describe("notification fan-out & permission-leak prevention", () => {
  it("excludes actor, deduplicates recipients, and blocks inaccessible users", async () => {
    const allowedUsers = new Set(["u-actor", "u-alice", "u-bob"]);

    const plan = await planNotificationRecipients({
      actorId: "u-actor",
      mentionedUserIds: ["u-actor", "u-alice", "u-alice", "u-no-access"],
      threadParticipantIds: ["u-actor", "u-alice", "u-bob", "u-revoked"],
      canView: async (uid) => allowedUsers.has(uid),
    });

    // Actor is excluded, u-alice is deduplicated into mentionRecipients (not duplicated in replyRecipients)
    // u-no-access and u-revoked never receive notifications
    expect(plan.mentionRecipients).toEqual(["u-alice"]);
    expect(plan.replyRecipients).toEqual(["u-bob"]);
    expect(plan.lacksAccessUserIds).toEqual(["u-no-access"]);
  });

  it("extracts plain text from stored comment JSON body", () => {
    expect(extractCommentPlainText({ text: "Looks great!" })).toBe("Looks great!");
    expect(extractCommentPlainText("Plain")).toBe("Plain");
    expect(extractCommentPlainText(null)).toBe("");
  });
});
