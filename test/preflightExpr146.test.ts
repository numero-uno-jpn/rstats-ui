import { describe, expect, it } from "vitest";
import {
  evaluatePreflightExpression, parsePreflightExpression, PREFLIGHT_UNKNOWN,
  preflightUiFunction,
} from "../src/index.js";
import type { ResolvedUiDefinition, UiPreflightConditionMetadata } from "../src/index.js";

describe("preflight expression interpreter (rStats-CS 1.46 specification)", () => {
  it("parses and evaluates precedence, parentheses, unary operators and arithmetic", () => {
    expect(evaluatePreflightExpression("x + 2 * 3 == 7", { x: 1 })).toBe(true);
    expect(evaluatePreflightExpression("(x - 5) / 2 == -2", { x: 1 })).toBe(true);
    expect(evaluatePreflightExpression("-x < 0", { x: 2 })).toBe(true);
    expect(evaluatePreflightExpression("x / 0 > 1", { x: 2 })).toBeUndefined();
    expect(evaluatePreflightExpression("x + 1 > 1", { x: "2" })).toBeUndefined();
    expect(evaluatePreflightExpression("x + 1 > 1", { x: Number.NaN })).toBeUndefined();
  });

  it("supports the approved predicate vocabulary", () => {
    expect(evaluatePreflightExpression("length(x) == 3", { x: [1, 2, 3] })).toBe(true);
    expect(evaluatePreflightExpression("isFinite(x)", { x: 0.39 })).toBe(true);
    expect(evaluatePreflightExpression("allFinite(x)", { x: [1, 2] })).toBe(true);
    expect(evaluatePreflightExpression("allNonNegativeFinite(x)", { x: [0, 2] })).toBe(true);
    expect(evaluatePreflightExpression("isInteger(x)", { x: 2 })).toBe(true);
    expect(evaluatePreflightExpression("allInteger(x)", { x: [1, 2] })).toBe(true);
    expect(evaluatePreflightExpression("sameLength(a, b)", { a: [1], b: [2] })).toBe(true);
    expect(evaluatePreflightExpression("countDistinct(x) == 2", { x: ["a", "b", "a"] })).toBe(true);
    expect(evaluatePreflightExpression("allMissing(x)", { x: [Number.NaN, null] })).toBe(true);
    expect(evaluatePreflightExpression("anyMissing(x)", { x: [1, null] })).toBe(true);
    expect(evaluatePreflightExpression("anyDuplicated(x)", { x: [1, 2, 1] })).toBe(true);
    expect(evaluatePreflightExpression("countNonZero(x) == 2", { x: [0, 1, 2, 0] })).toBe(true);
    expect(evaluatePreflightExpression("countFinite(x) == 2", { x: [1, Number.NaN, Infinity, 2] })).toBe(true);
    expect(evaluatePreflightExpression("anyGreater(a, b)", { a: [1, 4], b: [2, 3] })).toBe(true);
    expect(evaluatePreflightExpression("isGiven(options.x)", { options: { x: null } })).toBe(true);
    expect(evaluatePreflightExpression("isGiven(options.x)", { options: {} })).toBe(false);
    expect(evaluatePreflightExpression("allFinite(x)", { x: [[1, 2], [3, Infinity]] })).toBe(false);
    expect(evaluatePreflightExpression("allInteger(x)", { x: [1, 2.5] })).toBe(false);
    expect(evaluatePreflightExpression("sameLength(a, b)", { a: [1, 2], b: [1] })).toBe(false);
    expect(evaluatePreflightExpression("countNonZero(x)", { x: [0, 1, 2, 0, Number.NaN, null] })).toBe(2);
    expect(evaluatePreflightExpression("anyDuplicated(x)", { x: [Number.NaN, Number.NaN] })).toBe(true);
    expect(evaluatePreflightExpression("anyDuplicated(x)", { x: [0, -0] })).toBe(false);
    expect(evaluatePreflightExpression("anyDuplicated(x)", { x: [0, 0] })).toBe(true);
    expect(evaluatePreflightExpression("countFinite(x)", { x: [[1, 2], [Number.NaN, 3]] })).toBe(3);
    expect(evaluatePreflightExpression("countFinite(x)", { x: [1, "2"] })).toBeUndefined();
    expect(evaluatePreflightExpression("anyGreater(a, b)", { a: [1, 2], b: [2, 3] })).toBe(false);
    expect(evaluatePreflightExpression("isGiven(options.x)", { options: { x: undefined } })).toBe(false);
    expect(evaluatePreflightExpression("length(x) == 1", { x: 2 })).toBe(true);
    expect(evaluatePreflightExpression("options.x == null", { options: {} })).toBe(true);
    expect(evaluatePreflightExpression("options.x != null", { options: {} })).toBe(false);
    expect(evaluatePreflightExpression("anyMissing(x)", { x: [[1, Number.NaN], [2, 3]] })).toBe(true);
    expect(evaluatePreflightExpression("anyMissing(x)", { x: "not-a-list" })).toBeUndefined();
    expect(evaluatePreflightExpression("not isFinite(x)", { x: "0.39" })).toBe(true);
    expect(evaluatePreflightExpression("not isFinite(x)", { x: Infinity })).toBe(true);
    expect(evaluatePreflightExpression("allNonNegativeFinite(x)", { x: -1 })).toBe(false);
    expect(evaluatePreflightExpression("countNonZero(x)", { x: 0 })).toBe(0);
    expect(evaluatePreflightExpression("countNonZero(x)", { x: 2 })).toBe(1);
    expect(evaluatePreflightExpression("not allFinite(x) and not anyMissing(x)", { x: [1, Infinity] })).toBe(true);
    expect(evaluatePreflightExpression("not allFinite(x) and not anyMissing(x)", { x: [1, Number.NaN] })).toBe(false);
    expect(evaluatePreflightExpression("x + 1 > 1", { x: Infinity })).toBeUndefined();
  });

  it("uses three-valued logic and the agreed omitted/unknown input rules", () => {
    expect(evaluatePreflightExpression("length(missing) < 2", {})).toBeUndefined();
    expect(evaluatePreflightExpression("not allFinite(options.weights)", { options: {} }, { requires: ["options.weights"] })).toBe(false);
    expect(evaluatePreflightExpression("not allFinite(options.weights)", { options: { weights: undefined } }, { requires: ["options.weights"] })).toBe(false);
    expect(evaluatePreflightExpression("not allFinite(options.weights)", { options: { weights: PREFLIGHT_UNKNOWN } }, { requires: ["options.weights"] })).toBeUndefined();
    expect(evaluatePreflightExpression("false and missing", {})).toBe(false);
    expect(evaluatePreflightExpression("true or missing", {})).toBe(true);
    expect(evaluatePreflightExpression("options.x == null", { options: {} })).toBe(true);
    expect(evaluatePreflightExpression("options.x != null", { options: { x: 2 } })).toBe(true);
    expect(evaluatePreflightExpression("anyGreater(a, b)", { a: [1, Number.NaN], b: [2, 3] })).toBeUndefined();
  });

  it("rejects unapproved calls, unsafe paths and malformed expressions", () => {
    expect(() => parsePreflightExpression("process.exit()")).toThrow(SyntaxError);
    expect(() => parsePreflightExpression("value.constructor")).toThrow(SyntaxError);
    expect(() => parsePreflightExpression("unknownPredicate(value)")).toThrow(/Unsupported predicate/);
    expect(() => parsePreflightExpression("x +")).toThrow(SyntaxError);
    expect(() => parsePreflightExpression("")).toThrow(SyntaxError);
  });
});

