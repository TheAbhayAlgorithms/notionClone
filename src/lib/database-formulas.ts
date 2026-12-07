import {
  isPropertyValueEmpty,
  type PropertyValue,
  type RollupFunction,
} from "@/lib/database-properties";
import type { DbPropertyDTO } from "@/server/services/databases";

/**
 * COMPUTED PROPERTY FILTER/SORT TRADE-OFF NOTE:
 * Rollups and formulas are evaluated in TypeScript (never `eval()`), and their results
 * are materialized into `pages.properties[propertyId]` JSONB on every row write, relation
 * link change, or computed-property config update.
 *
 * Trade-off:
 * - Pros: M8's parameterized SQL query builder filters and sorts computed columns directly
 *   in PostgreSQL with zero N+1 queries and <300ms latency at 10k rows.
 * - Cons: Writes to a referenced row or relation trigger a synchronous/batched recomputation
 *   of dependent rows' materialized JSONB cache. For read-time freshness, `getDatabase`
 *   also computes rollups & formulas with batched queries (1 `page_relations` query + 1
 *   target-rows query).
 */

export type FormulaScalar = string | number | boolean | null;

export const FORMULA_FUNCTIONS = [
  "if",
  "and",
  "or",
  "not",
  "concat",
  "length",
  "contains",
  "round",
  "toNumber",
  "now",
  "dateAdd",
  "dateBetween",
  "format",
  "prop",
] as const;

type TokenType =
  "number" | "string" | "boolean" | "ident" | "op" | "lparen" | "rparen" | "comma" | "eof";

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

export type FormulaAstNode =
  | { kind: "literal"; value: FormulaScalar }
  | { kind: "unary"; op: "-" | "!"; arg: FormulaAstNode }
  | {
      kind: "binary";
      op: "+" | "-" | "*" | "/" | "%" | "==" | "!=" | ">" | ">=" | "<" | "<=" | "and" | "or";
      left: FormulaAstNode;
      right: FormulaAstNode;
    }
  | { kind: "call"; name: string; args: FormulaAstNode[] };

export interface ParsedFormula {
  ast: FormulaAstNode | null;
  referencedPropNames: string[];
  error?: string;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    const start = i;

    if (ch === "(") {
      tokens.push({ type: "lparen", value: "(", pos: start });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen", value: ")", pos: start });
      i += 1;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma", value: ",", pos: start });
      i += 1;
      continue;
    }

    // Two-char operators
    const two = input.slice(i, i + 2);
    if (
      two === "==" ||
      two === "!=" ||
      two === ">=" ||
      two === "<=" ||
      two === "&&" ||
      two === "||"
    ) {
      tokens.push({ type: "op", value: two, pos: start });
      i += 2;
      continue;
    }

    // Single-char operators
    if ("+-*/%><!".includes(ch)) {
      tokens.push({ type: "op", value: ch, pos: start });
      i += 1;
      continue;
    }

    // String literal ("..." or '...')
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      let str = "";
      let closed = false;
      while (i < input.length) {
        const cur = input[i]!;
        if (cur === "\\" && i + 1 < input.length) {
          const next = input[i + 1]!;
          if (next === "n") str += "\n";
          else if (next === "t") str += "\t";
          else str += next;
          i += 2;
          continue;
        }
        if (cur === quote) {
          closed = true;
          i += 1;
          break;
        }
        str += cur;
        i += 1;
      }
      if (!closed) {
        throw new Error(`Unterminated string literal at position ${start}`);
      }
      tokens.push({ type: "string", value: str, pos: start });
      continue;
    }

    // Number literal
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(input[i + 1] ?? ""))) {
      let numStr = "";
      let seenDot = false;
      while (i < input.length) {
        const cur = input[i]!;
        if (cur === "." && !seenDot) {
          seenDot = true;
          numStr += cur;
          i += 1;
        } else if (/[0-9]/.test(cur)) {
          numStr += cur;
          i += 1;
        } else {
          break;
        }
      }
      tokens.push({ type: "number", value: numStr, pos: start });
      continue;
    }

    // Identifiers & keywords
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = "";
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i]!)) {
        ident += input[i]!;
        i += 1;
      }
      if (ident === "true" || ident === "false") {
        tokens.push({ type: "boolean", value: ident, pos: start });
      } else if (ident === "and" || ident === "or" || ident === "not") {
        tokens.push({ type: "op", value: ident, pos: start });
      } else {
        tokens.push({ type: "ident", value: ident, pos: start });
      }
      continue;
    }

    throw new Error(`Unexpected character '${ch}' at position ${start}`);
  }

  tokens.push({ type: "eof", value: "", pos: i });
  return tokens;
}

