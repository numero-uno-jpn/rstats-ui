// The findings of the independent review of 0.1.0 (experiments/review-0.1.0.md, R1-R13; R2 and R14 are in
// test/renderer.browser.mjs), each with the reviewer's reproduction, and the whole-metadata smoke: every overload
// resolves, evaluates and builds from its initial values, also with every optional control cleared.
import { describe, expect, it } from "vitest";
import {
  buildFunctionArguments,
  createUiLocalizationCatalog,
  createUiTranslator,
  evaluateUiCondition,
  getVisibleUiControls,
  localizeUiControl,
  resolveUiDefinition,
} from "../src/index.js";
import type { ResolvedUiDefinition, UiControlMetadata, UiTypeShape } from "../src/index.js";
import { allMetadata, metadataFor } from "./helpers/metadata.js";

const definitionOf = (name: string, overloadId: string): ResolvedUiDefinition =>
  resolveUiDefinition(metadataFor(name), name, overloadId);
const paths = (controls: readonly UiControlMetadata[]): string[] => controls.map((control) => control.path);
const errorsOf = (result: ReturnType<typeof buildFunctionArguments>) => (result.ok ? [] : result.errors);

describe("R1: an ordered comparison with a missing operand is undecided", () => {
  const pbirthday = definitionOf("pbirthday", "sig-01");
  it.each([
    ["undefined (flat)", { "options.coincident": undefined }],
    ["null", { "options.coincident": null }],
    ["empty text", { "options.coincident": "" }],
    ["undefined (nested)", { options: { coincident: undefined } }],
  ])("a cleared control with a default (%s) keeps the dependent control and builds", (_name, values) => {
    for (const context of [{}, { fitClass: "lm" }]) {
      expect(paths(getVisibleUiControls(pbirthday, values, context))).toContain("options.exact");
    }
    expect(() => buildFunctionArguments(pbirthday, { n: 23, ...values })).not.toThrow();
  });
  it("in the evaluator: missing values are unknown, two present values of different types are an error", () => {
    const context = (x: unknown) => ({ identifiers: ["x"], values: { x } });
    for (const missing of [undefined, null, ""]) {
      expect(evaluateUiCondition("x >= 3", context(missing))).toBe(true);
      expect(evaluateUiCondition("not (x >= 3)", context(missing))).toBe(true);
      expect(evaluateUiCondition("x >= 3 and false", context(missing))).toBe(false);
    }
    expect(evaluateUiCondition("x >= 3", context(2))).toBe(false);
    expect(() => evaluateUiCondition("x > 1", context("2"))).toThrow(TypeError);
  });
});

describe("R3, R6: the accepted values apply to primitive values only, each choice error once", () => {
  const glm = definitionOf("glm", "sig-01");
  const base = { formula: "y ~ x", data: { y: [1, 2, 3], x: [1, 2, 3] } };
  it("passes glm's link { power } (allowed by its TypeScript type)", () => {
    for (const values of [{ ...base, "options.link": { power: 0.5 } }, { ...base, options: { link: { power: 0.5 } } }]) {
      const result = buildFunctionArguments(glm, values);
      expect(result.ok, JSON.stringify(errorsOf(result))).toBe(true);
      if (result.ok) expect((result.args[2] as { link: unknown }).link).toEqual({ power: 0.5 });
    }
  });
  it("reports a string that is not accepted once", () => {
    const errors = errorsOf(buildFunctionArguments(glm, { ...base, "options.link": "bogus" }));
    expect(errors.map((error) => error.path + ":" + error.code)).toEqual(["options.link:choice"]);
  });
});

describe("R4: a required options object whose fields are all omitted is passed as {}", () => {
  it("tabulate sig-02", () => {
    const tabulate = definitionOf("tabulate", "sig-02");
    expect(buildFunctionArguments(tabulate, { bin: [1, 2, 2] })).toEqual({ ok: true, args: [[1, 2, 2], {}] });
    expect(buildFunctionArguments(tabulate, { bin: [1, 2, 2], "options.nbins": 3 }))
      .toEqual({ ok: true, args: [[1, 2, 2], { nbins: 3 }] });
  });
});

/** The type of a control's path: the parameter's shape, then each segment's property (through unions). */
function controlShape(definition: ResolvedUiDefinition, path: string): UiTypeShape | undefined {
  const [name, ...rest] = path.split(".");
  let shape = definition.parameters.find((parameter) => parameter.name === name)?.shape;
  for (const part of rest) {
    if (!shape) return undefined;
    const objects: UiTypeShape[] = shape.kind === "object" ? [shape]
      : [...(shape.variants ?? []), ...(shape.members ?? [])].filter((item) => item.kind === "object");
    const property = objects.flatMap((item) => item.properties ?? []).find((item) => item.name === part);
    shape = property ? { ...property.type, ...(property.optional ? { allowsUndefined: true } : {}) } : undefined;
  }
  return shape;
}

