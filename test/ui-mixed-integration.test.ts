import { describe, expect, it } from "vitest";
import { glmer, glmerAnova, lmer, lmerAnova, type GlmerResult, type LmerResult, type LmerCompareTable } from "@numero-uno-jpn/rstats/mixed";
import { buildFunctionArguments, invokeUiFunction } from "../src/arguments.js";
import type { ResolvedUiDefinition } from "../src/types.js";
import type { UiWidgetAdapter } from "../src/domRenderer.js";
import { createModelResultMultiPickerAdapter } from "../examples/ui-generated-app/model-multi-adapter.js";

const mixedData = {
  response: [5.1, 5.6, 5.4, 6.1, 5.9, 6.5, 7.0, 7.5, 7.3, 8.0, 7.8, 8.4],
  treatment: ["control", "treated", "control", "treated", "control", "treated",
    "control", "treated", "control", "treated", "control", "treated"],
  subject: ["S1", "S1", "S2", "S2", "S3", "S3", "S4", "S4", "S5", "S5", "S6", "S6"],
};

const glmerData = {
  y: [0, 1, 1, 0, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  x: [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6],
  f: ["u", "v", "u", "v", "u", "v", "v", "u", "v", "u", "v", "u",
    "u", "v", "u", "v", "u", "v", "v", "u", "v", "u", "v", "u"],
  g: ["a", "a", "a", "a", "a", "a", "b", "b", "b", "b", "b", "b",
    "c", "c", "c", "c", "c", "c", "d", "d", "d", "d", "d", "d"],
};

function comparisonDefinition(): ResolvedUiDefinition {
  return {
    functionId: "test.mixed.comparison",
    name: "comparison",
    description: "Compare fitted models.",
    areas: ["mixed"],
    uiRole: "analysis",
    overloadId: "fits",
    overloadIds: ["fits"],
    signature: "comparison(fits)",
    returnType: "object",
    parameters: [{
      name: "fits",
      position: 1,
      required: true,
      rest: false,
      typeText: "readonly object[]",
      shape: { kind: "array", text: "readonly object[]", element: { kind: "opaque", text: "object" } },
    }],
    controls: [{
      path: "fits",
      widget: "array-input",
      source: "test",
      label: "Fits",
      help: "",
      required: true,
      order: 1,
    }],
    initialValues: {},
  };
}

function fakeSelectDocument(): {
  document: Document;
  select: {
    multiple: boolean;
    size: number;
    disabled: boolean;
    required: boolean;
    title: string;
    options: Array<{ value: string; textContent: string | null; selected: boolean }>;
    selectedOptions: Array<{ value: string }>;
    validity: string;
    listener: (() => void) | undefined;
    setAttribute(name: string, value: string): void;
    append(option: { value: string; textContent: string | null; selected: boolean }): void;
    addEventListener(type: string, listener: () => void): void;
    setCustomValidity(message: string): void;
  };
} {
  const select = {
    multiple: false,
    size: 0,
    disabled: false,
    required: false,
    title: "",
    options: [] as Array<{ value: string; textContent: string | null; selected: boolean }>,
    get selectedOptions() { return this.options.filter((option) => option.selected); },
    validity: "",
    listener: undefined as (() => void) | undefined,
    setAttribute() {},
    append(option: { value: string; textContent: string | null; selected: boolean }) { this.options.push(option); },
    addEventListener(_type: string, listener: () => void) { this.listener = listener; },
    setCustomValidity(message: string) { this.validity = message; },
  };
  const document = {
    createElement(tag: string) {
      if (tag !== "select" && tag !== "option") throw new Error("Unexpected element: " + tag);
      return tag === "select" ? select : { value: "", textContent: "", selected: false };
    },
  };
  return { document: document as unknown as Document, select };
}

describe("generated mixed-model comparison workflow", () => {
  it("fits nested LMMs and invokes the array overload through the generated argument path", () => {
    const full = lmer("response ~ treatment + (1 | subject)", mixedData);
    const reduced = lmer("response ~ 1 + (1 | subject)", mixedData);
    const definition = comparisonDefinition();
    const compare = lmerAnova as (fits: readonly LmerResult[]) => LmerCompareTable;
    const invoked = invokeUiFunction(compare, definition, { fits: [full, reduced] });

    expect(invoked.ok).toBe(true);
    if (!invoked.ok) return;
    expect(invoked.args).toEqual([[full, reduced]]);
    expect(invoked.value.npar).toHaveLength(2);
    expect(invoked.value.logLik).toHaveLength(2);
    expect(invoked.value.Chisq.slice(1).every(Number.isFinite)).toBe(true);
    expect(invoked.value.pValue.slice(1).every((p) => Number.isFinite(p) && p >= 0 && p <= 1)).toBe(true);
    expect(invoked.value.messages).toContain("refitting model(s) with ML (instead of REML)");
  }, 120_000);

  it("fits nested GLMMs and invokes the array overload through the generated argument path", () => {
    const reduced = glmer("y ~ x + (1 | g)", glmerData, { family: "binomial" });
    const full = glmer("y ~ x + f + (1 | g)", glmerData, { family: "binomial" });
    const definition = comparisonDefinition();
    const compare = glmerAnova as (fits: readonly GlmerResult[]) => LmerCompareTable;
    const invoked = invokeUiFunction(compare, definition, { fits: [reduced, full] });

    expect(invoked.ok).toBe(true);
    if (!invoked.ok) return;
    expect(invoked.args).toEqual([[reduced, full]]);
    expect(invoked.value.npar).toHaveLength(2);
    expect(invoked.value.logLik).toHaveLength(2);
    expect(invoked.value.Chisq.slice(1).every(Number.isFinite)).toBe(true);
    expect(invoked.value.pValue.slice(1).every((p) => Number.isFinite(p) && p >= 0 && p <= 1)).toBe(true);
  }, 120_000);

  it("treats named fitted-result objects as opaque references while rejecting non-objects", () => {
    const lmerResultShape = {
      kind: "object" as const,
      text: "LmerResult",
      properties: [
        { name: "formula", optional: false, type: { kind: "string" as const, text: "string" } },
        { name: "internalState", optional: false, type: { kind: "object" as const, text: "InternalState", properties: [] } },
      ],
    };
    const emmGridShape = {
      kind: "object" as const,
      text: "EmmGrid",
      properties: [{ name: "grid", optional: false, type: { kind: "object" as const, text: "GridData", properties: [] } }],
    };
    const glmerUnionShape = {
      kind: "union" as const,
      text: "GlmerResult | LmerResult | GlmResult",
      variants: [
        lmerResultShape,
        { ...lmerResultShape, text: "GlmerResult" },
        { ...lmerResultShape, text: "GlmResult" },
      ],
    };
    const definitionFor = (
      element: typeof lmerResultShape | typeof glmerUnionShape | typeof emmGridShape,
    ): ResolvedUiDefinition => ({
      functionId: "test.model-result-shape",
      name: "modelResultShape",
      description: "",
      areas: ["mixed"],
      uiRole: "analysis",
      overloadId: "fits",
      overloadIds: ["fits"],
      signature: "modelResultShape(fits)",
      returnType: "void",
      parameters: [{
        name: "fits",
        position: 1,
        required: true,
        rest: false,
        typeText: "readonly ModelResult[]",
        shape: { kind: "array", text: "readonly ModelResult[]", element },
      }],
      controls: [{ path: "fits", widget: "model-result-picker", source: "test", label: "Fits", help: "", required: true, order: 1 }],
      initialValues: {},
    });
    const originalFit = { formula: "y ~ x" };

    const lmerResult = buildFunctionArguments(definitionFor(lmerResultShape), { fits: [originalFit] });
    const glmerResult = buildFunctionArguments(definitionFor(glmerUnionShape), { fits: [originalFit] });
    const gridResult = buildFunctionArguments(definitionFor(emmGridShape), { fits: [originalFit] });
    const invalid = buildFunctionArguments(definitionFor(lmerResultShape), { fits: [null] });

    expect(lmerResult.ok).toBe(true);
    expect(glmerResult.ok).toBe(true);
    expect(gridResult.ok).toBe(true);
    expect(invalid.ok).toBe(false);
    if (lmerResult.ok) expect((lmerResult.args[0] as unknown[])[0]).toBe(originalFit);
  });

  it("accepts explicit undefined for optional properties in adapted result and options objects", () => {
    const definition: ResolvedUiDefinition = {
      functionId: "test.optional-undefined",
      name: "optionalUndefined",
      description: "",
      areas: ["mixed"],
      uiRole: "analysis",
      overloadId: "objects",
      overloadIds: ["objects"],
      signature: "optionalUndefined(fits, options)",
      returnType: "void",
      parameters: [
        {
          name: "fits",
          position: 1,
          required: true,
          rest: false,
          typeText: "readonly Fit[]",
          shape: {
            kind: "array",
            text: "readonly Fit[]",
            element: {
              kind: "object",
              text: "Fit",
              properties: [
                { name: "formula", optional: false, type: { kind: "string", text: "string" } },
                { name: "optionalValue", optional: true, type: { kind: "boolean", text: "boolean" } },
              ],
            },
          },
        },
        {
          name: "options",
          position: 2,
          required: false,
          rest: false,
          typeText: "Options | undefined",
          shape: {
            kind: "object",
            text: "Options",
            properties: [
              { name: "refit", optional: true, type: { kind: "boolean", text: "boolean" } },
              {
                name: "names",
                optional: true,
                type: {
                  kind: "array",
                  text: "readonly string[]",
                  element: { kind: "string", text: "string" },
                },
              },
            ],
          },
        },
      ],
      // the adapter's objects are the values of these controls (their fields are not controls of their own)
      controls: [
        { path: "fits", widget: "model-result-picker", source: "test", label: "Fits", help: "", required: true, order: 1 },
        { path: "options", widget: "object-editor", source: "test", label: "Options", help: "", required: false, order: 2 },
      ],
      initialValues: {},
    };
    const fits = [{ formula: "y ~ x", optionalValue: undefined }];
    const options = { refit: undefined, names: ["small"] };
    const result = buildFunctionArguments(definition, { fits, options });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.args).toEqual([fits, options]);
  });

  it("exercises multi-fit selection, minimum validity, identity and emitted overload value", () => {
    const first = {};
    const second = {};
    const third = {};
    const models = [
      { id: "one", label: "First", kind: "lmer", value: first },
      { id: "two", label: "Second", kind: "lmer", value: second },
      { id: "other", label: "Wrong family", kind: "glm", value: third },
    ];
    const adapter: UiWidgetAdapter = createModelResultMultiPickerAdapter(models, ["lmer"], 2);
    const { document, select } = fakeSelectDocument();
    let emitted: unknown;
    adapter({
      document,
      control: { path: "fits", widget: "array-input", source: "test", label: "Fits",
        help: "", required: true, order: 1 },
      value: [],
      disabled: false,
      onChange(value) { emitted = value; },
    });

    expect(select.multiple).toBe(true);
    expect(select.options.map((option) => option.value)).toEqual(["one", "two"]);
    expect(select.validity).toContain("At least 2");

    select.options[0]!.selected = true;
    select.listener?.();
    expect(select.validity).toContain("At least 2");
    expect(emitted).toEqual([first]);

    select.options[1]!.selected = true;
    select.listener?.();
    expect(select.validity).toBe("");
    expect(emitted).toEqual([first, second]);
    expect((emitted as unknown[])[0]).toBe(first);
    expect((emitted as unknown[])[1]).toBe(second);
  });
});
