import { describe, expect, it } from "vitest";
import {
  computeTimelineBar,
  diffDateStrings,
  getMonthGridDays,
  getRowDateRange,
  getWeekDays,
  groupRowsByProperty,
  NO_VALUE_GROUP_KEY,
  shiftDateString,
} from "@/lib/database-views";
import type { DbMemberDTO, DbPropertyDTO, DbRowDTO } from "@/server/services/databases";

function makeRow(id: string, title: string, props: DbRowDTO["properties"] = {}): DbRowDTO {
  return {
    id,
    databaseId: "db-1",
    title,
    icon: null,
    coverUrl: null,
    position: "a0",
    properties: props,
    createdBy: "u-1",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

describe("groupRowsByProperty", () => {
  const members: DbMemberDTO[] = [
    { userId: "u-1", name: "Alice", email: "alice@example.com", avatarUrl: null },
  ];

  const selectProp: DbPropertyDTO = {
    id: "prop-status",
    databaseId: "db-1",
    name: "Status",
    type: "select",
    position: "a0",
    config: {
      options: [
        { id: "opt-todo", name: "Todo", color: "gray" },
        { id: "opt-done", name: "Done", color: "green" },
      ],
    },
  };

  it("groups select rows into options plus No value column", () => {
    const rows = [
      makeRow("r1", "One", { "prop-status": { type: "select", value: "opt-todo" } }),
      makeRow("r2", "Two", { "prop-status": { type: "select", value: "opt-done" } }),
      makeRow("r3", "Three", { "prop-status": { type: "select", value: null } }),
    ];

    const groups = groupRowsByProperty(rows, selectProp, members);
    expect(groups.map((g) => g.key)).toEqual(["opt-todo", "opt-done", NO_VALUE_GROUP_KEY]);
    expect(groups[0]?.rows.map((r) => r.id)).toEqual(["r1"]);
    expect(groups[1]?.rows.map((r) => r.id)).toEqual(["r2"]);
    expect(groups[2]?.rows.map((r) => r.id)).toEqual(["r3"]);
  });

  it("groups person rows by workspace members plus No value", () => {
    const personProp: DbPropertyDTO = {
      id: "prop-owner",
      databaseId: "db-1",
      name: "Owner",
      type: "person",
      position: "a1",
      config: {},
    };
    const rows = [
      makeRow("r1", "Assigned", { "prop-owner": { type: "person", value: ["u-1"] } }),
      makeRow("r2", "Unassigned", { "prop-owner": { type: "person", value: [] } }),
    ];

    const groups = groupRowsByProperty(rows, personProp, members);
    expect(groups[0]?.label).toBe("Alice");
    expect(groups[0]?.rows.map((r) => r.id)).toEqual(["r1"]);
    expect(groups[1]?.key).toBe(NO_VALUE_GROUP_KEY);
    expect(groups[1]?.rows.map((r) => r.id)).toEqual(["r2"]);
  });
});

describe("calendar and timeline date-range logic", () => {
  it("shifts and diffs ISO dates across month boundaries", () => {
    expect(shiftDateString("2026-12-30", 3)).toBe("2027-01-02");
    expect(shiftDateString("2026-03-01", -1)).toBe("2026-02-28");
    expect(diffDateStrings("2026-12-01", "2026-12-10")).toBe(9);
  });

  it("builds Sunday-start month grids and 7-day weeks", () => {
    const decGrid = getMonthGridDays(2026, 12);
    expect(decGrid.length === 35 || decGrid.length === 42).toBe(true);
    expect(decGrid).toContain("2026-12-01");
    expect(decGrid).toContain("2026-12-31");

    const week = getWeekDays("2026-12-03");
    expect(week).toHaveLength(7);
    expect(week[0]).toBe("2026-11-29");
    expect(week[6]).toBe("2026-12-05");
  });

  it("extracts row date ranges and computes timeline bar geometry", () => {
    const row = makeRow("r1", "Launch", {
      "date-start": { type: "date", value: { start: "2026-12-05", end: "2026-12-09" } },
    });

    const range = getRowDateRange(row, "date-start");
    expect(range).toEqual({ startDay: "2026-12-05", endDay: "2026-12-09", spanDays: 5 });

    const bar = computeTimelineBar(range!, "2026-12-01", 20);
    expect(bar.visible).toBe(true);
    expect(bar.leftPct).toBeCloseTo(20);
    expect(bar.widthPct).toBeCloseTo(25);

    const outOfWindow = computeTimelineBar(range!, "2027-01-01", 14);
    expect(outOfWindow.visible).toBe(false);
  });
});