describe("R5: every control's default passes its own shape check", () => {
  it("quantile sig-01 probs (number) has a number widget and no array default", () => {
    const quantile = definitionOf("quantile", "sig-01");
    const probs = quantile.controls.find((control) => control.path === "probs")!;
    expect(probs.widget).toBe("number-input");
    expect(Object.hasOwn(probs, "defaultValue")).toBe(false);
    expect(buildFunctionArguments(quantile, { x: [1, 2, 3], probs: 0.5 })).toEqual({ ok: true, args: [[1, 2, 3], 0.5] });
    const vector = definitionOf("quantile", "sig-02").controls.find((control) => control.path === "probs")!;
    expect([vector.widget, vector.defaultValue]).toEqual(["numeric-vector-input", [0, 0.25, 0.5, 0.75, 1]]);
  });
  it("in the whole metadata (none fails)", () => {
    const manifest = allMetadata();
    const failures: string[] = [];
    for (const fn of manifest.functions) {
      for (const overload of fn.overloads) {
        const definition = resolveUiDefinition(manifest, fn.id, overload.id);
        for (const control of definition.controls) {
          if (control.widget === "group" || !Object.hasOwn(control, "defaultValue")) continue;
          const shape = controlShape(definition, control.path);
          if (!shape) continue;
          // one required parameter of that shape, given the default
          const probe: ResolvedUiDefinition = {
            ...definition, overloadIds: [definition.overloadId], initialValues: {},
            parameters: [{ name: "v", position: 1, required: true, rest: false, typeText: "t", shape }],
            controls: [{ path: "v", widget: "text-input", source: "test", label: "v", help: "", required: true, order: 1 }],
          };
          const result = buildFunctionArguments(probe, { v: control.defaultValue });
          if (!result.ok) failures.push(fn.name + "/" + overload.id + " " + control.path + " = " + JSON.stringify(control.defaultValue));
        }
      }
    }
    expect(failures).toEqual([]);
  });
});

describe("R7: a cleared control (undefined) is omitted", () => {
  const mean = definitionOf("mean", "sig-01");
  it("is not passed as an explicit undefined key", () => {
    const result = buildFunctionArguments(mean, { x: [1, 2], "options.trim": undefined });
    expect(result).toEqual({ ok: true, args: [[1, 2]] });
    if (result.ok) expect(result.args.length).toBe(1);
    const nested = buildFunctionArguments(mean, { x: [1, 2], options: { trim: 0.1, naRm: undefined } });
    expect(nested.ok && Object.keys(nested.args[1] as object)).toEqual(["trim"]);
    expect(buildFunctionArguments(mean, { x: [1, 2], options: undefined })).toEqual({ ok: true, args: [[1, 2]] });
  });
  it("a cleared required control gives required", () => {
    expect(errorsOf(buildFunctionArguments(mean, { x: undefined })).map((error) => error.path + ":" + error.code))
      .toEqual(["x:required"]);
  });
});

