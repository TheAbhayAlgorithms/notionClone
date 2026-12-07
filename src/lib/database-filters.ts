import { z } from "zod";
import { isPropertyValueEmpty, type PropertyType } from "@/lib/database-properties";
import type { DbPropertyDTO, DbRowDTO } from "@/server/services/databases";

export const TEXT_FILTER_OPERATORS = ["contains", "equals", "starts_with", "is_empty"] as const;
export const NUMBER_FILTER_OPERATORS = ["eq", "gt", "lt", "between"] as const;
export const SELECT_FILTER_OPERATORS = ["is", "is_not", "is_any_of"] as const;
export const MULTI_SELECT_FILTER_OPERATORS = ["contains", "does_not_contain"] as const;
export const DATE_FILTER_OPERATORS = [
  "is",
  "before",
  "after",
  "within_next_days",
  "within_past_days",
  "this_week",
  "is_empty",
] as const;
export const CHECKBOX_FILTER_OPERATORS = ["is_checked"] as const;
export const PERSON_FILTER_OPERATORS = ["is", "is_me"] as const;

export const ALL_FILTER_OPERATORS = [
  "contains",
  "equals",
  "starts_with",
  "is_empty",
  "eq",
  "gt",
  "lt",
  "between",
  "is",
  "is_not",
  "is_any_of",
  "does_not_contain",
  "before",
  "after",
  "within_next_days",
  "within_past_days",
  "this_week",
  "is_checked",
  "is_me",
] as const;

export type FilterOperator = (typeof ALL_FILTER_OPERATORS)[number];

export interface FilterOperatorOption {
  value: FilterOperator;
  label: string;
  needsValue: boolean;
  valueKind?:
    | "text"
    | "number"
    | "number_range"
    | "select"
    | "multi_select"
    | "date"
    | "days"
    | "boolean"
    | "person";
}

const TEXT_OPERATOR_OPTIONS: FilterOperatorOption[] = [
  { value: "contains", label: "Contains", needsValue: true, valueKind: "text" },
  { value: "equals", label: "Equals", needsValue: true, valueKind: "text" },
  { value: "starts_with", label: "Starts with", needsValue: true, valueKind: "text" },
  { value: "is_empty", label: "Is empty", needsValue: false },
];

const NUMBER_OPERATOR_OPTIONS: FilterOperatorOption[] = [
  { value: "eq", label: "=", needsValue: true, valueKind: "number" },
  { value: "gt", label: ">", needsValue: true, valueKind: "number" },
  { value: "lt", label: "<", needsValue: true, valueKind: "number" },
  { value: "between", label: "Between", needsValue: true, valueKind: "number_range" },
];

const SELECT_OPERATOR_OPTIONS: FilterOperatorOption[] = [
  { value: "is", label: "Is", needsValue: true, valueKind: "select" },
  { value: "is_not", label: "Is not", needsValue: true, valueKind: "select" },
  { value: "is_any_of", label: "Is any of", needsValue: true, valueKind: "multi_select" },
];

const MULTI_SELECT_OPERATOR_OPTIONS: FilterOperatorOption[] = [
  { value: "contains", label: "Contains", needsValue: true, valueKind: "select" },
  { value: "does_not_contain", label: "Does not contain", needsValue: true, valueKind: "select" },
];

const DATE_OPERATOR_OPTIONS: FilterOperatorOption[] = [
  { value: "is", label: "Is", needsValue: true, valueKind: "date" },
  { value: "before", label: "Before", needsValue: true, valueKind: "date" },
  { value: "after", label: "After", needsValue: true, valueKind: "date" },
  { value: "within_next_days", label: "Within next N days", needsValue: true, valueKind: "days" },
  { value: "within_past_days", label: "Within past N days", needsValue: true, valueKind: "days" },
  { value: "this_week", label: "This week", needsValue: false },
  { value: "is_empty", label: "Is empty", needsValue: false },
];

const CHECKBOX_OPERATOR_OPTIONS: FilterOperatorOption[] = [
  { value: "is_checked", label: "Is checked", needsValue: false },
];

const PERSON_OPERATOR_OPTIONS: FilterOperatorOption[] = [
  { value: "is", label: "Is", needsValue: true, valueKind: "person" },
  { value: "is_me", label: "Is me", needsValue: false },
];

/**
 * Returns the allow-listed filter operators for a given property type.
 */
