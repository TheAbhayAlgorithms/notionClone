import { describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import { pickUserColor, signCollabToken, verifyCollabToken } from "@/lib/collab-token";

vi.mock("@/server/services/search", () => ({
  indexPageForSearch: vi.fn(),
}));

import {
  extractTipTapJsonFromYDoc,
  populateYDocFromTipTapJson,
} from "@/server/realtime/ydoc-blocks";

describe("collab token signing & verification", () => {
  const secret = "test-collab-secret";
  const pageId = "11111111-1111-4111-8111-111111111111";
  const userId = "22222222-2222-4222-8222-222222222222";

  it("verifies a valid token and rejects tampered, wrong-page, or expired tokens", () => {
    const now = 1_700_000_000_000;
    const token = signCollabToken({ userId, pageId, exp: now + 60_000 }, secret);

    expect(verifyCollabToken(token, pageId, secret, now)).toEqual({
      userId,
      pageId,
      exp: now + 60_000,
    });
    expect(verifyCollabToken(token, "other-page-id", secret, now)).toBeNull();
    expect(verifyCollabToken(`${token}x`, pageId, secret, now)).toBeNull();
    expect(verifyCollabToken(token, pageId, secret, now + 120_000)).toBeNull();
  });

  it("picks deterministic cursor colors", () => {
    expect(pickUserColor(userId)).toBe(pickUserColor(userId));
    expect(pickUserColor(userId)).toMatch(/^#[0-9a-f]{6}$/i);
  });
});

describe("Y.Doc JSON migration & CRDT convergence", () => {
  it("migrates TipTap JSON into Y.Doc and extracts it back accurately", () => {
    const ydoc = new Y.Doc();
    populateYDocFromTipTapJson(ydoc, {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] },
        { type: "paragraph", content: [{ type: "text", text: "Body paragraph" }] },
      ],
    });

    const extracted = extractTipTapJsonFromYDoc(ydoc);
    expect(extracted.type).toBe("doc");
    expect(extracted.content).toHaveLength(2);
    expect(extracted.content[0]?.content?.[0]?.text).toBe("Title");
    expect(extracted.content[1]?.content?.[0]?.text).toBe("Body paragraph");
  });

  it("merges concurrent updates from two Y.Docs with zero conflict", () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();

    const textA = docA.getText("shared");
    const textB = docB.getText("shared");

    textA.insert(0, "Alpha ");
    textB.insert(0, "Beta");

    Y.applyUpdate(docA, Y.encodeStateAsUpdate(docB));
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

    expect(textA.toString()).toBe(textB.toString());
    expect(textA.toString()).toContain("Alpha");
    expect(textA.toString()).toContain("Beta");
  });
});