describe("R8: form keys that match no control are an error", () => {
  const mean = definitionOf("mean", "sig-01");
  const codes = (values: Record<string, unknown>) =>
    errorsOf(buildFunctionArguments(mean, values)).map((error) => error.path + ":" + error.code);
  it("lists each unknown key with its path", () => {
    expect(codes({ x: [1, 2], bogus: 1 })).toEqual(["bogus:unknown-control"]);
    expect(codes({ x: [1], options: { trim: 0.1, bogus: 1 } })).toEqual(["options.bogus:unknown-control"]);
    expect(codes({ x: [1], "options.bogus": 1 })).toEqual(["options.bogus:unknown-control"]);
  });
  it("always rejects __proto__, constructor and prototype", () => {
    const flat = JSON.parse('{"x":[1,2],"options.__proto__.polluted":1,"options.constructor.prototype.p":1,"__proto__":{"q":1}}');
    expect(codes(flat).sort()).toEqual(["__proto__:unknown-control", "options.__proto__.polluted:unknown-control",
      "options.constructor.prototype.p:unknown-control"]);
    const nested = JSON.parse('{"x":[1,2],"options":{"__proto__":{"polluted":1},"trim":0.1}}');
    expect(codes(nested)).toEqual(["options.__proto__:unknown-control"]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("R9-R12: the condition language", () => {
  const values = (entries: Record<string, unknown>, extra = {}) => ({ values: entries, identifiers: Object.keys(entries), ...extra });
  it("R9: -0 equals 0, NaN equals NaN", () => {
    expect(evaluateUiCondition("x == 0", values({ x: -0 }))).toBe(true);
    expect(evaluateUiCondition("x != 0", values({ x: -0 }))).toBe(false);
    expect(evaluateUiCondition("x == y", values({ x: Number.NaN, y: Number.NaN }))).toBe(true);
  });
  it("R10: length() of typed arrays and strings; null and undefined are unknown", () => {
    expect(evaluateUiCondition("length(x) == 3", values({ x: new Float64Array(3) }))).toBe(true);
    expect(evaluateUiCondition("length(x) == 2", values({ x: "ab" }))).toBe(true);
    expect(evaluateUiCondition("length(x) > 1", values({ x: null }))).toBe(true);
    expect(evaluateUiCondition("length(x) > 1", { identifiers: ["x"] })).toBe(true);
    expect(evaluateUiCondition("length(x) > 1 and false", values({ x: null }))).toBe(false);
  });
  it("R11: single- and double-quoted literals decode the same escapes", () => {
    for (const quote of ['"', "'"]) {
      const literal = (text: string) => quote + text + quote;
      expect(evaluateUiCondition("x == " + literal("a\\nb"), values({ x: "a\nb" }))).toBe(true);
      expect(evaluateUiCondition("x == " + literal("a\\tb\\\\c"), values({ x: "a\tb\\c" }))).toBe(true);
      expect(evaluateUiCondition("x == " + literal("\\u00e9\\'\\\""), values({ x: "é'\"" }))).toBe(true);
    }
  });
  it("R12: a fitClass comparison without fitClass is undecided (the control is shown)", () => {
    expect(evaluateUiCondition("fitClass != null", { unknown: ["fitClass"] })).toBe(true);
    expect(evaluateUiCondition("fitClass == null", { unknown: ["fitClass"] })).toBe(true);
    const definition: ResolvedUiDefinition = {
      functionId: "f", name: "f", description: "", areas: [], uiRole: "analysis", overloadId: "sig-01",
      overloadIds: ["sig-01"], signature: "", parameters: [], initialValues: {},
      controls: [{ path: "a", widget: "text-input", source: "test", label: "a", help: "", required: false, order: 1,
        visibleWhen: "fitClass != null" }],
    };
    expect(paths(getVisibleUiControls(definition))).toEqual(["a"]);
    expect(paths(getVisibleUiControls(definition, {}, { fitClass: "lm" }))).toEqual(["a"]);
    // a control not given (no default) still compares with null as "not given"
    expect(evaluateUiCondition("y != null", { identifiers: ["y"], unknown: ["y"] })).toBe(false);
  });
});

describe("R13: translate looks up own messages only", () => {
  const translator = createUiTranslator(createUiLocalizationCatalog({ locale: "en", messages: { a: "A {x}" } }), "en");
  it("treats inherited names as missing messages", () => {
    for (const id of ["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf"]) {
      expect(translator.translate(id)).toBeUndefined();
      expect(translator.translate(id, { x: 1 })).toBeUndefined();
    }
    expect(translator.translate("a", { x: 1 })).toBe("A 1");
    const control: UiControlMetadata = { path: "p", widget: "text-input", source: "test", label: "Label", help: "Help",
      required: false, order: 1, labelMessageId: "constructor", helpMessageId: "toString" };
    const localized = localizeUiControl(control, translator);
    expect([localized.label, localized.help]).toEqual(["Label", "Help"]);
  });
});

describe("the whole metadata (smoke)", () => {
  it("every overload resolves, evaluates and builds from its initial values, also with every optional control cleared", () => {
    const manifest = allMetadata();
    const problems: string[] = [];
    let overloads = 0;
    for (const fn of manifest.functions) {
      for (const overload of fn.overloads) {
        overloads++;
        const where = fn.name + "/" + overload.id;
        try {
          const definition = resolveUiDefinition(manifest, fn.id, overload.id);
          const cleared: Record<string, unknown> = { ...definition.initialValues };
          for (const control of definition.controls) {
            if (control.widget !== "group" && !control.required) cleared[control.path] = undefined;
          }
          for (const values of [definition.initialValues, cleared]) {
            for (const context of [{}, { fitClass: "lm" }, { fitClass: "lmer" }]) {
              getVisibleUiControls(definition, values, context);
              const result = buildFunctionArguments(definition, values, context);
              const bad = errorsOf(result).filter((error) => error.code !== "required");
              if (bad.length > 0) problems.push(where + " " + JSON.stringify(bad));
            }
          }
        } catch (error) {
          problems.push(where + " threw " + String(error));
        }
      }
    }
    expect(overloads).toBeGreaterThan(1000);
    expect(problems).toEqual([]);
  });
});
