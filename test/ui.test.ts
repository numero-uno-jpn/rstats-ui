import { describe, expect, it } from "vitest";
import { mean } from "@numero-uno-jpn/rstats/descriptive";
import { tTest } from "@numero-uno-jpn/rstats/tests";
import { pnorm } from "@numero-uno-jpn/rstats/distributions";
import { glm } from "@numero-uno-jpn/rstats/tests";
import { lm } from "@numero-uno-jpn/rstats/tests";
import { manova } from "@numero-uno-jpn/rstats/multivariate";
import { princomp, princompPredict } from "@numero-uno-jpn/rstats/multivariate";
import { lmer } from "@numero-uno-jpn/rstats/mixed";
import { emmeans, emmSummary } from "@numero-uno-jpn/rstats/emmeans";
import {
  buildFunctionArguments,
  evaluateUiCondition,
  getVisibleUiControls,
  invokeUiFunction,
  isUiControlEnabled,
  listUiFunctions,
  resolveUiDefinition,
} from "../src/index.js";
import type { UiMetadataManifest, UiTypeShape } from "../src/index.js";

const numberShape: UiTypeShape = { kind: "number", text: "number" };
const booleanShape: UiTypeShape = { kind: "boolean", text: "boolean" };
const sampleShape: UiTypeShape = {
  kind: "array",
  text: "readonly number[]",
  element: numberShape,
};
const dataFrameShape: UiTypeShape = {
  kind: "record",
  text: "DataFrame",
  value: {
    kind: "array",
    text: "readonly (number | string | boolean | null)[] | Float64Array",
    typedArray: true,
    element: {
      kind: "union",
      text: "number | string | boolean | null",
      variants: [
        numberShape,
        { kind: "string", text: "string" },
        booleanShape,
        { kind: "null", text: "null" },
      ],
    },
  },
};
const alternativeShape: UiTypeShape = {
  kind: "union",
  text: '"two.sided" | "less" | "greater"',
  acceptedValues: ["two.sided", "less", "greater"],
  variants: [
    { kind: "string", text: '"two.sided"' },
    { kind: "string", text: '"less"' },
    { kind: "string", text: '"greater"' },
  ],
};
const meanOptionsShape: UiTypeShape = {
  kind: "object",
  text: "MeanOptions",
  properties: [
    { name: "trim", optional: true, type: numberShape },
    { name: "naRm", optional: true, type: booleanShape },
  ],
};
const tTestOptionsShape: UiTypeShape = {
  kind: "object",
  text: "TTestOptions",
  allowsUndefined: true,
  properties: [
    { name: "alternative", optional: true, type: alternativeShape },
    { name: "paired", optional: true, type: booleanShape },
  ],
};


const normalOptionsShape: UiTypeShape = {
  kind: "object",
  text: "NormalOptions",
  allowsUndefined: true,
  properties: [
    { name: "mean", optional: true, type: numberShape, documentedDefaultValue: 0 },
    { name: "sd", optional: true, type: numberShape, documentedDefaultValue: 1 },
    { name: "lowerTail", optional: true, type: booleanShape, documentedDefaultValue: true },
    { name: "logP", optional: true, type: booleanShape, documentedDefaultValue: false },
  ],
};
const familyShape: UiTypeShape = {
  kind: "union",
  text: "GlmFamilyName | GlmFamilySpec",
  variants: [
    { kind: "string", text: "GlmFamilyName" },
    {
      kind: "object",
      text: "GlmFamilySpec",
      properties: [
        { name: "family", optional: false, type: { kind: "string", text: "GlmFamilyName" } },
        { name: "link", optional: true, type: { kind: "string", text: "GlmLinkName" } },
        { name: "variance", optional: true, type: { kind: "string", text: "QuasiVariance" } },
        { name: "theta", optional: true, type: numberShape },
        { name: "thetaEstimated", optional: true, type: booleanShape },
      ],
    },
  ],
};
const glmOptionsShape: UiTypeShape = {
  kind: "object",
  text: "GlmOptions",
  allowsUndefined: true,
  properties: [{ name: "family", optional: true, type: familyShape }],
};

