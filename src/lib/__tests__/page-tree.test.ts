import { describe, expect, it } from "vitest";
import {
  buildBreadcrumbs,
  collectDescendantIds,
  compareFractionalPositions,
  computeAppendPosition,
  computeMovePosition,
  wouldCreateCycle,
  type BreadcrumbNode,
} from "@/lib/page-tree";

describe("fractional-indexing ordering", () => {
  it("appends pages in ascending ASCII order", () => {
    const p1 = computeAppendPosition([]);
    const p2 = computeAppendPosition([{ position: p1 }]);
    const p3 = computeAppendPosition([{ position: p1 }, { position: p2 }]);

    expect(compareFractionalPositions(p1, p2)).toBeLessThan(0);
    expect(compareFractionalPositions(p2, p3)).toBeLessThan(0);
  });

  it("moves a page to the start when afterId is null", () => {
    const siblings = [
      { id: "a", position: "a0" },
      { id: "b", position: "a1" },
      { id: "c", position: "a2" },
    ];
    const newPos = computeMovePosition(siblings, "c", null);
    expect(compareFractionalPositions(newPos, "a0")).toBeLessThan(0);
  });

  it("moves a page between two siblings", () => {
    const siblings = [
      { id: "a", position: "a0" },
      { id: "b", position: "a1" },
      { id: "c", position: "a2" },
    ];
    const newPos = computeMovePosition(siblings, "c", "a");
    expect(compareFractionalPositions("a0", newPos)).toBeLessThan(0);
    expect(compareFractionalPositions(newPos, "a1")).toBeLessThan(0);
  });

  it("moves a page to the end after the last sibling", () => {
    const siblings = [
      { id: "a", position: "a0" },
      { id: "b", position: "a1" },
      { id: "c", position: "a2" },
    ];
    const newPos = computeMovePosition(siblings, "a", "c");
    expect(compareFractionalPositions("a2", newPos)).toBeLessThan(0);
  });

  it("throws when afterId does not exist among destination siblings", () => {
    expect(() => computeMovePosition([{ id: "a", position: "a0" }], "b", "missing")).toThrow(
      /not found/
    );
  });
});

describe("wouldCreateCycle", () => {
  const parentLookup = new Map<string, string | null>([
    ["rootA", null],
    ["childA1", "rootA"],
    ["grandchildA1", "childA1"],
    ["rootB", null],
  ]);

  it("blocks moving a page into itself", () => {
    expect(wouldCreateCycle("rootA", "rootA", parentLookup)).toBe(true);
  });

  it("blocks moving a page into its direct child or deep descendant", () => {
    expect(wouldCreateCycle("rootA", "childA1", parentLookup)).toBe(true);
    expect(wouldCreateCycle("rootA", "grandchildA1", parentLookup)).toBe(true);
  });

  it("allows moving to root, sibling, or another branch", () => {
    expect(wouldCreateCycle("grandchildA1", null, parentLookup)).toBe(false);
    expect(wouldCreateCycle("childA1", "rootB", parentLookup)).toBe(false);
    expect(wouldCreateCycle("rootB", "grandchildA1", parentLookup)).toBe(false);
  });
});

describe("collectDescendantIds & buildBreadcrumbs", () => {
  it("collects root and all nested descendants", () => {
    const nodes = [
      { id: "a", parentId: null },
      { id: "b", parentId: "a" },
      { id: "c", parentId: "b" },
      { id: "d", parentId: "a" },
      { id: "other", parentId: null },
    ];
    expect(collectDescendantIds("a", nodes)).toEqual(["a", "b", "d", "c"]);
  });

  it("builds root-to-leaf breadcrumbs", () => {
    const map = new Map<string, BreadcrumbNode>([
      ["1", { id: "1", title: "Docs", icon: "📚", parentId: null }],
      ["2", { id: "2", title: "Specs", icon: null, parentId: "1" }],
      ["3", { id: "3", title: "M3", icon: "📄", parentId: "2" }],
    ]);

    expect(buildBreadcrumbs("3", map).map((n) => n.id)).toEqual(["1", "2", "3"]);
  });
});
