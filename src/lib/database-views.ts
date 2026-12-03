import { z } from "zod";
import {
  aggregateFnSchema,
  filterGroupSchema,
  sortRuleSchema,
  type AggregateFn,
  type FilterGroup,
  type SortRule,
} from "@/lib/database-filters";
import { SELECT_COLORS } from "@/lib/database-properties";
import type { DbMemberDTO, DbPropertyDTO, DbRowDTO } from "@/server/services/databases";

export const DB_VIEW_TYPES = ["table", "board", "calendar", "gallery", "list", "timeline"] as const;

export type DbViewType = (typeof DB_VIEW_TYPES)[number];

export type CalendarLayout = "month" | "week";
export type GalleryCardSize = "small" | "medium" | "large";
export type TimelineZoom = "day" | "week" | "month";

export interface DbViewConfig {
  visiblePropertyIds?: string[];
  columnWidths?: Record<string, number>;
  groupByPropertyId?: string | null;
  subGroupByPropertyId?: string | null;
  collapsedGroups?: string[];
  datePropertyId?: string;
  calendarLayout?: CalendarLayout;
  cardSize?: GalleryCardSize;
  coverPropertyId?: string | null;
  timelineStartPropertyId?: string;
  timelineEndPropertyId?: string;
  timelineZoom?: TimelineZoom;
  filters?: FilterGroup;
  sorts?: SortRule[];
  search?: string;
  aggregates?: Record<string, AggregateFn>;
}

export const dbViewConfigSchema: z.ZodType<DbViewConfig> = z.object({
  visiblePropertyIds: z.array(z.string().uuid()).optional(),
  columnWidths: z.record(z.string(), z.number().min(60).max(800)).optional(),
  groupByPropertyId: z.string().uuid().nullable().optional(),
  subGroupByPropertyId: z.string().uuid().nullable().optional(),
  collapsedGroups: z.array(z.string()).optional(),
  datePropertyId: z.string().uuid().optional(),
  calendarLayout: z.enum(["month", "week"]).optional(),
  cardSize: z.enum(["small", "medium", "large"]).optional(),
  coverPropertyId: z.string().nullable().optional(),
  timelineStartPropertyId: z.string().uuid().optional(),
  timelineEndPropertyId: z.string().uuid().optional(),
  timelineZoom: z.enum(["day", "week", "month"]).optional(),
  filters: filterGroupSchema.optional(),
  sorts: z.array(sortRuleSchema).max(10).optional(),
  search: z.string().max(200).optional(),
  aggregates: z.record(z.string().uuid(), aggregateFnSchema).optional(),
});

export interface DbViewDTO {
  id: string;
  databaseId: string;
  name: string;
  type: DbViewType;
  config: DbViewConfig;
  position: string;
}

export const NO_VALUE_GROUP_KEY = "__none__";

export interface BoardGroup {
  key: string;
  label: string;
  bg?: string;
  text?: string;
  rows: DbRowDTO[];
}

/**
 * Groups database rows by a select, multi_select, or person property.
 * Always includes a "No value" group for unassigned rows.
 */
export function groupRowsByProperty(
  rows: ReadonlyArray<DbRowDTO>,
  property: DbPropertyDTO | undefined,
  members: ReadonlyArray<DbMemberDTO>
): BoardGroup[] {
  if (!property) {
    return [{ key: NO_VALUE_GROUP_KEY, label: "No value", rows: [...rows] }];
  }

  const groups: BoardGroup[] = [];
  const groupMap = new Map<string, BoardGroup>();

  if (property.type === "select" || property.type === "multi_select") {
    for (const opt of property.config.options ?? []) {
      const palette = SELECT_COLORS.find((c) => c.id === opt.color) ?? SELECT_COLORS[0];
      const group: BoardGroup = {
        key: opt.id,
        label: opt.name,
        bg: palette.bg,
        text: palette.text,
        rows: [],
      };
      groups.push(group);
      groupMap.set(opt.id, group);
    }
  } else if (property.type === "person") {
    for (const m of members) {
      const group: BoardGroup = {
        key: m.userId,
        label: m.name ?? m.email,
        rows: [],
      };
      groups.push(group);
      groupMap.set(m.userId, group);
    }
  }

  const noValueGroup: BoardGroup = {
    key: NO_VALUE_GROUP_KEY,
    label: "No value",
    rows: [],
  };

  for (const row of rows) {
    const val = row.properties[property.id];
    let assigned = false;

    if (val?.type === "select" && val.value) {
      const target = groupMap.get(val.value);
      if (target) {
        target.rows.push(row);
        assigned = true;
      }
    } else if (val?.type === "multi_select" && val.value.length > 0) {
      const firstId = val.value[0];
      const target = firstId ? groupMap.get(firstId) : undefined;
      if (target) {
        target.rows.push(row);
        assigned = true;
      }
    } else if (val?.type === "person" && val.value.length > 0) {
      const firstUid = val.value[0];
      const target = firstUid ? groupMap.get(firstUid) : undefined;
      if (target) {
        target.rows.push(row);
        assigned = true;
      }
    }

    if (!assigned) {
      noValueGroup.rows.push(row);
    }
  }

  groups.push(noValueGroup);
  return groups;
}

