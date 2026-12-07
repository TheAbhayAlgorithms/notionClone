import { z } from "zod";

export const PROPERTY_TYPES = [
  "title",
  "text",
  "number",
  "select",
  "multi_select",
  "date",
  "checkbox",
  "url",
  "email",
  "phone",
  "person",
  "files",
  "relation",
  "rollup",
  "formula",
  "created_time",
  "last_edited_time",
  "created_by",
  "ai_autofill",
] as const;

export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const READ_ONLY_PROPERTY_TYPES = new Set<PropertyType>([
  "rollup",
  "formula",
  "created_time",
  "last_edited_time",
  "created_by",
]);

export const ROLLUP_FUNCTIONS = [
  "count",
  "count_values",
  "unique",
  "sum",
  "average",
  "min",
  "max",
  "median",
  "percent_checked",
  "earliest_date",
  "latest_date",
  "show_original",
] as const;

export type RollupFunction = (typeof ROLLUP_FUNCTIONS)[number];

export const SELECT_COLORS = [
  { id: "gray", label: "Gray", bg: "#e5e5e3", text: "#37352f" },
  { id: "brown", label: "Brown", bg: "#eee0da", text: "#64473a" },
  { id: "orange", label: "Orange", bg: "#fadec9", text: "#895321" },
  { id: "yellow", label: "Yellow", bg: "#fdecc8", text: "#7a5b1e" },
  { id: "green", label: "Green", bg: "#dbeddb", text: "#2b593f" },
  { id: "blue", label: "Blue", bg: "#d3e5ef", text: "#244e66" },
  { id: "purple", label: "Purple", bg: "#e8deee", text: "#533868" },
  { id: "pink", label: "Pink", bg: "#f5e0e9", text: "#69314c" },
  { id: "red", label: "Red", bg: "#ffe2dd", text: "#6e3630" },
] as const;

export type SelectColorId = (typeof SELECT_COLORS)[number]["id"];

export interface SelectOption {
  id: string;
  name: string;
  color: SelectColorId;
}

export type NumberFormat = "number" | "percent" | "currency";

export interface DatePropertyData {
  start: string;
  end?: string | null;
  includeTime?: boolean;
}

export interface FileAttachment {
  name: string;
  url: string;
  mime?: string;
}

export type PropertyValue =
  | { type: "title"; value: string }
  | { type: "text"; value: string }
  | { type: "number"; value: number | null }
  | { type: "select"; value: string | null }
  | { type: "multi_select"; value: string[] }
  | { type: "date"; value: DatePropertyData | null }
  | { type: "checkbox"; value: boolean }
  | { type: "url"; value: string | null }
  | { type: "email"; value: string | null }
  | { type: "phone"; value: string | null }
  | { type: "person"; value: string[] }
  | { type: "files"; value: FileAttachment[] }
  | { type: "relation"; value: string[] }
  | { type: "rollup"; value: string | number | boolean | null | string[] }
  | { type: "formula"; value: string | number | boolean | null }
  | { type: "created_time"; value: string | null }
  | { type: "last_edited_time"; value: string | null }
  | { type: "created_by"; value: string | null }
  | { type: "ai_autofill"; value: string };

export interface PropertyConfig {
  format?: NumberFormat;
  currency?: string;
  options?: SelectOption[];
  relationTargetDatabaseId?: string;
  twoWay?: boolean;
  reversePropertyId?: string | null;
  rollupRelationPropertyId?: string;
  rollupTargetPropertyId?: string;
  rollupFunction?: RollupFunction;
  formulaExpression?: string;
  aiPromptTemplate?: string;
}

export const selectOptionSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  color: z
    .enum(["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"])
    .default("gray"),
});

