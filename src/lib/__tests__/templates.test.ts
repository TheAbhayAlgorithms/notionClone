import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BUILTIN_STARTER_TEMPLATES,
  computeNextRunAt,
  remapIdsInBlockContent,
  resolveTemplateTokens,
} from "@/lib/templates";

describe("dynamic template tokens", () => {
  it("resolves {{today}}, {{now}}, and {{me}} recursively in strings and objects", () => {
    const fixedNow = new Date("2026-12-03T10:15:00.000Z");
    const input = {
      title: "Standup {{today}} by {{me}}",
      blocks: [{ type: "paragraph", content: [{ type: "text", text: "Timestamp: {{now}}" }] }],
    };

    const resolved = resolveTemplateTokens(input, { now: fixedNow, userName: "Alice" });
    expect(resolved.title).toBe("Standup 2026-12-03 by Alice");
    expect(resolved.blocks[0]?.content[0]?.text).toBe("Timestamp: 2026-12-03T10:15:00.000Z");
  });

  it("includes all 8 built-in starter templates", () => {
    expect(BUILTIN_STARTER_TEMPLATES.map((s) => s.name)).toEqual([
      "Meeting notes",
      "Project brief",
      "Weekly plan",
      "Journal",
      "Reading list",
      "CRM",
      "Roadmap",
      "Wiki home",
    ]);
  });
});

describe("deep-copy ID remapping", () => {
  it("remaps page mentions, internal links, and relation IDs to new copies", () => {
    const oldChildId = "11111111-1111-4111-8111-111111111111";
    const newChildId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const externalId = "99999999-9999-4999-8999-999999999999";

    const idMap = new Map<string, string>([[oldChildId, newChildId]]);

    const blockDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "pageMention", attrs: { pageId: oldChildId, label: "Child" } },
            {
              type: "text",
              text: "Link",
              marks: [{ type: "link", attrs: { href: `/w/ws1/${oldChildId}` } }],
            },
            { type: "pageMention", attrs: { pageId: externalId, label: "External" } },
          ],
        },
      ],
    };

    const remapped = remapIdsInBlockContent(blockDoc, idMap) as typeof blockDoc;
    const nodes = remapped.content[0]!.content;
    expect(nodes[0]?.attrs?.pageId).toBe(newChildId);
    expect(nodes[1]?.marks?.[0]?.attrs?.href).toBe(`/w/ws1/${newChildId}`);
    expect(nodes[2]?.attrs?.pageId).toBe(externalId);
  });
});

describe("repeating template schedule with fake clock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T09:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("advances daily, weekly, and monthly schedules deterministically", () => {
    const base = new Date();
    expect(computeNextRunAt("none", base)).toBeNull();
    expect(computeNextRunAt("daily", base)?.toISOString()).toBe("2026-12-04T09:00:00.000Z");
    expect(computeNextRunAt("weekly", base)?.toISOString()).toBe("2026-12-10T09:00:00.000Z");
    expect(computeNextRunAt("monthly", base)?.toISOString()).toBe("2027-01-03T09:00:00.000Z");

    // Advance fake clock by 1 day and verify dynamic token resolution
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    const nextTitle = resolveTemplateTokens("Daily {{today}}", {
      now: new Date(),
      userName: "Bot",
    });
    expect(nextTitle).toBe("Daily 2026-12-04");
  });
});
