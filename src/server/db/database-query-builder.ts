import type { PropertyType } from "@/lib/database-properties";
import type {
  FilterCondition,
  FilterGroup,
  FilterSubGroup,
  SortRule,
} from "@/lib/database-filters";
import type { DbPropertyDTO } from "@/server/services/databases";

/**
 * INDEX STRATEGY NOTE (PostgreSQL):
 * 1. Composite B-Tree for tenant-scoped database scans & default cursor pagination:
 *    CREATE INDEX IF NOT EXISTS pages_db_active_pos_idx
 *      ON pages (workspace_id, database_id, is_archived, position, id);
 *
 * 2. GIN index on `pages.properties` JSONB (already present in schema:
 *    `CREATE INDEX ON pages USING GIN (properties)`) accelerates `@>` containment
 *    queries for `multi_select` and `person` filters. For even smaller index size
 *    on containment-only lookups, `jsonb_path_ops` can be used:
 *    CREATE INDEX IF NOT EXISTS pages_properties_path_ops_idx
 *      ON pages USING GIN (properties jsonb_path_ops);
 *
 * 3. Trigram GIN index on `pages.title` (with `pg_trgm`) accelerates `ILIKE '%term%'`
 *    in-view search and `starts_with` / `contains` filters on title:
 *    CREATE EXTENSION IF NOT EXISTS pg_trgm;
 *    CREATE INDEX IF NOT EXISTS pages_title_trgm_idx
 *      ON pages USING GIN (title gin_trgm_ops);
 *
 * 4. Expression B-Tree indexes can be added per high-traffic property ID if needed:
 *    CREATE INDEX IF NOT EXISTS pages_prop_status_idx
 *      ON pages ((properties -> '<property-uuid>' ->> 'value'))
 *      WHERE database_id = '<database-uuid>' AND is_archived = false;
 */

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DatabaseQueryInput {
  workspaceId: string;
  databaseId: string;
  currentUserId: string;
  properties: ReadonlyArray<DbPropertyDTO>;
  filters?: FilterGroup;
  sorts?: ReadonlyArray<SortRule>;
  search?: string;
  cursor?: string | null;
  limit?: number;
  now?: Date;
}

export interface BuiltDatabaseQuery {
  sql: string;
  countSql: string;
  params: unknown[];
  countParams: unknown[];
  limit: number;
  offset: number;
}

interface DecodedCursor {
  offset: number;
}

export function encodeQueryCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ offset }), "utf8").toString("base64url");
}

export function decodeQueryCursor(cursor: string | null | undefined): number {
  if (!cursor) return 0;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as DecodedCursor;
    if (
      typeof parsed.offset === "number" &&
      Number.isInteger(parsed.offset) &&
      parsed.offset >= 0
    ) {
      return parsed.offset;
    }
    return 0;
  } catch {
    return 0;
  }
}

function assertUuid(id: string, label: string): string {
  if (!UUID_REGEX.test(id)) {
    throw new Error(`Invalid ${label} UUID`);
  }
  return id;
}

function formatDateYmd(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysYmd(base: Date, days: number): string {
  const copy = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()));
  copy.setUTCDate(copy.getUTCDate() + days);
  return formatDateYmd(copy);
}

function getWeekRangeYmd(base: Date): { start: string; end: string } {
  const day = base.getUTCDay(); // 0 = Sun
  const diffToMon = day === 0 ? -6 : 1 - day;
  const start = addDaysYmd(base, diffToMon);
  const startDate = new Date(`${start}T00:00:00.000Z`);
  const end = addDaysYmd(startDate, 6);
  return { start, end };
}

class ParamBuilder {
  readonly params: unknown[] = [];

  add(value: unknown): string {
    this.params.push(value);
    return `$${this.params.length}`;
  }
}

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Returns a parameterized SQL expression extracting the text representation of a property.
 */
function buildTextExpr(prop: DbPropertyDTO, pb: ParamBuilder): string {
  if (prop.type === "title") {
    return "p.title";
  }
  const propParam = pb.add(assertUuid(prop.id, "propertyId"));
  return `COALESCE(p.properties -> ${propParam}::text ->> 'value', '')`;
}

/**
 * Returns a parameterized SQL expression extracting the numeric value of a number property.
 */
function buildNumericExpr(prop: DbPropertyDTO, pb: ParamBuilder): string {
  const propParam = pb.add(assertUuid(prop.id, "propertyId"));
  const raw = `(p.properties -> ${propParam}::text ->> 'value')`;
  return `(CASE WHEN ${raw} ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN ${raw}::numeric ELSE NULL END)`;
}