export const propertyConfigSchema = z.object({
  format: z.enum(["number", "percent", "currency"]).optional(),
  currency: z.string().trim().min(1).max(8).optional(),
  options: z.array(selectOptionSchema).optional(),
  relationTargetDatabaseId: z.string().uuid().optional(),
  twoWay: z.boolean().optional(),
  reversePropertyId: z.string().uuid().nullable().optional(),
  rollupRelationPropertyId: z.string().uuid().optional(),
  rollupTargetPropertyId: z.string().uuid().optional(),
  rollupFunction: z.enum(ROLLUP_FUNCTIONS).optional(),
  formulaExpression: z.string().max(2000).optional(),
  aiPromptTemplate: z.string().max(2000).optional(),
});

export const dateValueSchema = z.object({
  start: z.string().min(1),
  end: z.string().nullable().optional(),
  includeTime: z.boolean().optional(),
});

export const fileAttachmentSchema = z.object({
  name: z.string().min(1).max(255),
  url: z.string().min(1).max(1000),
  mime: z.string().max(120).optional(),
});

export const PROPERTY_VALUE_SCHEMAS = {
  title: z.object({ type: z.literal("title"), value: z.string() }),
  text: z.object({ type: z.literal("text"), value: z.string() }),
  number: z.object({ type: z.literal("number"), value: z.number().nullable() }),
  select: z.object({ type: z.literal("select"), value: z.string().nullable() }),
  multi_select: z.object({ type: z.literal("multi_select"), value: z.array(z.string()) }),
  date: z.object({ type: z.literal("date"), value: dateValueSchema.nullable() }),
  checkbox: z.object({ type: z.literal("checkbox"), value: z.boolean() }),
  url: z.object({ type: z.literal("url"), value: z.string().nullable() }),
  email: z.object({ type: z.literal("email"), value: z.string().nullable() }),
  phone: z.object({ type: z.literal("phone"), value: z.string().nullable() }),
  person: z.object({ type: z.literal("person"), value: z.array(z.string()) }),
  files: z.object({ type: z.literal("files"), value: z.array(fileAttachmentSchema) }),
  relation: z.object({ type: z.literal("relation"), value: z.array(z.string()) }),
  rollup: z.object({
    type: z.literal("rollup"),
    value: z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(z.string())]),
  }),
  formula: z.object({
    type: z.literal("formula"),
    value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  }),
  created_time: z.object({ type: z.literal("created_time"), value: z.string().nullable() }),
  last_edited_time: z.object({
    type: z.literal("last_edited_time"),
    value: z.string().nullable(),
  }),
  created_by: z.object({ type: z.literal("created_by"), value: z.string().nullable() }),
  ai_autofill: z.object({ type: z.literal("ai_autofill"), value: z.string() }),
} as const;

export const propertyValueSchema = z.discriminatedUnion("type", [
  PROPERTY_VALUE_SCHEMAS.title,
  PROPERTY_VALUE_SCHEMAS.text,
  PROPERTY_VALUE_SCHEMAS.number,
  PROPERTY_VALUE_SCHEMAS.select,
  PROPERTY_VALUE_SCHEMAS.multi_select,
  PROPERTY_VALUE_SCHEMAS.date,
  PROPERTY_VALUE_SCHEMAS.checkbox,
  PROPERTY_VALUE_SCHEMAS.url,
  PROPERTY_VALUE_SCHEMAS.email,
  PROPERTY_VALUE_SCHEMAS.phone,
  PROPERTY_VALUE_SCHEMAS.person,
  PROPERTY_VALUE_SCHEMAS.files,
  PROPERTY_VALUE_SCHEMAS.relation,
  PROPERTY_VALUE_SCHEMAS.rollup,
  PROPERTY_VALUE_SCHEMAS.formula,
  PROPERTY_VALUE_SCHEMAS.created_time,
  PROPERTY_VALUE_SCHEMAS.last_edited_time,
  PROPERTY_VALUE_SCHEMAS.created_by,
  PROPERTY_VALUE_SCHEMAS.ai_autofill,
]);

function unwrapRawInput(input: unknown): unknown {
  if (input && typeof input === "object" && "type" in input && "value" in input) {
    return (input as { value: unknown }).value;
  }
  return input;
}

