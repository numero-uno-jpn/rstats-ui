// Value ranges from the contract constraints: enforced when verified, hints when written by an LLM.
import { describe, expect, it } from "vitest";
import { buildFunctionArguments, combineUiMetadata } from "../src/index.js";
import type { ResolvedUiDefinition, UiControlMetadata } from "../src/index.js";

const numberShape = { kind: "number", text: "number" };
const definition = (extra: Partial<UiControlMetadata>): ResolvedUiDefinition => ({
  functionId: "f", name: "f", description: "", areas: [], uiRole: "analysis", overloadId: "sig-01", overloadIds: ["sig-01"],
  signature: "(x: number[], options?: { level?: number })",
  parameters: [
    { name: "x", position: 1, required: true, rest: false, typeText: "number[]", shape: { kind: "array", text: "number[]", element: numberShape } },
    { name: "options", position: 2, required: false, rest: false, typeText: "Options", shape: {
      kind: "object", text: "Options", allowsUndefined: true, properties: [{ name: "level", optional: true, type: numberShape }] } },
  ],
  controls: [
    { path: "x", widget: "numeric-vector-input", source: "test", label: "x", help: "", required: true, order: 1 },
    { path: "options", widget: "group", source: "test", label: "Options", help: "", required: false, order: 2 },
    { path: "options.level", widget: "number-input", source: "test", label: "Level", help: "", required: false, order: 1, ...extra },
  ],
  initialValues: {},
});

describe("value ranges", () => {
  it("reject a value outside a verified range", () => {
    const verified = definition({ min: 0, max: 1, exclusiveMin: true, exclusiveMax: true, constraintSource: "verified" });
    const built = buildFunctionArguments(verified, { x: [1, 2], options: { level: 1 } });
    expect(built.ok).toBe(false);
    if (!built.ok) expect(built.errors).toEqual([expect.objectContaining({ path: "options.level", code: "range" })]);
    expect(buildFunctionArguments(verified, { x: [1, 2], options: { level: 0.9 } }).ok).toBe(true);
  });

  it("check each element and integers", () => {
    const integers = definition({ integer: true, min: 1, constraintSource: "verified" });
    expect(buildFunctionArguments(integers, { x: [1], options: { level: 2.5 } }).ok).toBe(false);
    expect(buildFunctionArguments(integers, { x: [1], options: { level: 0 } }).ok).toBe(false);
    expect(buildFunctionArguments(integers, { x: [1], options: { level: 3 } }).ok).toBe(true);
  });

  it("leave a range written by an LLM to the function", () => {
    const llm = definition({ min: 0, max: 1, constraintSource: "llm" });
    expect(buildFunctionArguments(llm, { x: [1, 2], options: { level: 5 } }).ok).toBe(true);
  });

  it("join metadata files of one release only", () => {
    const part = (version: string) => ({ rstats: { name: "@numero-uno-jpn/rstats", version }, functions: [] });
    expect(combineUiMetadata(part("1.45.0"), part("1.45.0")).functions).toEqual([]);
    expect(() => combineUiMetadata(part("1.45.0"), part("1.46.0"))).toThrow(RangeError);
  });
});
