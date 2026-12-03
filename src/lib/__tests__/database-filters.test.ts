import { describe, expect, it } from "vitest";
import {
  computePropertyAggregate,
  type FilterGroup,
  type FilterOperator,
} from "@/lib/database-filters";
import {
  buildDatabaseRowsQuery,
  decodeQueryCursor,
  encodeQueryCursor,
} from "@/server/db/database-query-builder";
import type { DbPropertyDTO, DbRowDTO } from "@/server/services/databases";

const WS_ID = "11111111-1111-4111-8111-111111111111";
const DB_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";

const PROP_TITLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const PROP_TEXT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
const PROP_NUMBER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3";
const PROP_SELECT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4";
const PROP_MULTI = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5";
const PROP_DATE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6";
const PROP_CHECK = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7";
const PROP_PERSON = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8";

const PROPERTIES: DbPropertyDTO[] = [
  { id: PROP_TITLE, databaseId: DB_ID, name: "Title", type: "title", config: {}, position: "a0" },
  { id: PROP_TEXT, databaseId: DB_ID, name: "Notes", type: "text", config: {}, position: "a1" },
  {
    id: PROP_NUMBER,
    databaseId: DB_ID,
    name: "Points",
    type: "number",
    config: {},
    position: "a2",
  },
  {
    id: PROP_SELECT,
    databaseId: DB_ID,
    name: "Status",
    type: "select",
    config: {},
    position: "a3",
  },
  {
    id: PROP_MULTI,
    databaseId: DB_ID,
    name: "Tags",
    type: "multi_select",
    config: {},
    position: "a4",
  },
  { id: PROP_DATE, databaseId: DB_ID, name: "Due", type: "date", config: {}, position: "a5" },
  { id: PROP_CHECK, databaseId: DB_ID, name: "Done", type: "checkbox", config: {}, position: "a6" },
  { id: PROP_PERSON, databaseId: DB_ID, name: "Owner", type: "person", config: {}, position: "a7" },
];

