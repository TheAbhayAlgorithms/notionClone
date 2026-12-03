import { describe, expect, it } from "vitest";
import {
  coerceValue,
  formatNumberProperty,
  isPropertyValueEmpty,
  PROPERTY_TYPES,
  propertyValueSchema,
} from "@/lib/database-properties";

describe("coerceValue across all property types", () => {
  it("validates every PropertyType output against propertyValueSchema", () => {
    const sampleInputs: unknown[] = [
      "42",
      42,
      true,
      null,
      "https://example.com",
      "alice@example.com",
      "2026-12-03",
      ["opt1", "opt2"],
    ];

    for (const targetType of PROPERTY_TYPES) {
      for (const input of sampleInputs) {
        const result = coerceValue(targetType, input);
        expect(result.type).toBe(targetType);
        expect(() => propertyValueSchema.parse(result)).not.toThrow();
      }
    }
  });

  it("keeps data when converting between compatible types", () => {
    expect(coerceValue("text", { type: "number", value: 99 })).toEqual({
      type: "text",
      value: "99",
    });
    expect(coerceValue("number", { type: "text", value: "$125.50" })).toEqual({
      type: "number",
      value: 125.5,
    });
    expect(coerceValue("checkbox", { type: "text", value: "yes" })).toEqual({
      type: "checkbox",
      value: true,
    });
    expect(coerceValue("multi_select", { type: "text", value: "alpha, beta" })).toEqual({
      type: "multi_select",
      value: ["alpha", "beta"],
    });
    expect(coerceValue("select", { type: "multi_select", value: ["optA", "optB"] })).toEqual({
      type: "select",
      value: "optA",
    });
    expect(coerceValue("date", "2026-12-03")).toEqual({
      type: "date",
      value: { start: "2026-12-03", includeTime: false },
    });
  });

  it("returns null/empty for incompatible values without throwing", () => {
    expect(coerceValue("number", "not-a-number")).toEqual({ type: "number", value: null });
    expect(coerceValue("url", "not a url")).toEqual({ type: "url", value: null });
    expect(coerceValue("email", "bad-email")).toEqual({ type: "email", value: null });
    expect(coerceValue("phone", "abc")).toEqual({ type: "phone", value: null });
    expect(coerceValue("date", "invalid-date")).toEqual({ type: "date", value: null });
  });

  it("detects empty values and formats numbers", () => {
    expect(isPropertyValueEmpty({ type: "text", value: "  " })).toBe(true);
    expect(isPropertyValueEmpty({ type: "checkbox", value: false })).toBe(true);
    expect(isPropertyValueEmpty({ type: "number", value: 0 })).toBe(false);
    expect(formatNumberProperty(75, { format: "percent" })).toBe("75%");
    expect(formatNumberProperty(12, { format: "currency", currency: "USD" })).toBe("$12.00");
  });
});