/**
 * Returns a parameterized SQL expression extracting YYYY-MM-DD for date/timestamp properties.
 */
function buildDateYmdExpr(prop: DbPropertyDTO, pb: ParamBuilder): string {
  if (prop.type === "created_time") {
    return "TO_CHAR(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')";
  }
  if (prop.type === "last_edited_time") {
    return "TO_CHAR(p.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')";
  }
  const propParam = pb.add(assertUuid(prop.id, "propertyId"));
  return `NULLIF(LEFT(COALESCE(p.properties -> ${propParam}::text -> 'value' ->> 'start', ''), 10), '')`;
}

function buildConditionSql(
  cond: FilterCondition,
  propMap: ReadonlyMap<string, DbPropertyDTO>,
  currentUserId: string,
  now: Date,
  pb: ParamBuilder
): string | null {
  const prop = propMap.get(cond.propertyId);
  if (!prop) return null;

  const type: PropertyType = prop.type;

  // Text-like & computed properties (materialized in pages.properties JSONB)
  if (
    type === "title" ||
    type === "text" ||
    type === "url" ||
    type === "email" ||
    type === "phone" ||
    type === "rollup" ||
    type === "formula"
  ) {
    const expr = buildTextExpr(prop, pb);
    const valStr = typeof cond.value === "string" ? cond.value : "";

    switch (cond.operator) {
      case "contains": {
        const pattern = pb.add(`%${escapeLikePattern(valStr)}%`);
        return `${expr} ILIKE ${pattern} ESCAPE '\\'`;
      }
      case "equals": {
        const target = pb.add(valStr);
        return `LOWER(${expr}) = LOWER(${target})`;
      }
      case "starts_with": {
        const pattern = pb.add(`${escapeLikePattern(valStr)}%`);
        return `${expr} ILIKE ${pattern} ESCAPE '\\'`;
      }
      case "is_empty":
        return `(${expr} = '' OR ${expr} IS NULL)`;
      default:
        return null;
    }
  }

  // Number property
  if (type === "number") {
    const expr = buildNumericExpr(prop, pb);
    if (cond.operator === "between") {
      const range =
        cond.value && typeof cond.value === "object"
          ? (cond.value as { min?: unknown; max?: unknown })
          : {};
      const min = typeof range.min === "number" ? range.min : Number(range.min);
      const max = typeof range.max === "number" ? range.max : Number(range.max);
      if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
      const pMin = pb.add(min);
      const pMax = pb.add(max);
      return `(${expr} >= ${pMin}::numeric AND ${expr} <= ${pMax}::numeric)`;
    }

    const num = typeof cond.value === "number" ? cond.value : Number(cond.value);
    if (!Number.isFinite(num)) return null;
    const pNum = pb.add(num);

    switch (cond.operator) {
      case "eq":
        return `${expr} = ${pNum}::numeric`;
      case "gt":
        return `${expr} > ${pNum}::numeric`;
      case "lt":
        return `${expr} < ${pNum}::numeric`;
      default:
        return null;
    }
  }

  // Select property
  if (type === "select") {
    const propParam = pb.add(assertUuid(prop.id, "propertyId"));
    const expr = `(p.properties -> ${propParam}::text ->> 'value')`;

    if (cond.operator === "is") {
      if (typeof cond.value !== "string" || !cond.value) return null;
      const valParam = pb.add(cond.value);
      return `${expr} = ${valParam}`;
    }
    if (cond.operator === "is_not") {
      if (typeof cond.value !== "string" || !cond.value) return null;
      const valParam = pb.add(cond.value);
      return `(${expr} IS NULL OR ${expr} <> ${valParam})`;
    }
    if (cond.operator === "is_any_of") {
      const list = Array.isArray(cond.value)
        ? cond.value.filter((v): v is string => typeof v === "string" && v.length > 0)
        : [];
      if (list.length === 0) return null;
      const placeholders = list.map((item) => pb.add(item)).join(", ");
      return `${expr} IN (${placeholders})`;
    }
    return null;
  }

  // Multi-select property
  if (type === "multi_select") {
    const propParam = pb.add(assertUuid(prop.id, "propertyId"));
    const arrExpr = `COALESCE(p.properties -> ${propParam}::text -> 'value', '[]'::jsonb)`;
    if (typeof cond.value !== "string" || !cond.value) return null;
    const jsonArrParam = pb.add(JSON.stringify([cond.value]));

    if (cond.operator === "contains") {
      return `${arrExpr} @> ${jsonArrParam}::jsonb`;
    }
    if (cond.operator === "does_not_contain") {
      return `NOT (${arrExpr} @> ${jsonArrParam}::jsonb)`;
    }
    return null;
  }

  // Date & timestamp properties
  if (type === "date" || type === "created_time" || type === "last_edited_time") {
    const expr = buildDateYmdExpr(prop, pb);

    switch (cond.operator) {
      case "is_empty":
        return `${expr} IS NULL`;
      case "is": {
        if (typeof cond.value !== "string" || !cond.value) return null;
        const target = pb.add(cond.value.slice(0, 10));
        return `${expr} = ${target}`;
      }
      case "before": {
        if (typeof cond.value !== "string" || !cond.value) return null;
        const target = pb.add(cond.value.slice(0, 10));
        return `${expr} < ${target}`;
      }
      case "after": {
        if (typeof cond.value !== "string" || !cond.value) return null;
        const target = pb.add(cond.value.slice(0, 10));
        return `${expr} > ${target}`;
      }
      case "within_next_days": {
        const days = typeof cond.value === "number" ? cond.value : Number(cond.value);
        if (!Number.isFinite(days) || days < 0) return null;
        const start = pb.add(formatDateYmd(now));
        const end = pb.add(addDaysYmd(now, Math.floor(days)));
        return `(${expr} >= ${start} AND ${expr} <= ${end})`;
      }
      case "within_past_days": {
        const days = typeof cond.value === "number" ? cond.value : Number(cond.value);
        if (!Number.isFinite(days) || days < 0) return null;
        const start = pb.add(addDaysYmd(now, -Math.floor(days)));
        const end = pb.add(formatDateYmd(now));
        return `(${expr} >= ${start} AND ${expr} <= ${end})`;
      }
      case "this_week": {
        const week = getWeekRangeYmd(now);
        const start = pb.add(week.start);
        const end = pb.add(week.end);
        return `(${expr} >= ${start} AND ${expr} <= ${end})`;
      }
      default:
        return null;
    }
  }

  // Checkbox property
  if (type === "checkbox") {
    if (cond.operator !== "is_checked") return null;
    const propParam = pb.add(assertUuid(prop.id, "propertyId"));
    return `COALESCE((p.properties -> ${propParam}::text ->> 'value')::boolean, false) = true`;
  }

  // Person & created_by properties
  if (type === "person" || type === "created_by") {
    const targetUserId = cond.operator === "is_me" ? currentUserId : cond.value;
    if (typeof targetUserId !== "string" || !UUID_REGEX.test(targetUserId)) return null;

    if (type === "created_by") {
      const uidParam = pb.add(targetUserId);
      return `p.created_by = ${uidParam}::uuid`;
    }

    const propParam = pb.add(assertUuid(prop.id, "propertyId"));
    const jsonArrParam = pb.add(JSON.stringify([targetUserId]));
    return `COALESCE(p.properties -> ${propParam}::text -> 'value', '[]'::jsonb) @> ${jsonArrParam}::jsonb`;
  }

  // Files & Relation properties
  if (type === "files" && cond.operator === "is_empty") {
    const propParam = pb.add(assertUuid(prop.id, "propertyId"));
    return `jsonb_array_length(COALESCE(p.properties -> ${propParam}::text -> 'value', '[]'::jsonb)) = 0`;
  }
  if (type === "relation" && cond.operator === "is_empty") {
    const propParam = pb.add(assertUuid(prop.id, "propertyId"));
    return `NOT EXISTS (SELECT 1 FROM page_relations pr WHERE pr.property_id = ${propParam}::uuid AND pr.from_page_id = p.id)`;
  }

  return null;
}