describe("preflight condition integration", () => {
  const condition = (extra: Partial<UiPreflightConditionMetadata> = {}): UiPreflightConditionMetadata => ({
    when: "invalid-values", overloads: ["sig-01"], expression: "length(values.x) < 2",
    status: "verified", ...extra,
  });
  const definition = (conditions: readonly UiPreflightConditionMetadata[]): ResolvedUiDefinition => ({
    functionId: "test", name: "test", description: "", areas: [], uiRole: "analysis",
    overloadId: "sig-01", overloadIds: ["sig-01"], signature: "", parameters: [],
    controls: [
      { path: "x", widget: "array", source: "test", label: "x", help: "", required: false, order: 0 },
      { path: "options", widget: "group", source: "test", label: "options", help: "", required: false, order: 1 },
      { path: "options.weights", widget: "array", source: "test", label: "weights", help: "", required: false, order: 2 },
    ], initialValues: {}, preflightConditions: conditions,
  });

  it("emits verified conditions as errors and other authored conditions as warnings", () => {
    const result = preflightUiFunction(definition([
      condition(),
      condition({ when: "reviewed-rule", status: "reviewed", expression: "length(values.x) < 3" }),
      condition({ when: "pending-rule", status: "pending", expression: "length(values.x) < 4" }),
    ]), { x: [1] }, { estimateDataUsage: false });
    expect(result.findings.map((item) => item.severity)).toEqual(["error", "warning", "warning"]);
    expect(result.ok).toBe(false);
    expect(result.complete).toBe(true);
  });

  it("omits false conditions and reports undecidable conditions as unknown", () => {
    const result = preflightUiFunction(definition([
      condition({ when: "false-rule", expression: "length(values.x) < 1" }),
      condition({ when: "unknown-rule", expression: "allFinite(values.missing)" }),
    ]), { x: [1, 2] }, { estimateDataUsage: false });
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.severity).toBe("unknown");
    expect(result.ok).toBe(true);
    expect(result.complete).toBe(false);
  });

  it("treats omitted required inputs as not applicable and filters by overload", () => {
    const result = preflightUiFunction(definition([
      condition({ requires: ["options.weights"], expression: "not allFinite(options.weights)" }),
      condition({ when: "other-overload", overloads: ["sig-02"], expression: "true" }),
    ]), { options: {} }, { estimateDataUsage: false });
    expect(result.findings).toHaveLength(0);
    expect(result.ok).toBe(true);
    expect(result.complete).toBe(true);
  });

  it("does not execute malformed metadata expressions and preserves an unknown finding", () => {
    const result = preflightUiFunction(definition([
      condition({ expression: "globalThis.process.exit()" }),
    ]), {}, { estimateDataUsage: false });
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.severity).toBe("unknown");
    expect(result.complete).toBe(false);
  });
});