describe("buildDatabaseRowsQuery (table-driven operators & SQL safety)", () => {
  const cases: Array<{
    name: string;
    propertyId: string;
    operator: FilterOperator;
    value?: unknown;
    expectedSqlFragment: string;
    expectedParam?: unknown;
  }> = [
    {
      name: "title contains",
      propertyId: PROP_TITLE,
      operator: "contains",
      value: "roadmap",
      expectedSqlFragment: "p.title ILIKE",
      expectedParam: "%roadmap%",
    },
    {
      name: "text equals",
      propertyId: PROP_TEXT,
      operator: "equals",
      value: "alpha",
      expectedSqlFragment: "LOWER(COALESCE(p.properties ->",
      expectedParam: "alpha",
    },
    {
      name: "text starts_with",
      propertyId: PROP_TEXT,
      operator: "starts_with",
      value: "pre",
      expectedSqlFragment: "ILIKE",
      expectedParam: "pre%",
    },
    {
      name: "text is_empty",
      propertyId: PROP_TEXT,
      operator: "is_empty",
      expectedSqlFragment: "IS NULL",
    },
    {
      name: "number eq",
      propertyId: PROP_NUMBER,
      operator: "eq",
      value: 42,
      expectedSqlFragment: "ELSE NULL END) =",
      expectedParam: 42,
    },
    {
      name: "number gt",
      propertyId: PROP_NUMBER,
      operator: "gt",
      value: 10,
      expectedSqlFragment: "> $",
      expectedParam: 10,
    },
    {
      name: "number lt",
      propertyId: PROP_NUMBER,
      operator: "lt",
      value: 5,
      expectedSqlFragment: "< $",
      expectedParam: 5,
    },
    {
      name: "number between",
      propertyId: PROP_NUMBER,
      operator: "between",
      value: { min: 1, max: 9 },
      expectedSqlFragment: ">= $",
      expectedParam: 9,
    },
    {
      name: "select is",
      propertyId: PROP_SELECT,
      operator: "is",
      value: "opt-1",
      expectedSqlFragment: "->> 'value') =",
      expectedParam: "opt-1",
    },
    {
      name: "select is_not",
      propertyId: PROP_SELECT,
      operator: "is_not",
      value: "opt-2",
      expectedSqlFragment: "<> $",
      expectedParam: "opt-2",
    },
    {
      name: "select is_any_of",
      propertyId: PROP_SELECT,
      operator: "is_any_of",
      value: ["opt-1", "opt-2"],
      expectedSqlFragment: "IN ($",
      expectedParam: "opt-2",
    },
    {
      name: "multi_select contains",
      propertyId: PROP_MULTI,
      operator: "contains",
      value: "tag-a",
      expectedSqlFragment: "@> $",
      expectedParam: JSON.stringify(["tag-a"]),
    },
    {
      name: "multi_select does_not_contain",
      propertyId: PROP_MULTI,
      operator: "does_not_contain",
      value: "tag-b",
      expectedSqlFragment: "NOT (",
      expectedParam: JSON.stringify(["tag-b"]),
    },
    {
      name: "date is",
      propertyId: PROP_DATE,
      operator: "is",
      value: "2026-12-03",
      expectedSqlFragment: "= $",
      expectedParam: "2026-12-03",
    },
    {
      name: "date before",
      propertyId: PROP_DATE,
      operator: "before",
      value: "2026-12-03",
      expectedSqlFragment: "< $",
      expectedParam: "2026-12-03",
    },
    {
      name: "date after",
      propertyId: PROP_DATE,
      operator: "after",
      value: "2026-12-03",
      expectedSqlFragment: "> $",
      expectedParam: "2026-12-03",
    },
    {
      name: "date within_next_days",
      propertyId: PROP_DATE,
      operator: "within_next_days",
      value: 7,
      expectedSqlFragment: ">= $",
      expectedParam: "2026-12-10",
    },
    {
      name: "date within_past_days",
      propertyId: PROP_DATE,
      operator: "within_past_days",
      value: 3,
      expectedSqlFragment: ">= $",
      expectedParam: "2026-11-30",
    },
    {
      name: "date this_week",
      propertyId: PROP_DATE,
      operator: "this_week",
      expectedSqlFragment: ">= $",
      expectedParam: "2026-12-06",
    },
    {
      name: "date is_empty",
      propertyId: PROP_DATE,
      operator: "is_empty",
      expectedSqlFragment: "IS NULL",
    },
    {
      name: "checkbox is_checked",
      propertyId: PROP_CHECK,
      operator: "is_checked",
      expectedSqlFragment: "= true",
    },
    {
      name: "person is",
      propertyId: PROP_PERSON,
      operator: "is",
      value: USER_ID,
      expectedSqlFragment: "@> $",
      expectedParam: JSON.stringify([USER_ID]),
    },
    {
      name: "person is_me",
      propertyId: PROP_PERSON,
      operator: "is_me",
      expectedSqlFragment: "@> $",
      expectedParam: JSON.stringify([USER_ID]),
    },
  ];

  it.each(cases)("$name", ({ propertyId, operator, value, expectedSqlFragment, expectedParam }) => {
    const filters: FilterGroup = {
      conjunction: "and",
      items: [{ kind: "condition", id: "c1", propertyId, operator, value }],
    };

    const built = buildDatabaseRowsQuery({
      workspaceId: WS_ID,
      databaseId: DB_ID,
      currentUserId: USER_ID,
      properties: PROPERTIES,
      filters,
      now: new Date("2026-12-03T12:00:00.000Z"),
    });

    expect(built.sql).toContain(expectedSqlFragment);
    if (expectedParam !== undefined) {
      expect(built.params).toContain(expectedParam);
    }
  });

  it("supports two-level nested AND/OR groups and multiple sorts", () => {
    const filters: FilterGroup = {
      conjunction: "and",
      items: [
        { kind: "condition", id: "c1", propertyId: PROP_CHECK, operator: "is_checked" },
        {
          kind: "group",
          id: "g1",
          conjunction: "or",
          conditions: [
            { kind: "condition", id: "c2", propertyId: PROP_NUMBER, operator: "gt", value: 5 },
            {
              kind: "condition",
              id: "c3",
              propertyId: PROP_TITLE,
              operator: "contains",
              value: "urgent",
            },
          ],
        },
      ],
    };

    const built = buildDatabaseRowsQuery({
      workspaceId: WS_ID,
      databaseId: DB_ID,
      currentUserId: USER_ID,
      properties: PROPERTIES,
      filters,
      sorts: [
        { propertyId: PROP_NUMBER, direction: "desc" },
        { propertyId: PROP_TITLE, direction: "asc" },
      ],
      search: "release",
    });

    expect(built.sql).toContain(" OR ");
    expect(built.sql).toContain(" AND ");
    expect(built.sql).toContain("DESC NULLS LAST");
    expect(built.sql).toContain("ASC NULLS LAST");
    expect(built.params).toContain("%release%");
  });

  it("prevents SQL injection by keeping malicious payloads in bound parameters only", () => {
    const malicious = "'; DROP TABLE pages; --";
    const built = buildDatabaseRowsQuery({
      workspaceId: WS_ID,
      databaseId: DB_ID,
      currentUserId: USER_ID,
      properties: PROPERTIES,
      search: malicious,
      filters: {
        conjunction: "and",
        items: [
          {
            kind: "condition",
            id: "c1",
            propertyId: PROP_TITLE,
            operator: "equals",
            value: malicious,
          },
        ],
      },
    });

    expect(built.sql).not.toContain("DROP TABLE");
    expect(built.countSql).not.toContain("DROP TABLE");
    expect(built.params).toContain(malicious);
    expect(built.countParams).toContain(malicious);
  });

  it("rejects non-UUID workspaceId", () => {
    expect(() =>
      buildDatabaseRowsQuery({
        workspaceId: "not-a-uuid' OR 1=1 --",
        databaseId: DB_ID,
        currentUserId: USER_ID,
        properties: PROPERTIES,
      })
    ).toThrow(/Invalid workspaceId UUID/);
  });

  it("encodes and decodes cursor tokens safely", () => {
    const token = encodeQueryCursor(250);
    expect(decodeQueryCursor(token)).toBe(250);
    expect(decodeQueryCursor("invalid-cursor")).toBe(0);
    expect(decodeQueryCursor(null)).toBe(0);
  });
});