function toStringValue(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "string") return raw;
  if (typeof raw === "number" || typeof raw === "boolean") return String(raw);
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (item && typeof item === "object" && "name" in item) {
          return String((item as { name: unknown }).name);
        }
        return toStringValue(item);
      })
      .filter(Boolean)
      .join(", ");
  }
  if (typeof raw === "object" && "start" in raw) {
    const d = raw as DatePropertyData;
    return d.end ? `${d.start} → ${d.end}` : d.start;
  }
  return "";
}

function isValidHttpOrRelativeUrl(str: string): boolean {
  if (str.startsWith("/")) return true;
  try {
    const parsed = new URL(str);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Single typed coercion function used by the API, type conversion, import, and paste.
 * Never throws; returns the closest valid PropertyValue for `targetType`.
 */
export function coerceValue(targetType: PropertyType, input: unknown): PropertyValue {
  const raw = unwrapRawInput(input);

  switch (targetType) {
    case "title":
      return { type: "title", value: toStringValue(raw) };

    case "text":
      return { type: "text", value: toStringValue(raw) };

    case "ai_autofill":
      return { type: "ai_autofill", value: toStringValue(raw) };

    case "number": {
      if (raw === null || raw === undefined || raw === "") {
        return { type: "number", value: null };
      }
      if (typeof raw === "number") {
        return { type: "number", value: Number.isFinite(raw) ? raw : null };
      }
      if (typeof raw === "boolean") {
        return { type: "number", value: raw ? 1 : 0 };
      }
      const cleaned = toStringValue(raw).replace(/[$,%\s]/g, "");
      if (!cleaned) return { type: "number", value: null };
      const parsed = Number(cleaned);
      return { type: "number", value: Number.isFinite(parsed) ? parsed : null };
    }

    case "checkbox": {
      if (typeof raw === "boolean") {
        return { type: "checkbox", value: raw };
      }
      if (typeof raw === "number") {
        return { type: "checkbox", value: raw !== 0 };
      }
      const s = toStringValue(raw).trim().toLowerCase();
      return {
        type: "checkbox",
        value: s === "true" || s === "1" || s === "yes" || s === "checked" || s === "x",
      };
    }

    case "select": {
      if (raw === null || raw === undefined) {
        return { type: "select", value: null };
      }
      if (Array.isArray(raw)) {
        const first = raw[0];
        return { type: "select", value: typeof first === "string" && first ? first : null };
      }
      const s = toStringValue(raw).trim();
      return { type: "select", value: s || null };
    }

    case "multi_select": {
      if (raw === null || raw === undefined) {
        return { type: "multi_select", value: [] };
      }
      if (Array.isArray(raw)) {
        const list = raw
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean);
        return { type: "multi_select", value: Array.from(new Set(list)) };
      }
      const s = toStringValue(raw).trim();
      if (!s) return { type: "multi_select", value: [] };
      const parts = s
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      return { type: "multi_select", value: Array.from(new Set(parts)) };
    }

    case "date": {
      if (raw === null || raw === undefined || raw === "") {
        return { type: "date", value: null };
      }
      if (raw instanceof Date) {
        return {
          type: "date",
          value: Number.isNaN(raw.getTime()) ? null : { start: raw.toISOString().slice(0, 10) },
        };
      }
      if (typeof raw === "object" && "start" in raw) {
        const parsed = dateValueSchema.safeParse(raw);
        if (parsed.success && !Number.isNaN(Date.parse(parsed.data.start))) {
          return { type: "date", value: parsed.data };
        }
        return { type: "date", value: null };
      }
      const s = toStringValue(raw).trim();
      if (!s || Number.isNaN(Date.parse(s))) {
        return { type: "date", value: null };
      }
      return {
        type: "date",
        value: {
          start: s.includes("T") ? s.slice(0, 16) : s.slice(0, 10),
          includeTime: s.includes("T"),
        },
      };
    }

    case "url": {
      const s = toStringValue(raw).trim();
      if (!s) return { type: "url", value: null };
      return { type: "url", value: isValidHttpOrRelativeUrl(s) ? s : null };
    }

    case "email": {
      const s = toStringValue(raw).trim();
      if (!s) return { type: "email", value: null };
      return { type: "email", value: EMAIL_REGEX.test(s) ? s : null };
    }

    case "phone": {
      const s = toStringValue(raw).trim();
      if (!s) return { type: "phone", value: null };
      const hasDigit = /\d/.test(s);
      return { type: "phone", value: hasDigit ? s : null };
    }

    case "person": {
      if (Array.isArray(raw)) {
        const ids = raw
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean);
        return { type: "person", value: Array.from(new Set(ids)) };
      }
      const s = toStringValue(raw).trim();
      return { type: "person", value: s ? [s] : [] };
    }

    case "files": {
      if (Array.isArray(raw)) {
        const files: FileAttachment[] = [];
        for (const item of raw) {
          const parsed = fileAttachmentSchema.safeParse(item);
          if (parsed.success) {
            files.push(parsed.data);
          } else if (typeof item === "string" && isValidHttpOrRelativeUrl(item)) {
            files.push({ name: item.split("/").pop() || "file", url: item });
          }
        }
        return { type: "files", value: files };
      }
      const s = toStringValue(raw).trim();
      if (s && isValidHttpOrRelativeUrl(s)) {
        return {
          type: "files",
          value: [{ name: s.split("/").pop() || "file", url: s }],
        };
      }
      return { type: "files", value: [] };
    }

    case "relation": {
      if (Array.isArray(raw)) {
        return {
          type: "relation",
          value: raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0),
        };
      }
      if (typeof raw === "string" && raw.trim()) {
        return { type: "relation", value: [raw.trim()] };
      }
      return { type: "relation", value: [] };
    }

    case "rollup": {
      if (
        raw === null ||
        raw === undefined ||
        typeof raw === "string" ||
        typeof raw === "number" ||
        typeof raw === "boolean"
      ) {
        return { type: "rollup", value: raw ?? null };
      }
      if (Array.isArray(raw)) {
        return { type: "rollup", value: raw.map((v) => toStringValue(v)).filter(Boolean) };
      }
      return { type: "rollup", value: toStringValue(raw) || null };
    }

    case "formula": {
      if (
        raw === null ||
        raw === undefined ||
        typeof raw === "string" ||
        typeof raw === "number" ||
        typeof raw === "boolean"
      ) {
        return { type: "formula", value: raw ?? null };
      }
      return { type: "formula", value: toStringValue(raw) || null };
    }

    case "created_time":
    case "last_edited_time":
    case "created_by": {
      const s = toStringValue(raw).trim();
      return { type: targetType, value: s || null } as PropertyValue;
    }
  }
}

export function isPropertyValueEmpty(val: PropertyValue): boolean {
  switch (val.type) {
    case "title":
    case "text":
    case "ai_autofill":
      return val.value.trim() === "";
    case "number":
    case "select":
    case "date":
    case "url":
    case "email":
    case "phone":
    case "created_time":
    case "last_edited_time":
    case "created_by":
      return val.value === null;
    case "checkbox":
      return val.value === false;
    case "multi_select":
    case "person":
    case "files":
    case "relation":
      return val.value.length === 0;
    case "rollup":
      if (Array.isArray(val.value)) return val.value.length === 0;
      return val.value === null || val.value === "";
    case "formula":
      return val.value === null || val.value === "";
  }
}

export function formatNumberProperty(value: number | null, config?: PropertyConfig): string {
  if (value === null) return "";
  const format = config?.format ?? "number";
  if (format === "percent") {
    return `${value}%`;
  }
  if (format === "currency") {
    const currency = config?.currency ?? "USD";
    try {
      return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
    } catch {
      return `$${value}`;
    }
  }
  return String(value);
}