export function getOperatorsForPropertyType(type: PropertyType): FilterOperatorOption[] {
  switch (type) {
    case "title":
    case "text":
    case "ai_autofill":
    case "url":
    case "email":
    case "phone":
      return TEXT_OPERATOR_OPTIONS;
    case "number":
      return NUMBER_OPERATOR_OPTIONS;
    case "select":
      return SELECT_OPERATOR_OPTIONS;
    case "multi_select":
      return MULTI_SELECT_OPERATOR_OPTIONS;
    case "date":
    case "created_time":
    case "last_edited_time":
      return DATE_OPERATOR_OPTIONS;
    case "checkbox":
      return CHECKBOX_OPERATOR_OPTIONS;
    case "person":
    case "created_by":
      return PERSON_OPERATOR_OPTIONS;
    case "files":
    case "relation":
      return [{ value: "is_empty", label: "Is empty", needsValue: false }];
    case "rollup":
    case "formula":
      return TEXT_OPERATOR_OPTIONS;
  }
}

export interface FilterCondition {
  kind: "condition";
  id: string;
  propertyId: string;
  operator: FilterOperator;
  value?: unknown;
}

export interface FilterSubGroup {
  kind: "group";
  id: string;
  conjunction: "and" | "or";
  conditions: FilterCondition[];
}

export interface FilterGroup {
  conjunction: "and" | "or";
  items: Array<FilterCondition | FilterSubGroup>;
}

export interface SortRule {
  propertyId: string;
  direction: "asc" | "desc";
}

export const AGGREGATE_FUNCTIONS = [
  "none",
  "count",
  "sum",
  "average",
  "min",
  "max",
  "percent_empty",
] as const;

export type AggregateFn = (typeof AGGREGATE_FUNCTIONS)[number];

export const filterConditionSchema: z.ZodType<FilterCondition> = z.object({
  kind: z.literal("condition"),
  id: z.string().min(1).max(64),
  propertyId: z.string().uuid(),
  operator: z.enum(ALL_FILTER_OPERATORS),
  value: z.unknown().optional(),
});

export const filterSubGroupSchema: z.ZodType<FilterSubGroup> = z.object({
  kind: z.literal("group"),
  id: z.string().min(1).max(64),
  conjunction: z.enum(["and", "or"]),
  conditions: z.array(filterConditionSchema).max(20),
});

export const filterGroupSchema: z.ZodType<FilterGroup> = z.object({
  conjunction: z.enum(["and", "or"]),
  items: z.array(z.union([filterConditionSchema, filterSubGroupSchema])).max(30),
});

export const sortRuleSchema: z.ZodType<SortRule> = z.object({
  propertyId: z.string().uuid(),
  direction: z.enum(["asc", "desc"]),
});

export const aggregateFnSchema = z.enum(AGGREGATE_FUNCTIONS);

export interface AggregateResult {
  fn: AggregateFn;
  label: string;
  formatted: string;
}

/**
 * Computes the aggregate footer summary for a single property over the given rows.
 */
export function computePropertyAggregate(
  rows: ReadonlyArray<DbRowDTO>,
  property: DbPropertyDTO,
  fn: AggregateFn
): AggregateResult {
  if (fn === "none") {
    return { fn, label: "", formatted: "" };
  }

  if (fn === "count") {
    return { fn, label: "Count", formatted: String(rows.length) };
  }

  if (fn === "percent_empty") {
    if (rows.length === 0) return { fn, label: "Empty", formatted: "0%" };
    let emptyCount = 0;
    for (const row of rows) {
      const val = row.properties[property.id];
      if (!val || isPropertyValueEmpty(val)) emptyCount += 1;
    }
    const pct = Math.round((emptyCount / rows.length) * 100);
    return { fn, label: "Empty", formatted: `${pct}%` };
  }

  // Numeric aggregates: sum, average, min, max
  const nums: number[] = [];
  for (const row of rows) {
    const val = row.properties[property.id];
    if (val?.type === "number" && val.value !== null && Number.isFinite(val.value)) {
      nums.push(val.value);
    }
  }

  if (nums.length === 0) {
    return {
      fn,
      label: fn.charAt(0).toUpperCase() + fn.slice(1),
      formatted: "—",
    };
  }

  const formatNum = (n: number) => {
    if (property.config.format === "percent") return `${n}%`;
    if (property.config.format === "currency") {
      return `${property.config.currency ?? "$"}${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    }
    return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  };

  if (fn === "sum") {
    const sum = nums.reduce((acc, n) => acc + n, 0);
    return { fn, label: "Sum", formatted: formatNum(sum) };
  }
  if (fn === "average") {
    const avg = nums.reduce((acc, n) => acc + n, 0) / nums.length;
    return { fn, label: "Avg", formatted: formatNum(avg) };
  }
  if (fn === "min") {
    return { fn, label: "Min", formatted: formatNum(Math.min(...nums)) };
  }
  return { fn, label: "Max", formatted: formatNum(Math.max(...nums)) };
}