function buildSubGroupSql(
  group: FilterSubGroup,
  propMap: ReadonlyMap<string, DbPropertyDTO>,
  currentUserId: string,
  now: Date,
  pb: ParamBuilder
): string | null {
  const parts: string[] = [];
  for (const cond of group.conditions) {
    const sql = buildConditionSql(cond, propMap, currentUserId, now, pb);
    if (sql) parts.push(sql);
  }
  if (parts.length === 0) return null;
  const joiner = group.conjunction === "or" ? " OR " : " AND ";
  return `(${parts.join(joiner)})`;
}

function buildFilterGroupSql(
  filters: FilterGroup | undefined,
  propMap: ReadonlyMap<string, DbPropertyDTO>,
  currentUserId: string,
  now: Date,
  pb: ParamBuilder
): string | null {
  if (!filters || filters.items.length === 0) return null;
  const parts: string[] = [];
  for (const item of filters.items) {
    if (item.kind === "condition") {
      const sql = buildConditionSql(item, propMap, currentUserId, now, pb);
      if (sql) parts.push(sql);
    } else if (item.kind === "group") {
      const sql = buildSubGroupSql(item, propMap, currentUserId, now, pb);
      if (sql) parts.push(sql);
    }
  }
  if (parts.length === 0) return null;
  const joiner = filters.conjunction === "or" ? " OR " : " AND ";
  return `(${parts.join(joiner)})`;
}

