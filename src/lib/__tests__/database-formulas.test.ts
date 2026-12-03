import { describe, expect, it } from "vitest";
import {
  analyzePropertyDependencies,
  computeRollupValue,
  evaluateFormula,
  parseFormula,
  type FormulaScalar,
} from "@/lib/database-formulas";
import type { PropertyValue } from "@/lib/database-properties";
import type { DbPropertyDTO } from "@/server/services/databases";

const DB_ID = "11111111-1111-4111-8111-111111111111";

describe("formula parser and evaluator", () => {
  const sampleProps = new Map<string, FormulaScalar>([
    ["Price", 10],
    ["Qty", 3],
    ["Discount", 5],
    ["Name", "Widget"],
    ["Active", true],
    ["Due", "2026-12-10"],
  ]);

  const now = new Date("2026-12-03T12:00:00.000Z");

  it("respects arithmetic operator precedence and parentheses", () => {
    expect(evaluateFormula("2 + 3 * 4", sampleProps, now).value).toBe(14);
    expect(evaluateFormula("(2 + 3) * 4", sampleProps, now).value).toBe(20);
    expect(evaluateFormula("-5 + 12 / 3", sampleProps, now).value).toBe(-1);
    expect(
      evaluateFormula('prop("Price") * prop("Qty") - prop("Discount")', sampleProps, now).value
    ).toBe(25);
  });

  it("evaluates comparisons, boolean logic, and conditionals", () => {
    expect(
      evaluateFormula('if(prop("Price") > 5 and prop("Active"), "OK", "NO")', sampleProps, now)
        .value
    ).toBe("OK");
    expect(evaluateFormula('or(prop("Qty") == 1, prop("Qty") == 3)', sampleProps, now).value).toBe(
      true
    );
    expect(evaluateFormula("not(false)", sampleProps, now).value).toBe(true);
  });

  it("evaluates string, math, and date functions", () => {
    expect(
      evaluateFormula('concat(prop("Name"), " x", format(prop("Qty")))', sampleProps, now).value
    ).toBe("Widget x3");
    expect(evaluateFormula('length(prop("Name"))', sampleProps, now).value).toBe(6);
    expect(evaluateFormula('contains(prop("Name"), "idg")', sampleProps, now).value).toBe(true);
    expect(evaluateFormula("round(10 / 3, 2)", sampleProps, now).value).toBe(3.33);
    expect(evaluateFormula('toNumber("42.5") + 0.5', sampleProps, now).value).toBe(43);
    expect(evaluateFormula('dateAdd(prop("Due"), 5, "days")', sampleProps, now).value).toBe(
      "2026-12-15"
    );
    expect(evaluateFormula('dateBetween(prop("Due"), now(), "days")', sampleProps, now).value).toBe(
      6
    );
  });

  it("reports parse and runtime errors cleanly without throwing", () => {
    expect(parseFormula('prop("Price"').error).toBeDefined();
    expect(parseFormula('"unterminated').error).toBeDefined();
    expect(parseFormula("unknownVar + 1").error).toMatch(/Unknown identifier/);
    expect(evaluateFormula("10 / 0", sampleProps, now).error).toMatch(/Division by zero/);
    expect(evaluateFormula("unknownFn(1)", sampleProps, now).error).toMatch(/Unknown function/);
  });
});

describe("dependency graph and cycle detection", () => {
  it("detects direct self-references and multi-node cycles", () => {
    const selfRef: DbPropertyDTO[] = [
      {
        id: "p1",
        databaseId: DB_ID,
        name: "A",
        type: "formula",
        config: { formulaExpression: 'prop("A") + 1' },
        position: "a0",
      },
    ];
    expect(analyzePropertyDependencies(selfRef).cycleError).toMatch(/Circular dependency/);

    const twoCycle: DbPropertyDTO[] = [
      {
        id: "p1",
        databaseId: DB_ID,
        name: "A",
        type: "formula",
        config: { formulaExpression: 'prop("B") + 1' },
        position: "a0",
      },
      {
        id: "p2",
        databaseId: DB_ID,
        name: "B",
        type: "formula",
        config: { formulaExpression: 'prop("A") * 2' },
        position: "a1",
      },
    ];
    expect(analyzePropertyDependencies(twoCycle).cycleError).toMatch(/Circular dependency/);
  });

  it("returns topological evaluation order for valid DAGs", () => {
    const dag: DbPropertyDTO[] = [
      {
        id: "p3",
        databaseId: DB_ID,
        name: "Double",
        type: "formula",
        config: { formulaExpression: 'prop("Sum") * 2' },
        position: "a2",
      },
      {
        id: "p2",
        databaseId: DB_ID,
        name: "Sum",
        type: "formula",
        config: { formulaExpression: 'prop("Base") + 5' },
        position: "a1",
      },
      {
        id: "p1",
        databaseId: DB_ID,
        name: "Base",
        type: "number",
        config: {},
        position: "a0",
      },
    ];
    const res = analyzePropertyDependencies(dag);
    expect(res.cycleError).toBeUndefined();
    expect(res.order.map((p) => p.name)).toEqual(["Base", "Sum", "Double"]);
  });
});

describe("rollup evaluation over 1k rows", () => {
  it("computes all rollup functions accurately over 1,000 linked values", () => {
    const nums: PropertyValue[] = Array.from({ length: 1000 }, (_, i) => ({
      type: "number",
      value: i + 1,
    }));
    expect(computeRollupValue(nums, "count")).toBe(1000);
    expect(computeRollupValue(nums, "count_values")).toBe(1000);
    expect(computeRollupValue(nums, "unique")).toBe(1000);
    expect(computeRollupValue(nums, "sum")).toBe(500500);
    expect(computeRollupValue(nums, "average")).toBe(500.5);
    expect(computeRollupValue(nums, "min")).toBe(1);
    expect(computeRollupValue(nums, "max")).toBe(1000);
    expect(computeRollupValue(nums, "median")).toBe(500.5);

    const checks: PropertyValue[] = Array.from({ length: 1000 }, (_, i) => ({
      type: "checkbox",
      value: i % 4 === 0,
    }));
    expect(computeRollupValue(checks, "percent_checked")).toBe(25);

    const dates: PropertyValue[] = [
      { type: "date", value: { start: "2026-12-10" } },
      { type: "date", value: { start: "2026-12-01" } },
      { type: "date", value: { start: "2026-12-20" } },
    ];
    expect(computeRollupValue(dates, "earliest_date")).toBe("2026-12-01");
    expect(computeRollupValue(dates, "latest_date")).toBe("2026-12-20");

    const texts: PropertyValue[] = [
      { type: "text", value: "A" },
      { type: "text", value: "B" },
    ];
    expect(computeRollupValue(texts, "show_original")).toEqual(["A", "B"]);
  });
});
