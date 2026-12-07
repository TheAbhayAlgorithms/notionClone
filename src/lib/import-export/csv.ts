import Papa from "papaparse";
import { coerceValue, type PropertyType, type PropertyValue } from "@/lib/database-properties";

export interface CsvColumnInference {
  column: string;
  inferredType: PropertyType;
  sampleValues: string[];
}

export interface CsvPreviewResult {
  headers: string[];
  columns: CsvColumnInference[];
  previewRows: Array<Record<string, string>>;
  totalRows: number;
}

export interface CsvColumnMapping {
  column: string;
  propertyName: string;
  type: PropertyType;
  isTitle?: boolean;
}

export interface ParsedCsvRow {
  title: string;
  properties: Record<string, PropertyValue>;
  warnings: string[];
}

function inferColumnType(values: string[]): PropertyType {
  const nonEmpty = values.map((v) => v.trim()).filter((v) => v.length > 0);
  if (nonEmpty.length === 0) return "text";

  if (nonEmpty.every((v) => /^(true|false|yes|no|0|1)$/i.test(v))) {
    return "checkbox";
  }
  if (nonEmpty.every((v) => !Number.isNaN(Number(v.replace(/[$,%]/g, ""))) && /[0-9]/.test(v))) {
    return "number";
  }
  if (nonEmpty.every((v) => /^https?:\/\//i.test(v))) {
    return "url";
  }
  if (nonEmpty.every((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))) {
    return "email";
  }
  if (nonEmpty.every((v) => /^\d{4}-\d{2}-\d{2}/.test(v) || !Number.isNaN(Date.parse(v)))) {
    return "date";
  }

  const unique = new Set(nonEmpty);
  if (nonEmpty.length >= 3 && unique.size <= Math.max(3, Math.floor(nonEmpty.length / 2))) {
    return "select";
  }

  return "text";
}

/**
 * Parses raw CSV text, infers column property types, and returns a preview.
 */
export function previewCsvImport(csvText: string): CsvPreviewResult {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  });

  const headers = (parsed.meta.fields ?? []).filter((h) => h.length > 0);
  const rows = parsed.data ?? [];

  const columns: CsvColumnInference[] = headers.map((col, idx) => {
    const samples = rows
      .slice(0, 20)
      .map((r) => String(r[col] ?? "").trim())
      .filter((v) => v.length > 0);
    return {
      column: col,
      inferredType: idx === 0 ? "title" : inferColumnType(samples),
      sampleValues: samples.slice(0, 3),
    };
  });

  return {
    headers,
    columns,
    previewRows: rows.slice(0, 5),
    totalRows: rows.length,
  };
}

/**
 * Streams/iterates over CSV rows using a column mapping and `coerceValue` for messy data.
 */
export function* iterateMappedCsvRows(
  csvText: string,
  mappings: CsvColumnMapping[],
  propertyIdByName: Map<string, string>
): Generator<ParsedCsvRow> {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  });

  const titleMapping = mappings.find((m) => m.isTitle || m.type === "title") ?? mappings[0];

  for (const rawRow of parsed.data ?? []) {
    const warnings: string[] = [];
    const title = titleMapping ? String(rawRow[titleMapping.column] ?? "").trim() : "Untitled";
    const properties: Record<string, PropertyValue> = {};

    for (const map of mappings) {
      if (map === titleMapping || map.type === "title") continue;
      const propId = propertyIdByName.get(map.propertyName);
      if (!propId) continue;
      const rawVal = rawRow[map.column];
      const cleaned = typeof rawVal === "string" ? rawVal.trim() : rawVal;

      let input: unknown = cleaned;
      if (map.type === "number" && typeof cleaned === "string") {
        input = cleaned.replace(/[$,%\s]/g, "");
      } else if (map.type === "checkbox" && typeof cleaned === "string") {
        input = /^(true|yes|1|x)$/i.test(cleaned);
      } else if (map.type === "multi_select" && typeof cleaned === "string") {
        input = cleaned
          .split(/[,;]/)
          .map((s) => s.trim())
          .filter(Boolean);
      }

      const coerced = coerceValue(map.type, input);
      const hasInput = cleaned !== undefined && cleaned !== null && String(cleaned).length > 0;
      if (coerced.value === null && hasInput) {
        warnings.push(
          `Could not coerce "${String(cleaned)}" into ${map.type} for "${map.propertyName}"`
        );
      } else {
        properties[propId] = coerced;
      }
    }

    yield {
      title: title || "Untitled",
      properties,
      warnings,
    };
  }
}

/**
 * Serializes database properties and rows to CSV using Papa.unparse.
 */
export function databaseToCsv(
  properties: ReadonlyArray<{ id: string; name: string; type: string }>,
  rows: ReadonlyArray<{ title: string; properties: Record<string, unknown> }>
): string {
  const headers = ["Title", ...properties.map((p) => p.name)];
  const data = rows.map((row) => {
    const record: Record<string, string> = { Title: row.title || "Untitled" };
    for (const prop of properties) {
      const val = row.properties[prop.id] as { value?: unknown } | undefined;
      const raw = val?.value;
      if (raw === null || raw === undefined) {
        record[prop.name] = "";
      } else if (Array.isArray(raw)) {
        record[prop.name] = raw.join(", ");
      } else if (typeof raw === "object") {
        record[prop.name] = JSON.stringify(raw);
      } else {
        record[prop.name] = String(raw);
      }
    }
    return record;
  });

  return Papa.unparse({ fields: headers, data });
}