const manifest: UiMetadataManifest = {
  functions: [
    {
      id: "rstats.descriptive.mean",
      name: "mean",
      description: "Arithmetic mean.",
      areas: ["descriptive"],
      uiRole: "analysis",
      overloads: [
        {
          id: "vector",
          signature: "mean(x, options?)",
          returnType: "number",
          parameters: [
            { name: "x", position: 1, required: true, rest: false, typeText: "Sample", shape: sampleShape },
            { name: "options", position: 2, required: false, rest: false, typeText: "MeanOptions", shape: meanOptionsShape },
          ],
          controls: [
            { path: "x", widget: "numeric-vector-input", source: "preset", label: "Observations", help: "", required: true, order: 1 },
            { path: "options", widget: "group", source: "typescript", label: "Options", help: "", required: false, order: 2 },
            { path: "options.trim", widget: "number-input", source: "contract", label: "Trim", help: "", required: false, defaultValue: 0, order: 3 },
            { path: "options.naRm", widget: "checkbox", source: "contract", label: "Remove missing", help: "", required: false, defaultValue: false, order: 4 },
          ],
        },
      ],
    },
    {
      id: "rstats.hypothesis.t-test",
      name: "tTest",
      description: "Student t test.",
      areas: ["tests"],
      uiRole: "analysis",
      overloads: [
        {
          id: "samples",
          signature: "tTest(x, y, options?)",
          returnType: "TTestResult",
          parameters: [
            { name: "x", position: 1, required: true, rest: false, typeText: "Sample", shape: sampleShape },
            {
              name: "y", position: 2, required: true, rest: false, typeText: "Sample | TTestOptions | undefined",
              shape: { kind: "union", text: "Sample | TTestOptions | undefined", allowsUndefined: true, variants: [sampleShape, tTestOptionsShape] },
            },
            { name: "options", position: 3, required: true, rest: false, typeText: "TTestOptions | undefined", shape: tTestOptionsShape },
          ],
          controls: [
            { path: "x", widget: "numeric-vector-input", source: "preset", label: "First sample", help: "", required: true, order: 1 },
            { path: "y", widget: "union-input", source: "typescript", label: "Second sample or options", help: "", required: false, order: 2 },
            { path: "options", widget: "group", source: "typescript", label: "Options", help: "", required: false, order: 3 },
            { path: "options.alternative", widget: "select", source: "contract", label: "Alternative", help: "", required: false, acceptedValues: ["two.sided", "less", "greater"], defaultValue: "two.sided", visibleWhen: "options.paired == false", order: 4 },
            { path: "options.paired", widget: "checkbox", source: "contract", label: "Paired", help: "", required: false, defaultValue: false, enabledWhen: "options.paired == true", order: 5 },
          ],
        },
        {
          id: "formula",
          signature: "tTest(formula, data, options?)",
          returnType: "TTestResult",
          parameters: [
            { name: "formula", position: 1, required: true, rest: false, typeText: "string", shape: { kind: "string", text: "string" } },
            { name: "data", position: 2, required: true, rest: false, typeText: "DataFrame", shape: dataFrameShape },
            { name: "options", position: 3, required: false, rest: false, typeText: "TTestOptions", shape: tTestOptionsShape },
          ],
          controls: [
            { path: "formula", widget: "text-input", source: "typescript", label: "Formula", help: "", required: true, order: 1 },
            { path: "data", widget: "data-frame-picker", requiresAdapter: true, source: "typescript", label: "Data", help: "", required: true, order: 2 },
            { path: "options", widget: "group", source: "typescript", label: "Options", help: "", required: false, order: 3 },
            { path: "options.alternative", widget: "select", source: "contract", label: "Alternative", help: "", required: false, acceptedValues: ["two.sided", "less", "greater"], defaultValue: "two.sided", order: 4 },
          ],
        },
      ],
    },
    {
      id: "rstats.distributions.pnorm",
      name: "pnorm",
      description: "Normal distribution cumulative probability.",
      areas: ["distributions"],
      uiRole: "analysis",
      overloads: [{
        id: "vector",
        signature: "pnorm(q, options?)",
        returnType: "VectorResult",
        parameters: [
          { name: "q", position: 1, required: true, rest: false, typeText: "number", shape: numberShape },
          { name: "options", position: 2, required: false, rest: false, typeText: "NormalOptions", shape: normalOptionsShape },
        ],
        controls: [
          { path: "q", widget: "number-input", source: "typescript", label: "Quantile", help: "", required: true, order: 1 },
          { path: "options", widget: "group", source: "typescript", label: "Options", help: "", required: false, order: 2 },
          { path: "options.mean", widget: "number-input", source: "typescript-doc", label: "Mean", help: "", required: false, defaultValue: 0, defaultSource: "typescript-doc", order: 3 },
          { path: "options.sd", widget: "number-input", source: "typescript-doc", label: "Standard deviation", help: "", required: false, defaultValue: 1, defaultSource: "typescript-doc", order: 4 },
          { path: "options.lowerTail", widget: "checkbox", source: "typescript-doc", label: "Lower tail", help: "", required: false, defaultValue: true, defaultSource: "typescript-doc", order: 5 },
          { path: "options.logP", widget: "checkbox", source: "typescript-doc", label: "Log probability", help: "", required: false, defaultValue: false, defaultSource: "typescript-doc", order: 6 },
        ],
      }],
    },
    {
      id: "rstats.regression.glm",
      name: "glm",
      description: "Generalized linear model.",
      areas: ["regression"],
      uiRole: "analysis",
      overloads: [{
        id: "matrix",
        signature: "glm(x, y, options?)",
        returnType: "GlmResult",
        parameters: [
          { name: "x", position: 1, required: true, rest: false, typeText: "Sample", shape: sampleShape },
          { name: "y", position: 2, required: true, rest: false, typeText: "Sample", shape: sampleShape },
          { name: "options", position: 3, required: false, rest: false, typeText: "GlmOptions", shape: glmOptionsShape },
        ],
        controls: [
          { path: "x", widget: "numeric-vector-input", source: "preset", label: "Predictors", help: "", required: true, order: 1 },
          { path: "y", widget: "numeric-vector-input", source: "preset", label: "Response", help: "", required: true, order: 2 },
          { path: "options", widget: "group", source: "typescript", label: "Options", help: "", required: false, order: 3 },
          { path: "options.family", widget: "union-input", source: "typescript", label: "Family", help: "", required: false, order: 4 },
        ],
      }],
    },
    {
      id: "rstats.mixed.lmer",
      name: "lmer",
      description: "Linear mixed-effects model.",
      areas: ["mixed"],
      uiRole: "analysis",
      overloads: [{
        id: "formula-data",
        signature: "lmer(formula, data, options?)",
        returnType: "LmerResult",
        parameters: [
          { name: "formula", position: 1, required: true, rest: false, typeText: "string", shape: { kind: "string", text: "string" } },
          { name: "data", position: 2, required: true, rest: false, typeText: "DataFrame", shape: dataFrameShape },
        ],
        controls: [
          { path: "formula", widget: "text-input", source: "typescript", label: "Formula", help: "", required: true, order: 1 },
          { path: "data", widget: "data-frame-picker", requiresAdapter: true, source: "typescript", label: "Data", help: "", required: true, order: 2 },
        ],
      }],
    },
    {
      id: "rstats.emmeans.emmeans",
      name: "emmeans",
      description: "Estimated marginal means.",
      areas: ["emmeans"],
      uiRole: "analysis",
      overloads: [{
        id: "fit-specs",
        signature: "emmeans(object, specs, options?)",
        returnType: "EmmGrid",
        parameters: [
          { name: "object", position: 1, required: true, rest: false, typeText: "object", shape: { kind: "other", text: "object" } },
          { name: "specs", position: 2, required: true, rest: false, typeText: "string", shape: { kind: "string", text: "string" } },
        ],
        controls: [
          { path: "object", widget: "model-result-picker", requiresAdapter: true, source: "typescript", label: "Fitted model", help: "", required: true, order: 1 },
          { path: "specs", widget: "text-input", source: "typescript", label: "Variables", help: "", required: true, order: 2 },
        ],
      }],
    },
    {
      id: "rstats.multivariate.princomp",
      name: "princomp",
      description: "Principal component analysis.",
      areas: ["multivariate"],
      uiRole: "analysis",
      overloads: [{
        id: "matrix",
        signature: "princomp(x, options?)",
        returnType: "PrincompResult",
        parameters: [
          { name: "x", position: 1, required: true, rest: false, typeText: "MatrixInput", shape: {
            kind: "array", text: "MatrixInput", element: { kind: "array", text: "number[]", element: numberShape },
          } },
        ],
        controls: [
          { path: "x", widget: "matrix-picker", requiresAdapter: true, source: "preset", label: "Data matrix", help: "", required: true, order: 1 },
        ],
      }],
    },
    {
      id: "rstats.multivariate.princomp-predict",
      name: "princompPredict",
      description: "Project new observations onto fitted components.",
      areas: ["multivariate"],
      uiRole: "analysis",
      overloads: [{
        id: "fit-newdata",
        signature: "princompPredict(fit, newdata)",
        returnType: "number[][]",
        parameters: [
          { name: "fit", position: 1, required: true, rest: false, typeText: "PrincompResult", shape: {
            kind: "object", text: "PrincompResult", properties: [],
          } },
          { name: "newdata", position: 2, required: true, rest: false, typeText: "VectorOrMatrix", shape: {
            kind: "union", text: "VectorOrMatrix",
            variants: [
              { kind: "array", text: "MatrixInput", element: { kind: "array", text: "number[]", element: numberShape } },
              sampleShape,
            ],
          } },
        ],
        controls: [
          { path: "fit", widget: "model-result-picker", requiresAdapter: true, source: "typescript", label: "Fitted PCA model", help: "", required: true, order: 1 },
          { path: "newdata", widget: "vector-or-matrix-picker", requiresAdapter: true, source: "preset", label: "New observations", help: "", required: true, order: 2 },
        ],
      }],
    },
  ],
};