class FormulaParser {
  private idx = 0;
  readonly referencedProps = new Set<string>();

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.idx] ?? { type: "eof", value: "", pos: 0 };
  }

  private consume(): Token {
    const tok = this.peek();
    this.idx += 1;
    return tok;
  }

  parse(): FormulaAstNode {
    const node = this.parseOr();
    if (this.peek().type !== "eof") {
      throw new Error(`Unexpected token '${this.peek().value}' at position ${this.peek().pos}`);
    }
    return node;
  }

  private parseOr(): FormulaAstNode {
    let left = this.parseAnd();
    while (
      this.peek().type === "op" &&
      (this.peek().value === "or" || this.peek().value === "||")
    ) {
      this.consume();
      const right = this.parseAnd();
      left = { kind: "binary", op: "or", left, right };
    }
    return left;
  }

  private parseAnd(): FormulaAstNode {
    let left = this.parseEquality();
    while (
      this.peek().type === "op" &&
      (this.peek().value === "and" || this.peek().value === "&&")
    ) {
      this.consume();
      const right = this.parseEquality();
      left = { kind: "binary", op: "and", left, right };
    }
    return left;
  }

  private parseEquality(): FormulaAstNode {
    let left = this.parseComparison();
    while (
      this.peek().type === "op" &&
      (this.peek().value === "==" || this.peek().value === "!=")
    ) {
      const op = this.consume().value as "==" | "!=";
      const right = this.parseComparison();
      left = { kind: "binary", op, left, right };
    }
    return left;
  }

  private parseComparison(): FormulaAstNode {
    let left = this.parseAdditive();
    while (
      this.peek().type === "op" &&
      (this.peek().value === ">" ||
        this.peek().value === ">=" ||
        this.peek().value === "<" ||
        this.peek().value === "<=")
    ) {
      const op = this.consume().value as ">" | ">=" | "<" | "<=";
      const right = this.parseAdditive();
      left = { kind: "binary", op, left, right };
    }
    return left;
  }

  private parseAdditive(): FormulaAstNode {
    let left = this.parseMultiplicative();
    while (this.peek().type === "op" && (this.peek().value === "+" || this.peek().value === "-")) {
      const op = this.consume().value as "+" | "-";
      const right = this.parseMultiplicative();
      left = { kind: "binary", op, left, right };
    }
    return left;
  }

  private parseMultiplicative(): FormulaAstNode {
    let left = this.parseUnary();
    while (
      this.peek().type === "op" &&
      (this.peek().value === "*" || this.peek().value === "/" || this.peek().value === "%")
    ) {
      const op = this.consume().value as "*" | "/" | "%";
      const right = this.parseUnary();
      left = { kind: "binary", op, left, right };
    }
    return left;
  }

  private parseUnary(): FormulaAstNode {
    const tok = this.peek();
    if (tok.type === "op" && (tok.value === "-" || tok.value === "!" || tok.value === "not")) {
      this.consume();
      const arg = this.parseUnary();
      return { kind: "unary", op: tok.value === "-" ? "-" : "!", arg };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): FormulaAstNode {
    const tok = this.peek();

    if (tok.type === "number") {
      this.consume();
      return { kind: "literal", value: Number(tok.value) };
    }
    if (tok.type === "string") {
      this.consume();
      return { kind: "literal", value: tok.value };
    }
    if (tok.type === "boolean") {
      this.consume();
      return { kind: "literal", value: tok.value === "true" };
    }
    if (tok.type === "lparen") {
      this.consume();
      const expr = this.parseOr();
      if (this.peek().type !== "rparen") {
        throw new Error(`Expected ')' at position ${this.peek().pos}`);
      }
      this.consume();
      return expr;
    }
    if (
      tok.type === "ident" ||
      (tok.type === "op" &&
        (tok.value === "and" || tok.value === "or" || tok.value === "not") &&
        this.tokens[this.idx + 1]?.type === "lparen")
    ) {
      this.consume();
      if (this.peek().type !== "lparen") {
        throw new Error(
          `Unknown identifier '${tok.value}'. Use prop("${tok.value}") for properties.`
        );
      }
      this.consume(); // (
      const args: FormulaAstNode[] = [];
      if (this.peek().type !== "rparen") {
        args.push(this.parseOr());
        while (this.peek().type === "comma") {
          this.consume();
          args.push(this.parseOr());
        }
      }
      if (this.peek().type !== "rparen") {
        throw new Error(`Expected ')' after arguments to ${tok.value}()`);
      }
      this.consume();

      if (tok.value === "prop") {
        if (args.length !== 1 || args[0]?.kind !== "literal" || typeof args[0].value !== "string") {
          throw new Error('prop() requires a single string literal, e.g. prop("Price")');
        }
        this.referencedProps.add(args[0].value);
      }

      return { kind: "call", name: tok.value, args };
    }

    throw new Error(`Expected expression at position ${tok.pos}`);
  }
}