describe("computePropertyAggregate", () => {
  const numProp = PROPERTIES.find((p) => p.id === PROP_NUMBER)!;
  const titleProp = PROPERTIES.find((p) => p.id === PROP_TITLE)!;

  const sampleRows: DbRowDTO[] = [
    {
      id: "r1",
      databaseId: DB_ID,
      title: "A",
      icon: null,
      coverUrl: null,
      position: "a0",
      properties: {
        [PROP_TITLE]: { type: "title", value: "A" },
        [PROP_NUMBER]: { type: "number", value: 10 },
      },
      createdBy: USER_ID,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "r2",
      databaseId: DB_ID,
      title: "B",
      icon: null,
      coverUrl: null,
      position: "a1",
      properties: {
        [PROP_TITLE]: { type: "title", value: "B" },
        [PROP_NUMBER]: { type: "number", value: 30 },
      },
      createdBy: USER_ID,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "r3",
      databaseId: DB_ID,
      title: "C",
      icon: null,
      coverUrl: null,
      position: "a2",
      properties: {
        [PROP_TITLE]: { type: "title", value: "C" },
        [PROP_NUMBER]: { type: "number", value: null },
      },
      createdBy: USER_ID,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
  ];

  it("computes count, sum, average, min, max, percent_empty", () => {
    expect(computePropertyAggregate(sampleRows, titleProp, "count").formatted).toBe("3");
    expect(computePropertyAggregate(sampleRows, numProp, "sum").formatted).toBe("40");
    expect(computePropertyAggregate(sampleRows, numProp, "average").formatted).toBe("20");
    expect(computePropertyAggregate(sampleRows, numProp, "min").formatted).toBe("10");
    expect(computePropertyAggregate(sampleRows, numProp, "max").formatted).toBe("30");
    expect(computePropertyAggregate(sampleRows, numProp, "percent_empty").formatted).toBe("33%");
  });
});