describe("framework-neutral UI metadata", () => {
  it("lists functions by API area", () => {
    expect(listUiFunctions(manifest, "tests").map((item) => item.name)).toEqual(["tTest"]);
    expect(listUiFunctions(manifest, undefined, "analysis")).toHaveLength(8);
    expect(listUiFunctions(manifest, "tests", "support")).toEqual([]);
  });

  it("resolves defaults into nested initial form values", () => {
    const definition = resolveUiDefinition(manifest, "rstats.descriptive.mean");
    expect(definition.initialValues).toEqual({ options: { trim: 0, naRm: false } });
  });

  it("treats prototype-sensitive path segments as ordinary own properties", () => {
    const sourceFunction = manifest.functions.find((item) => item.id === "rstats.descriptive.mean")!;
    const sourceOverload = sourceFunction.overloads[0]!;
    const hardenedManifest: UiMetadataManifest = {
      ...manifest,
      functions: manifest.functions.map((item) => item.id !== sourceFunction.id ? item : ({
        ...item,
        overloads: [{
          ...sourceOverload,
          controls: [
            ...sourceOverload.controls,
            {
              path: "options.__proto__.polluted",
              widget: "text-input",
              source: "test",
              label: "Prototype-sensitive key",
              help: "",
              required: false,
              defaultValue: "safe",
              order: 5,
            },
          ],
        }],
      })),
    };

    const definition = resolveUiDefinition(hardenedManifest, sourceFunction.id, "vector");
    const initialOptions = definition.initialValues.options as Record<string, unknown>;
    expect(Object.getPrototypeOf(initialOptions)).toBe(Object.prototype);
    expect(Object.hasOwn(initialOptions, "__proto__")).toBe(true);
    expect((initialOptions.__proto__ as Record<string, unknown>).polluted).toBe("safe");
    expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);

    const built = buildFunctionArguments(definition, {
      x: [1, 2, 3],
      // a value other than the default (a default is not passed to the function)
      "options.__proto__.polluted": "chosen",
    });
    expect(built.ok).toBe(true);
    if (built.ok) {
      const options = built.args[1] as Record<string, unknown>;
      expect(Object.getPrototypeOf(options)).toBe(Object.prototype);
      expect(Object.hasOwn(options, "__proto__")).toBe(true);
      expect((options.__proto__ as Record<string, unknown>).polluted).toBe("chosen");
    }
    expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);
  });

  it("builds positional arguments and nested options from flat UI values", () => {
    const definition = resolveUiDefinition(manifest, "mean", "vector");
    const x = [1, 2, 3];
    const result = buildFunctionArguments(definition, {
      x,
      "options.trim": 0.1,
      "options.naRm": true,
    });
    expect(result).toEqual({ ok: true, args: [x, { trim: 0.1, naRm: true }] });
  });

  it("preserves an omitted middle argument when a later options object is supplied", () => {
    const definition = resolveUiDefinition(manifest, "tTest", "samples");
    const x = [1, 2, 3];
    const result = buildFunctionArguments(definition, { x, "options.paired": true });
    expect(result).toEqual({ ok: true, args: [x, undefined, { paired: true }] });
  });


  it("invokes existing rStats.js functions after validation", () => {
    const meanDefinition = resolveUiDefinition(manifest, "mean", "vector");
    const meanResult = invokeUiFunction(mean, meanDefinition, {
      x: [1, 2, 3],
      "options.trim": 0.1,
    });
    expect(meanResult.ok).toBe(true);
    if (meanResult.ok) expect(meanResult.value).toBe(2);

    const tTestDefinition = resolveUiDefinition(manifest, "tTest", "samples");
    const x = [1, 2, 3];
    const y = [4, 5, 6];
    const tTestResult = invokeUiFunction(tTest, tTestDefinition, {
      x,
      y,
      "options.paired": false,
    });
    expect(tTestResult.ok).toBe(true);
    if (tTestResult.ok) expect(tTestResult.value).toEqual(tTest(x, y, { paired: false }));
  });


  it("selects and invokes the formula overload with a data-frame input", () => {
    const definition = resolveUiDefinition(manifest, "tTest", "formula");
    const data = {
      y: [1, 2, 3, 5, 6, 7],
      group: ["a", "a", "a", "b", "b", "b"],
    };
    const result = invokeUiFunction(tTest, definition, {
      formula: "y ~ group",
      data,
      ...definition.initialValues,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual(tTest("y ~ group", data));
  });

  it("omits hidden controls even when stale values remain in form state", () => {
    const definition = resolveUiDefinition(manifest, "tTest", "samples");
    const x = [1, 2, 3];
    const y = [4, 5, 6];
    const result = buildFunctionArguments(definition, {
      x,
      y,
      "options.alternative": "not-a-choice",
      "options.paired": true,
    });
    expect(result).toEqual({ ok: true, args: [x, y, { paired: true }] });

    const mixedRepresentation = buildFunctionArguments(definition, {
      x,
      y,
      "options.alternative": "not-a-choice",
      "options.paired": true,
      options: { alternative: "not-a-choice", paired: true },
    });
    expect(mixedRepresentation).toEqual({ ok: true, args: [x, y, { paired: true }] });
  });

  it("checks required inputs and accepted choices", () => {
    const definition = resolveUiDefinition(manifest, "tTest", "samples");
    const missing = buildFunctionArguments(definition, { "options.paired": true });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.errors.some((error) => error.path === "x" && error.code === "required")).toBe(true);

    const invalidChoice = buildFunctionArguments(definition, {
      x: [1, 2],
      "options.paired": false,
      "options.alternative": "lesser",
    });
    expect(invalidChoice.ok).toBe(false);
    if (!invalidChoice.ok) {
      expect(invalidChoice.errors.some((error) => error.path === "options.alternative" && error.code === "choice")).toBe(true);
    }
  });


  it("evaluates declarative UI conditions without executing JavaScript", () => {
    expect(evaluateUiCondition("overload == formula", {
      overload: "formula",
      literals: ["formula", "matrix"],
    })).toBe(true);
    expect(evaluateUiCondition("not (options.paired == false or overload == matrix)", {
      overload: "formula",
      values: { options: { paired: true } },
      literals: ["matrix"],
    })).toBe(true);
    expect(evaluateUiCondition("options.paired == true and overload != matrix", {
      overload: "formula",
      values: { options: { paired: true } },
      literals: ["matrix"],
    })).toBe(true);
    expect(() => evaluateUiCondition("window.alert(1)", { overload: "formula" })).toThrow();
    expect(evaluateUiCondition('value > "2"', { values: { value: "10" } })).toBe(false);
    expect(() => evaluateUiCondition("value > 2", { values: { value: "10" } })).toThrow(/same number or string type/);
    expect(evaluateUiCondition("exists(options.weights)", {
      values: { options: { weights: [1, 2] } },
    })).toBe(true);
    expect(evaluateUiCondition("exists(options.missing)", {
      values: { options: {} },
    })).toBe(false);
    expect(evaluateUiCondition("exists(options.nullable)", {
      values: { options: { nullable: null } },
    })).toBe(true);
    expect(evaluateUiCondition("length(options.weights) == 2", {
      values: { options: { weights: [1, 2] } },
    })).toBe(true);
    expect(evaluateUiCondition('length(options.label) >= 4', {
      values: { options: { label: "test" } },
    })).toBe(true);
    expect(() => evaluateUiCondition("length(options.flag)", {
      values: { options: { flag: true } },
    })).toThrow(/length\(\) requires a string or array/);
    expect(() => evaluateUiCondition("unknown(options.x)", {
      values: { options: { x: [] } },
    })).toThrow(/Unknown UI condition function/);
  });


  it("resolves conditional control visibility and enabled state", () => {
    const definition = resolveUiDefinition(manifest, "tTest", "samples");
    const values = { options: { paired: false } };
    expect(getVisibleUiControls(definition, values).some((control) => control.path === "options.alternative")).toBe(true);
    const paired = definition.controls.find((control) => control.path === "options.paired")!;
    expect(isUiControlEnabled(definition, paired, { options: { paired: true } })).toBe(true);
    expect(isUiControlEnabled(definition, paired, { options: { paired: false } })).toBe(false);
  });


  it("generates a distribution form and invokes pnorm with documented defaults", () => {
    const definition = resolveUiDefinition(manifest, "pnorm", "vector");
    expect(definition.initialValues).toEqual({
      options: { mean: 0, sd: 1, lowerTail: true, logP: false },
    });
    const result = invokeUiFunction(pnorm, definition, { q: 0, ...definition.initialValues });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toBe(0.5);
  });

  it("generates a regression form and invokes the existing glm implementation", () => {
    const definition = resolveUiDefinition(manifest, "glm", "matrix");
    const x = [1, 2, 3, 4, 5, 6];
    const y = [0, 0, 1, 0, 1, 1];
    const result = invokeUiFunction(glm, definition, { x, y, "options.family": "binomial" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const direct = glm(x, y, { family: "binomial" });
      expect(result.value).toEqual(direct);
    }
  });

  it("validates and invokes a nested discriminated family object", () => {
    const definition = resolveUiDefinition(manifest, "glm", "matrix");
    const x = [1, 2, 3, 4, 5, 6];
    const y = [0, 0, 1, 0, 1, 1];
    const family = { family: "binomial", link: "probit" } as const;
    const result = invokeUiFunction(glm, definition, { x, y, "options.family": family });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual(glm(x, y, { family }));
  });

  it("passes a mixed-model fit object to a downstream emmeans function", () => {
    const data = {
      response: [5.1, 5.6, 5.4, 6.1, 5.9, 6.5, 7.0, 7.5, 7.3, 8.0, 7.8, 8.4],
      treatment: ["control", "treated", "control", "treated", "control", "treated",
        "control", "treated", "control", "treated", "control", "treated"],
      subject: ["S1", "S1", "S2", "S2", "S3", "S3", "S4", "S4", "S5", "S5", "S6", "S6"],
    };
    const fitDefinition = resolveUiDefinition(manifest, "lmer", "formula-data");
    const fitted = invokeUiFunction(lmer, fitDefinition, {
      formula: "response ~ treatment + (1 | subject)",
      data,
    });
    expect(fitted.ok).toBe(true);
    if (!fitted.ok) return;

    const emmeansDefinition = resolveUiDefinition(manifest, "emmeans", "fit-specs");
    const marginalMeans = invokeUiFunction(emmeans, emmeansDefinition, {
      object: fitted.value,
      specs: "treatment",
    });
    expect(marginalMeans.ok).toBe(true);
    if (marginalMeans.ok) {
      expect(marginalMeans.value).toEqual(emmeans(fitted.value, "treatment"));
      const summary = emmSummary(marginalMeans.value);
      expect(summary.columns.length).toBeGreaterThan(0);
      expect(Object.values(summary.data).flat().some((value) =>
        typeof value === "number" && Number.isFinite(value))).toBe(true);
    }
  });

  it("passes linear, generalized-linear, and multivariate fits through generated emmeans invocation", () => {
    const data = {
      G: ["g1", "g1", "g1", "g1", "g1", "g1",
        "g2", "g2", "g2", "g2", "g2", "g2",
        "g3", "g3", "g3", "g3", "g3", "g3"],
      y: [5.1, 6.3, 6.9, 7.4, 6.2, 7.0, 8.8, 7.3, 6.1, 8.7, 8.9, 8.0, 11.2, 8.6, 10.4, 9.1, 10.9, 9.7],
      y2: [3.2, 4.1, 2.8, 5.0, 4.4, 3.9, 6.1, 5.2, 4.0, 6.3, 5.8, 5.5, 7.1, 7.9, 6.0, 7.4, 6.6, 8.2],
      yb: [0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1],
    };
    const fits = [
      lm("y ~ G", data),
      glm("yb ~ G", data, { family: "binomial" }),
      manova("cbind(y, y2) ~ G", data),
    ];
    const definition = resolveUiDefinition(manifest, "emmeans", "fit-specs");

    for (const fit of fits) {
      const result = invokeUiFunction(emmeans, definition, {
        object: fit,
        specs: "G",
      });
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      const summary = emmSummary(result.value);
      expect(summary.columns.length).toBeGreaterThan(0);
      expect(Object.values(summary.data).flat().some((value) =>
        typeof value === "number" && Number.isFinite(value))).toBe(true);
    }
  });

  it("passes matrix input and a selected model result through generated definitions", () => {
    const matrix = [
      [2.1, 1.0],
      [3.4, 0.7],
      [1.9, 1.5],
      [5.2, 2.2],
      [4.4, 1.9],
    ];
    const pcaDefinition = resolveUiDefinition(manifest, "princomp", "matrix");
    const fitted = invokeUiFunction(princomp, pcaDefinition, { x: matrix });
    expect(fitted.ok).toBe(true);
    if (!fitted.ok) return;

    const newdata = [[3, 1]];
    const predictDefinition = resolveUiDefinition(manifest, "princompPredict", "fit-newdata");
    const projected = invokeUiFunction(princompPredict, predictDefinition, {
      fit: fitted.value,
      newdata,
    });
    expect(projected.ok).toBe(true);
    if (projected.ok) expect(projected.value).toEqual(princompPredict(fitted.value, newdata));

    const vector = [3, 1];
    const projectedVector = invokeUiFunction(princompPredict, predictDefinition, {
      fit: fitted.value,
      newdata: vector,
    });
    expect(projectedVector.ok).toBe(true);
    if (projectedVector.ok) {
      expect(projectedVector.value).toEqual(princompPredict(fitted.value, vector));
    }
  });

  it("requires an overload selection when a function has multiple overloads", () => {
    const multi = {
      ...manifest,
      functions: [{
        ...manifest.functions[0]!,
        overloads: [...manifest.functions[0]!.overloads, { ...manifest.functions[0]!.overloads[0]!, id: "other" }],
      }],
    };
    expect(() => resolveUiDefinition(multi, "mean")).toThrow(/multiple overloads/);
  });
});
