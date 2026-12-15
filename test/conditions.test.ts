// The condition language of the generated metadata: fitClass, the rStats-CS value predicates, undefined == null, and
// a fitClass that is not known keeping the control.
import { describe, expect, it } from "vitest";
import { evaluateUiCondition, getVisibleUiControls, usesFitClass } from "../src/index.js";
import type { ResolvedUiDefinition, UiControlMetadata } from "../src/index.js";

const control = (path: string, extra: Partial<UiControlMetadata> = {}): UiControlMetadata => ({
  path, widget: "text-input", source: "test", label: path, help: "", required: false, order: 1, ...extra,
});

describe("conditions", () => {
  it("compare fitClass when it is given", () => {
    expect(evaluateUiCondition('fitClass == "lmer"', { fitClass: "lmer" })).toBe(true);
    expect(evaluateUiCondition('fitClass == "clm" or fitClass == "polr"', { fitClass: "lmer" })).toBe(false);
    expect(() => evaluateUiCondition('fitClass == "lmer"', {})).toThrow(ReferenceError);
  });

  it("treat a value that is not given as null", () => {
    const context = { identifiers: ["y"], values: {} };
    expect(evaluateUiCondition("y != null", context)).toBe(false);
    expect(evaluateUiCondition("y == null", context)).toBe(true);
    expect(evaluateUiCondition("y != null", { ...context, values: { y: [1, 2] } })).toBe(true);
  });

  it("evaluate the value predicates", () => {
    const values = { a: 3, b: [1, 2.5], c: [0, 4], d: Number.NaN };
    expect(evaluateUiCondition("isInteger(a) and allFinite(b)", { values })).toBe(true);
    expect(evaluateUiCondition("allInteger(b)", { values })).toBe(false);
    expect(evaluateUiCondition("allNonNegativeFinite(c) and not isFinite(d)", { values })).toBe(true);
  });

  it("find fitClass outside string literals only", () => {
    expect(usesFitClass('fitClass == "lmer"')).toBe(true);
    expect(usesFitClass('options.method == "fitClass"')).toBe(false);
    expect(usesFitClass("options.fitClassName == 1")).toBe(false);
  });

  it("keep a control whose condition needs a fitClass that is not known, and use the defaults of values not given", () => {
    const definition: ResolvedUiDefinition = {
      functionId: "f", name: "f", description: "", areas: [], uiRole: "analysis", overloadId: "sig-01",
      overloadIds: ["sig-01"], signature: "", parameters: [],
      controls: [
        control("options.mode", { visibleWhen: 'fitClass == "clm"' }),
        control("options.method", { defaultValue: "a" }),
        control("options.extra", { visibleWhen: 'options.method == "a"' }),
      ],
      initialValues: { options: { method: "a" } },
    };
    const paths = (context = {}, values = {}) =>
      getVisibleUiControls(definition, values, context).map((item) => item.path);
    expect(paths()).toEqual(["options.mode", "options.method", "options.extra"]);
    expect(paths({ fitClass: "lm" })).toEqual(["options.method", "options.extra"]);
    expect(paths({ fitClass: "clm" }, { "options.method": "b" })).toEqual(["options.mode", "options.method"]);
  });
});

describe("undecided conditions", () => {
  it("follow three-valued logic and keep the control when undecided", () => {
    const context = { identifiers: ["options.method", "options.mode"], unknown: ["options.method", "fitClass"], values: { options: { mode: "prob" } } };
    // tsFilter: method not given and without a documented default -> sides is kept
    expect(evaluateUiCondition('options.method == "convolution"', context)).toBe(true);
    // a value not known compared with null is a value not given
    expect(evaluateUiCondition("options.method != null", context)).toBe(false);
    // false wins in "and", true wins in "or"
    expect(evaluateUiCondition('fitClass == "clm" and options.mode == "latent"', context)).toBe(false);
    expect(evaluateUiCondition('fitClass == "clm" or options.mode == "prob"', context)).toBe(true);
    expect(evaluateUiCondition('not (fitClass == "clm")', context)).toBe(true);
  });
});
