import { describe, expect, it } from "vitest";
import { check, identifiers, parseCondition, ConditionError } from "@/modules/playbook/conditions";

describe("condition language (ENG-04)", () => {
  it("evaluates the real estate positive rule", () => {
    const rule = "interested && budget >= 8000000 && timeline_months <= 3";
    expect(check(rule, { interested: true, budget: 12000000, timeline_months: 2 })).toBe(true);
    expect(check(rule, { interested: true, budget: 5000000, timeline_months: 2 })).toBe(false);
  });
  it("treats missing values as false in comparisons instead of crashing", () => {
    expect(check("budget >= 100", {})).toBe(false);
  });
  it("handles not, or, brackets, strings", () => {
    expect(check('!(outcome == "negative") || wrong_number', { outcome: "positive" })).toBe(true);
    expect(check("!interested || wrong_number", { interested: false })).toBe(true);
  });
  it("lists identifiers for validation", () => {
    expect([...identifiers(parseCondition("a && b.c > 2 || !d"))].sort()).toEqual(["a", "b.c", "d"]);
  });
  it("rejects bad input with a readable message", () => {
    expect(() => parseCondition("budget >=")).toThrow(ConditionError);
    expect(() => parseCondition("budget ; 3")).toThrow(/Unexpected character/);
    expect(() => parseCondition("(a && b")).toThrow(/closing bracket/);
  });
});
