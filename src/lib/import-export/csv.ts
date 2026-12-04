import Papa from "papaparse";
import { coerceValue, type PropertyType, type PropertyValue } from "@/lib/database-properties";

export interface CsvColumnInference {
  header: string;
  inferredType: PropertyType | "title";
  samples: string[];
}

export interface CsvPreviewResult {
  headers: string[];
  columns: CsvColumnInference[];
  sampleRows: Record<string, string>[];
  totalRows: number;
}

export interface CsvColumnMapping {
  header: string;
  targetName: string;
  targetType: PropertyType | "title" | "skip";
}

function formatPropertyValueForCsv(val: PropertyValue | undefined): string {
  if (!val) return "";
  switch (val.type) {
    case "text":
    case "select":
    case "url":
    case "email":
    case "phone":
      return val.value ?? "";
    case "number":
      return val.value === null ? "" : String(val.value);
    case "checkbox":
      return val.value ? "true" : "false";
    case "date":
      return val.end ? `${val.start ?? ""} -> ${val.end}` : (val.start ?? "");
    case "multi_select":
      return val.values.join(", ");
    case "person":
      return val.userIds.join(", ");
    case "files":
      return val.files.map((f) => f.url).join(", ");
    case "relation":
      return val.pageIds.join(", ");
    default:
      return "";
  }
}

/**
 * Serializes database rows and properties into a CSV string.
 */
export function databaseToCsv(
  properties: ReadonlyArray<{ id: string; name: string }>,
  rows: ReadonlyArray<{ title: string; properties: Record<string, PropertyValue> }>
): string {
  const headers = ["Title", ...properties.map((p) => p.name)];
  const data = rows.map((row) => [
    row.title || "Untitled",
    ...properties.map((prop) => formatPropertyValueForCsv(row.properties[prop.id])),
  ]);

  return Papa.unparse({ fields: headers, data });
}

function inferSingleColumnType(header: string, nonEmptyValues: string[]): PropertyType | "title" {
  const lower = header.trim().toLowerCase();
  if (lower === "title" || lower === "name") return "title";
  if (nonEmptyValues.length === 0) return "text";

  if (nonEmptyValues.every((v) => /^(true|false|yes|no|0|1)$/i.test(v.trim()))) {
    return "checkbox";
  }

  if (nonEmptyValues.every((v) => /^https?:\/\/\S+$/i.test(v.trim()))) {
    return "url";
  }

  if (nonEmptyValues.every((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()))) {
    return "email";
  }

  if (
    nonEmptyValues.every((v) => {
      const cleaned = v.trim().replace(/[$,%\s]/g, "");
      return cleaned.length > 0 && Number.isFinite(Number(cleaned));
    })
  ) {
    return "number";
  }

  if (
    nonEmptyValues.every((v) => {
      const d = new Date(v.trim());
      return !Number.isNaN(d.getTime()) && /\d{4}|\d{1,2}[/-]\d{1,2}/.test(v);
    })
  ) {
    return "date";
  }

  const distinct = new Set(nonEmptyValues.map((v) => v.trim()));
  if (distinct.size <= 6 && nonEmptyValues.length >= 3) {
    return "select";
  }

  return "text";
}

/**
 * Parses CSV text, infers column types, and returns a preview for mapping UI.
 */
export function inferCsvPreview(csvText: string): CsvPreviewResult {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const headers = parsed.meta.fields ?? [];
  const rows = parsed.data;

  const columns: CsvColumnInference[] = headers.map((header, idx) => {
    const values = rows.map((r) => String(r[header] ?? "").trim()).filter((v) => v.length > 0);
    const inferredType =
      idx === 0 && (header.toLowerCase() === "title" || header.toLowerCase() === "name")
        ? "title"
        : inferSingleColumnType(header, values.slice(0, 50));

    return {
      header,
      inferredType,
      samples: values.slice(0, 3),
    };
  });

  return {
    headers,
    columns,
    sampleRows: rows.slice(0, 5),
    totalRows: rows.length,
  };
}

export interface ParsedCsvRow {
  title: string;
  values: Record<string, PropertyValue>;
}

/**
 * Parses CSV rows using a user-confirmed column mapping and coerces messy values safely.
 */
export function parseCsvRowsWithMapping(
  csvText: string,
  mapping: CsvColumnMapping[]
): { rows: ParsedCsvRow[]; errors: string[] } {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const errors: string[] = [];
  for (const err of parsed.errors) {
    errors.push(`CSV row ${err.row ?? "?"}: ${err.message}`);
  }

  const rows: ParsedCsvRow[] = [];
  const titleCol = mapping.find((m) => m.targetType === "title")?.header ?? mapping[0]?.header;

  parsed.data.forEach((rawRow, idx) => {
    const title = titleCol ? String(rawRow[titleCol] ?? "").trim() || "Untitled" : "Untitled";
    const values: Record<string, PropertyValue> = {};

    for (const col of mapping) {
      if (col.targetType === "skip" || col.targetType === "title") continue;
      const rawVal = String(rawRow[col.header] ?? "").trim();
      if (!rawVal) continue;

      let inputForCoerce: unknown = rawVal;
      if (col.targetType === "number") {
        const cleaned = rawVal.replace(/[$,%\s]/g, "");
        const num = Number(cleaned);
        if (!Number.isFinite(num)) {
          errors.push(`Row ${idx + 1} (${col.header}): could not parse number "${rawVal}"`);
          continue;
        }
        inputForCoerce = num;
      } else if (col.targetType === "checkbox") {
        inputForCoerce = /^(true|yes|1|on)$/i.test(rawVal);
      } else if (col.targetType === "multi_select") {
        inputForCoerce = rawVal
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      } else if (col.targetType === "date") {
        const d = new Date(rawVal);
        if (Number.isNaN(d.getTime())) {
          errors.push(`Row ${idx + 1} (${col.header}): invalid date "${rawVal}"`);
          continue;
        }
        inputForCoerce = d.toISOString().slice(0, 10);
      }

      const coerced = coerceValue(col.targetType, inputForCoerce);
      if (coerced.ok) {
        values[col.targetName] = coerced.value;
      } else {
        errors.push(`Row ${idx + 1} (${col.header}): ${coerced.error}`);
      }
    }

    rows.push({ title, values });
  });

  return { rows, errors };
}