function buildSortExpr(prop: DbPropertyDTO, pb: ParamBuilder): string {
  switch (prop.type) {
    case "title":
      return "LOWER(p.title)";
    case "number":
      return buildNumericExpr(prop, pb);
    case "date":
    case "created_time":
    case "last_edited_time":
      return buildDateYmdExpr(prop, pb);
    case "checkbox": {
      const propParam = pb.add(assertUuid(prop.id, "propertyId"));
      return `COALESCE((p.properties -> ${propParam}::text ->> 'value')::boolean, false)`;
    }
    case "created_by":
      return "p.created_by::text";
    default: {
      const propParam = pb.add(assertUuid(prop.id, "propertyId"));
      return `NULLIF(LOWER(COALESCE(p.properties -> ${propParam}::text ->> 'value', '')), '')`;
    }
  }
}

/**
 * Builds a parameterized PostgreSQL query (with bound `$N` parameters and allow-listed
 * operators only) for filtering, searching, sorting, and cursor-paginating database rows.
 */
export function buildDatabaseRowsQuery(input: DatabaseQueryInput): BuiltDatabaseQuery {
  const pb = new ParamBuilder();
  const wsParam = pb.add(assertUuid(input.workspaceId, "workspaceId"));
  const dbParam = pb.add(assertUuid(input.databaseId, "databaseId"));
  const now = input.now ?? new Date();

  const propMap = new Map<string, DbPropertyDTO>();
  for (const prop of input.properties) {
    propMap.set(prop.id, prop);
  }

  const whereClauses: string[] = [
    `p.workspace_id = ${wsParam}::uuid`,
    `p.database_id = ${dbParam}::uuid`,
    `p.is_archived = false`,
  ];

  // In-view search across title and text/select JSONB values
  const trimmedSearch = input.search?.trim();
  if (trimmedSearch) {
    const pattern = pb.add(`%${escapeLikePattern(trimmedSearch)}%`);
    whereClauses.push(
      `(p.title ILIKE ${pattern} ESCAPE '\\' OR p.properties::text ILIKE ${pattern} ESCAPE '\\')`
    );
  }

  const filterSql = buildFilterGroupSql(input.filters, propMap, input.currentUserId, now, pb);
  if (filterSql) {
    whereClauses.push(filterSql);
  }

  const whereSql = whereClauses.join(" AND ");
  const countParams = [...pb.params];
  const countSql = `SELECT COUNT(*)::int AS total FROM pages p WHERE ${whereSql}`;

  const orderParts: string[] = [];
  for (const sort of input.sorts ?? []) {
    const prop = propMap.get(sort.propertyId);
    if (!prop) continue;
    const dir = sort.direction === "desc" ? "DESC" : "ASC";
    const expr = buildSortExpr(prop, pb);
    orderParts.push(`${expr} ${dir} NULLS LAST`);
  }
  orderParts.push("p.position ASC", "p.id ASC");
  const orderSql = orderParts.join(", ");

  const limit = Math.min(Math.max(input.limit ?? 500, 1), 10000);
  const offset = decodeQueryCursor(input.cursor);
  const limitParam = pb.add(limit + 1);
  const offsetParam = pb.add(offset);

  const sql = `
    SELECT
      p.id,
      p.database_id AS "databaseId",
      p.title,
      p.icon,
      p.cover_url AS "coverUrl",
      p.position,
      p.properties,
      p.created_by AS "createdBy",
      p.created_at AS "createdAt",
      p.updated_at AS "updatedAt"
    FROM pages p
    WHERE ${whereSql}
    ORDER BY ${orderSql}
    LIMIT ${limitParam}::int
    OFFSET ${offsetParam}::int
  `.trim();

  return {
    sql,
    countSql,
    params: pb.params,
    countParams,
    limit,
    offset,
  };
}