/* -------------------------------------------------------------------------- */
/* Date & Range Helpers (Calendar + Timeline)                                 */
/* -------------------------------------------------------------------------- */

export function parseIsoDateParts(iso: string): {
  year: number;
  month: number;
  day: number;
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return { year, month, day };
}

export function formatIsoDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, "0");
  const m = String(month).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function toUtcDate(isoDate: string): Date | null {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return null;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

export function shiftDateString(isoDate: string, deltaDays: number): string {
  const d = toUtcDate(isoDate);
  if (!d) return isoDate;
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function diffDateStrings(startIso: string, endIso: string): number {
  const a = toUtcDate(startIso);
  const b = toUtcDate(endIso);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/**
 * Returns YYYY-MM-DD strings for a Sunday-start calendar month grid (35 or 42 cells).
 */
export function getMonthGridDays(year: number, month: number): string[] {
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const startDow = firstOfMonth.getUTCDay();
  const gridStart = new Date(firstOfMonth.getTime() - startDow * 86_400_000);

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const totalCells = startDow + daysInMonth > 35 ? 42 : 35;

  const result: string[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(gridStart.getTime() + i * 86_400_000);
    result.push(d.toISOString().slice(0, 10));
  }
  return result;
}

/**
 * Returns 7 YYYY-MM-DD strings (Sunday-Saturday) containing `anchorIso`.
 */
export function getWeekDays(anchorIso: string): string[] {
  const anchor = toUtcDate(anchorIso) ?? new Date();
  const dow = anchor.getUTCDay();
  const start = new Date(anchor.getTime() - dow * 86_400_000);
  const result: string[] = [];
  for (let i = 0; i < 7; i++) {
    result.push(new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10));
  }
  return result;
}

export interface RowDateRange {
  startDay: string;
  endDay: string;
  spanDays: number;
}

export function getRowDateRange(
  row: DbRowDTO,
  startPropId: string | undefined,
  endPropId?: string | undefined
): RowDateRange | null {
  if (!startPropId) return null;
  const startVal = row.properties[startPropId];
  if (!startVal || startVal.type !== "date" || !startVal.value?.start) {
    return null;
  }

  const startDay = startVal.value.start.slice(0, 10);
  let endDay = startVal.value.end ? startVal.value.end.slice(0, 10) : startDay;

  if (endPropId && endPropId !== startPropId) {
    const endVal = row.properties[endPropId];
    if (endVal?.type === "date" && endVal.value?.start) {
      endDay = endVal.value.start.slice(0, 10);
    }
  }

  if (endDay < startDay) {
    endDay = startDay;
  }

  const spanDays = Math.max(1, diffDateStrings(startDay, endDay) + 1);
  return { startDay, endDay, spanDays };
}

export function computeTimelineBar(
  range: RowDateRange,
  windowStartIso: string,
  windowDays: number
): { leftPct: number; widthPct: number; visible: boolean } {
  if (windowDays <= 0) return { leftPct: 0, widthPct: 0, visible: false };
  const startOffset = diffDateStrings(windowStartIso, range.startDay);
  const endOffset = startOffset + range.spanDays;

  if (endOffset <= 0 || startOffset >= windowDays) {
    return { leftPct: 0, widthPct: 0, visible: false };
  }

  const clampedStart = Math.max(0, startOffset);
  const clampedEnd = Math.min(windowDays, endOffset);
  const leftPct = (clampedStart / windowDays) * 100;
  const widthPct = Math.max(2, ((clampedEnd - clampedStart) / windowDays) * 100);

  return { leftPct, widthPct, visible: true };
}

export function resolveRowCoverUrl(
  row: DbRowDTO,
  properties: ReadonlyArray<DbPropertyDTO>,
  coverPropertyId?: string | null
): string | null {
  if (coverPropertyId === "__page_cover__") {
    return row.coverUrl ?? null;
  }
  if (coverPropertyId) {
    const val = row.properties[coverPropertyId];
    if (val?.type === "files" && val.value[0]?.url) {
      return val.value[0].url;
    }
  }
  if (row.coverUrl) return row.coverUrl;
  for (const prop of properties) {
    if (prop.type === "files") {
      const val = row.properties[prop.id];
      if (val?.type === "files" && val.value[0]?.url) {
        return val.value[0].url;
      }
    }
  }
  return null;
}