/**
 * Parses a formula expression into an AST and collects referenced property names.
 * Never uses eval() or dynamic code execution.
 */
export function parseFormula(expression: string): ParsedFormula {
  const trimmed = expression.trim();
  if (!trimmed) {
    return { ast: null, referencedPropNames: [] };
  }
  try {
    const tokens = tokenize(trimmed);
    const parser = new FormulaParser(tokens);
    const ast = parser.parse();
    return {
      ast,
      referencedPropNames: [...parser.referencedProps],
    };
  } catch (err) {
    return {
      ast: null,
      referencedPropNames: [],
      error: err instanceof Error ? err.message : "Invalid formula",
    };
  }
}

function toTruthy(val: FormulaScalar): boolean {
  if (val === null) return false;
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0 && !Number.isNaN(val);
  return val.length > 0;
}

function toNum(val: FormulaScalar): number {
  if (val === null) return 0;
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "boolean") return val ? 1 : 0;
  const parsed = Number(val.trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

function toStr(val: FormulaScalar): string {
  if (val === null) return "";
  return String(val);
}

function toDateMs(val: FormulaScalar): number | null {
  if (val === null || typeof val === "boolean") return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  const ms = Date.parse(val);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Converts a PropertyValue into a formula scalar for evaluation.
 */
export function propertyValueToScalar(val: PropertyValue | undefined): FormulaScalar {
  if (!val) return null;
  switch (val.type) {
    case "title":
    case "text":
    case "ai_autofill":
      return val.value;
    case "number":
    case "checkbox":
    case "url":
    case "email":
    case "phone":
    case "select":
    case "created_time":
    case "last_edited_time":
    case "created_by":
    case "formula":
      return val.value;
    case "date":
      return val.value?.start ?? null;
    case "multi_select":
    case "person":
    case "relation":
      return val.value.join(", ");
    case "files":
      return val.value.map((f) => f.name).join(", ");
    case "rollup":
      if (Array.isArray(val.value)) return val.value.join(", ");
      return val.value;
  }
}

function evalAst(
  node: FormulaAstNode,
  propValuesByName: ReadonlyMap<string, FormulaScalar>,
  now: Date
): FormulaScalar {
  switch (node.kind) {
    case "literal":
      return node.value;

    case "unary": {
      const arg = evalAst(node.arg, propValuesByName, now);
      if (node.op === "-") return -toNum(arg);
      return !toTruthy(arg);
    }

    case "binary": {
      if (node.op === "and") {
        const left = evalAst(node.left, propValuesByName, now);
        if (!toTruthy(left)) return false;
        return toTruthy(evalAst(node.right, propValuesByName, now));
      }
      if (node.op === "or") {
        const left = evalAst(node.left, propValuesByName, now);
        if (toTruthy(left)) return true;
        return toTruthy(evalAst(node.right, propValuesByName, now));
      }

      const left = evalAst(node.left, propValuesByName, now);
      const right = evalAst(node.right, propValuesByName, now);

      switch (node.op) {
        case "+":
          if (typeof left === "string" || typeof right === "string") {
            return `${toStr(left)}${toStr(right)}`;
          }
          return toNum(left) + toNum(right);
        case "-":
          return toNum(left) - toNum(right);
        case "*":
          return toNum(left) * toNum(right);
        case "/": {
          const denom = toNum(right);
          if (denom === 0) throw new Error("Division by zero");
          return toNum(left) / denom;
        }
        case "%": {
          const denom = toNum(right);
          if (denom === 0) throw new Error("Modulo by zero");
          return toNum(left) % denom;
        }
        case "==":
          return left === right;
        case "!=":
          return left !== right;
        case ">":
          return toNum(left) > toNum(right);
        case ">=":
          return toNum(left) >= toNum(right);
        case "<":
          return toNum(left) < toNum(right);
        case "<=":
          return toNum(left) <= toNum(right);
      }
    }

    case "call": {
      const name = node.name;
      if (name === "prop") {
        const propName = String((node.args[0] as { kind: "literal"; value: string }).value);
        return propValuesByName.get(propName) ?? null;
      }
      if (name === "if") {
        if (node.args.length !== 3) throw new Error("if() expects 3 arguments");
        const cond = evalAst(node.args[0]!, propValuesByName, now);
        return toTruthy(cond)
          ? evalAst(node.args[1]!, propValuesByName, now)
          : evalAst(node.args[2]!, propValuesByName, now);
      }
      if (name === "and") {
        for (const a of node.args) {
          if (!toTruthy(evalAst(a, propValuesByName, now))) return false;
        }
        return true;
      }
      if (name === "or") {
        for (const a of node.args) {
          if (toTruthy(evalAst(a, propValuesByName, now))) return true;
        }
        return false;
      }
      if (name === "not") {
        if (node.args.length !== 1) throw new Error("not() expects 1 argument");
        return !toTruthy(evalAst(node.args[0]!, propValuesByName, now));
      }
      if (name === "concat") {
        return node.args.map((a) => toStr(evalAst(a, propValuesByName, now))).join("");
      }
      if (name === "length") {
        if (node.args.length !== 1) throw new Error("length() expects 1 argument");
        return toStr(evalAst(node.args[0]!, propValuesByName, now)).length;
      }
      if (name === "contains") {
        if (node.args.length !== 2) throw new Error("contains() expects 2 arguments");
        const hay = toStr(evalAst(node.args[0]!, propValuesByName, now));
        const needle = toStr(evalAst(node.args[1]!, propValuesByName, now));
        return hay.toLowerCase().includes(needle.toLowerCase());
      }
      if (name === "round") {
        if (node.args.length < 1 || node.args.length > 2) {
          throw new Error("round() expects 1 or 2 arguments");
        }
        const n = toNum(evalAst(node.args[0]!, propValuesByName, now));
        const digits = node.args[1]
          ? Math.max(0, Math.floor(toNum(evalAst(node.args[1], propValuesByName, now))))
          : 0;
        const factor = 10 ** digits;
        return Math.round(n * factor) / factor;
      }
      if (name === "toNumber") {
        if (node.args.length !== 1) throw new Error("toNumber() expects 1 argument");
        return toNum(evalAst(node.args[0]!, propValuesByName, now));
      }
      if (name === "now") {
        return now.toISOString();
      }
      if (name === "dateAdd") {
        if (node.args.length !== 3) throw new Error("dateAdd() expects 3 arguments");
        const baseMs = toDateMs(evalAst(node.args[0]!, propValuesByName, now));
        const amount = toNum(evalAst(node.args[1]!, propValuesByName, now));
        const unit = toStr(evalAst(node.args[2]!, propValuesByName, now)).toLowerCase();
        if (baseMs === null) return null;
        const d = new Date(baseMs);
        if (unit === "days" || unit === "day") d.setUTCDate(d.getUTCDate() + amount);
        else if (unit === "weeks" || unit === "week") d.setUTCDate(d.getUTCDate() + amount * 7);
        else if (unit === "months" || unit === "month") d.setUTCMonth(d.getUTCMonth() + amount);
        else if (unit === "years" || unit === "year") d.setUTCFullYear(d.getUTCFullYear() + amount);
        else if (unit === "hours" || unit === "hour") d.setUTCHours(d.getUTCHours() + amount);
        else throw new Error(`Unsupported dateAdd unit '${unit}'`);
        return d.toISOString().slice(0, 10);
      }
      if (name === "dateBetween") {
        if (node.args.length !== 3) throw new Error("dateBetween() expects 3 arguments");
        const aMs = toDateMs(evalAst(node.args[0]!, propValuesByName, now));
        const bMs = toDateMs(evalAst(node.args[1]!, propValuesByName, now));
        const unit = toStr(evalAst(node.args[2]!, propValuesByName, now)).toLowerCase();
        if (aMs === null || bMs === null) return null;
        const diffMs = aMs - bMs;
        if (unit === "days" || unit === "day") return Math.trunc(diffMs / 86400000);
        if (unit === "hours" || unit === "hour") return Math.trunc(diffMs / 3600000);
        if (unit === "weeks" || unit === "week") return Math.trunc(diffMs / (86400000 * 7));
        throw new Error(`Unsupported dateBetween unit '${unit}'`);
      }
      if (name === "format") {
        if (node.args.length !== 1) throw new Error("format() expects 1 argument");
        return toStr(evalAst(node.args[0]!, propValuesByName, now));
      }

      throw new Error(`Unknown function '${name}()'`);
    }
  }
}

export function evaluateFormula(
  expression: string,
  propValuesByName: ReadonlyMap<string, FormulaScalar>,
  now: Date = new Date()
): { value: FormulaScalar; error?: string } {
  const parsed = parseFormula(expression);
  if (parsed.error) return { value: null, error: parsed.error };
  if (!parsed.ast) return { value: null };

  try {
    const value = evalAst(parsed.ast, propValuesByName, now);
    return { value };
  } catch (err) {
    return {
      value: null,
      error: err instanceof Error ? err.message : "Formula evaluation error",
    };
  }
}

/**
 * Computes a rollup summary over target property values from linked rows.
 */
export function computeRollupValue(
  targetValues: ReadonlyArray<PropertyValue | undefined>,
  fn: RollupFunction
): FormulaScalar | string[] {
  switch (fn) {
    case "count":
      return targetValues.length;

    case "count_values":
      return targetValues.filter((v) => v && !isPropertyValueEmpty(v)).length;

    case "unique": {
      const seen = new Set<string>();
      for (const v of targetValues) {
        if (!v || isPropertyValueEmpty(v)) continue;
        const s = propertyValueToScalar(v);
        if (s !== null && String(s).trim() !== "") seen.add(String(s));
      }
      return seen.size;
    }

    case "sum":
    case "average":
    case "min":
    case "max":
    case "median": {
      const nums: number[] = [];
      for (const v of targetValues) {
        if (v?.type === "number" && v.value !== null && Number.isFinite(v.value)) {
          nums.push(v.value);
        }
      }
      if (nums.length === 0) return fn === "sum" ? 0 : null;
      if (fn === "sum") return nums.reduce((a, b) => a + b, 0);
      if (fn === "average") return nums.reduce((a, b) => a + b, 0) / nums.length;
      if (fn === "min") return Math.min(...nums);
      if (fn === "max") return Math.max(...nums);
      const sorted = [...nums].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
    }

    case "percent_checked": {
      if (targetValues.length === 0) return 0;
      const checked = targetValues.filter((v) => v?.type === "checkbox" && v.value).length;
      return Math.round((checked / targetValues.length) * 100);
    }

    case "earliest_date":
    case "latest_date": {
      const dates: string[] = [];
      for (const v of targetValues) {
        if (v?.type === "date" && v.value?.start) dates.push(v.value.start);
        else if ((v?.type === "created_time" || v?.type === "last_edited_time") && v.value) {
          dates.push(v.value.slice(0, 10));
        }
      }
      if (dates.length === 0) return null;
      dates.sort();
      return fn === "earliest_date" ? dates[0]! : dates[dates.length - 1]!;
    }

    case "show_original": {
      const items: string[] = [];
      for (const v of targetValues) {
        if (!v || isPropertyValueEmpty(v)) continue;
        const s = propertyValueToScalar(v);
        if (s !== null && String(s).trim() !== "") items.push(String(s));
      }
      return items;
    }
  }
}

/**
 * Detects circular dependencies between formula/rollup properties in a database
 * and returns a topological evaluation order (or an error message if a cycle exists).
 */
export function analyzePropertyDependencies(properties: ReadonlyArray<DbPropertyDTO>): {
  order: DbPropertyDTO[];
  cycleError?: string;
} {
  const byId = new Map<string, DbPropertyDTO>();
  const byName = new Map<string, DbPropertyDTO>();
  for (const p of properties) {
    byId.set(p.id, p);
    byName.set(p.name, p);
  }

  // Adjacency list: propId -> Set<dependencyPropId>
  const deps = new Map<string, Set<string>>();
  for (const p of properties) {
    const set = new Set<string>();
    if (p.type === "formula" && p.config.formulaExpression) {
      const parsed = parseFormula(p.config.formulaExpression);
      for (const refName of parsed.referencedPropNames) {
        const target = byName.get(refName);
        if (target) set.add(target.id);
      }
    } else if (p.type === "rollup") {
      if (p.config.rollupRelationPropertyId) set.add(p.config.rollupRelationPropertyId);
      if (p.config.rollupTargetPropertyId && byId.has(p.config.rollupTargetPropertyId)) {
        set.add(p.config.rollupTargetPropertyId);
      }
    }
    deps.set(p.id, set);
  }

  const state = new Map<string, "visiting" | "visited">();
  const order: DbPropertyDTO[] = [];

  function dfs(propId: string, stack: string[]): string | undefined {
    const curState = state.get(propId);
    if (curState === "visited") return undefined;
    if (curState === "visiting") {
      const cycleStart = stack.indexOf(propId);
      const names = [...stack.slice(cycleStart), propId].map((id) => byId.get(id)?.name ?? id);
      return `Circular dependency detected: ${names.join(" → ")}`;
    }

    state.set(propId, "visiting");
    stack.push(propId);
    for (const depId of deps.get(propId) ?? []) {
      const err = dfs(depId, stack);
      if (err) return err;
    }
    stack.pop();
    state.set(propId, "visited");
    const prop = byId.get(propId);
    if (prop) order.push(prop);
    return undefined;
  }

  for (const p of properties) {
    const err = dfs(p.id, []);
    if (err) return { order: [], cycleError: err };
  }

  return { order };
}
