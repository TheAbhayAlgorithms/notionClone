import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("smoke test: cn utility", () => {
  it("merges tailwind classes and resolves conflicts", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });
});
