// The input errors in every language (0.1.1): each error of buildFunctionArguments carries a message ID and parameters,
// formatUiInputError gives its text in the translator's language with the control's translated label, and falls back
// to English. Every error code the runtime emits is covered, and every locale has the texts.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildFunctionArguments,
  createUiLocalizationCatalog,
  createUiTranslator,
  formatUiInputError,
  resolveUiDefinition,
  UI_INPUT_ERROR_MESSAGES,
  validateUiLocalizationCatalog,
} from "../src/index.js";
import type { ResolvedUiDefinition, UiInputError, UiLocaleResource, UiTypeShape } from "../src/index.js";
import { localeArea, localeIndex, metadataFor } from "./helpers/metadata.js";

const numberShape = { kind: "number", text: "number" };
const optional = (name: string, type: UiTypeShape) => ({ name, optional: true, type });
const definition: ResolvedUiDefinition = {
  functionId: "f", name: "f", description: "", areas: [], uiRole: "analysis", overloadId: "sig-01", overloadIds: ["sig-01"],
  signature: "(x: number[], options?: Options)",
  parameters: [
    { name: "x", position: 1, required: true, rest: false, typeText: "number[]", shape: { kind: "array", text: "number[]", element: numberShape } },
    { name: "options", position: 2, required: false, rest: false, typeText: "Options", shape: {
      kind: "object", text: "Options", allowsUndefined: true, properties: [
        optional("level", numberShape), optional("n", numberShape), optional("k", numberShape),
        optional("method", { kind: "string", text: "string" }),
      ] } },
  ],
  controls: [
    { path: "x", widget: "numeric-vector-input", source: "test", label: "Values", help: "", required: true, order: 1 },
    { path: "options", widget: "group", source: "test", label: "Options", help: "", required: false, order: 2 },
    { path: "options.level", widget: "number-input", source: "test", label: "Level", help: "", required: false, order: 1,
      min: 0, max: 1, constraintSource: "verified" },
    { path: "options.n", widget: "integer-input", source: "test", label: "Count", help: "", required: false, order: 2,
      integer: true, min: 1, constraintSource: "verified" },
    { path: "options.k", widget: "integer-input", source: "test", label: "Order", help: "", required: false, order: 3,
      integer: true, constraintSource: "verified" },
    { path: "options.method", widget: "select", source: "test", label: "Method", help: "", required: false, order: 4,
      acceptedValues: ["a", "b"] },
  ],
  initialValues: {},
};
const restDefinition: ResolvedUiDefinition = {
  ...definition, functionId: "g", name: "g", signature: "(...values: number[])",
  parameters: [{ name: "values", position: 1, required: false, rest: true, typeText: "number[]",
    shape: { kind: "array", text: "number[]", element: numberShape } }],
  controls: [{ path: "values", widget: "numeric-vector-input", source: "test", label: "Values", help: "", required: false, order: 1 }],
};

function errorsOf(values: Record<string, unknown>, of = definition): readonly UiInputError[] {
  const built = buildFunctionArguments(of, values);
  if (built.ok) throw new Error("expected errors for " + JSON.stringify(values));
  return built.errors;
}
const one = (values: Record<string, unknown>, of = definition): UiInputError => {
  const errors = errorsOf(values, of);
  expect(errors).toHaveLength(1);
  return errors[0]!;
};

const rendererFile = (locale: string): UiLocaleResource => localeArea(locale, "renderer");
const LOCALES = Object.keys(localeIndex.locales);
const ERROR_IDS = Object.values(UI_INPUT_ERROR_MESSAGES);

describe("input errors: message IDs and parameters", () => {
  const x = [1, 2];
  it.each([
    ["required", {}, "x", UI_INPUT_ERROR_MESSAGES.required, {}],
    ["type", { x: "abc" }, "x", UI_INPUT_ERROR_MESSAGES.type, {}],
    ["choice", { x, "options.method": "c" }, "options.method", UI_INPUT_ERROR_MESSAGES.choice, {}],
    ["range", { x, "options.level": 2 }, "options.level", UI_INPUT_ERROR_MESSAGES.range, { interval: "[0, 1]" }],
    ["range", { x, "options.n": 0.5 }, "options.n", UI_INPUT_ERROR_MESSAGES.integerRange, { interval: "[1, ∞)" }],
    ["range", { x, "options.k": 1.5 }, "options.k", UI_INPUT_ERROR_MESSAGES.integer, {}],
    ["unknown-control", { x, bogus: 1 }, "bogus", UI_INPUT_ERROR_MESSAGES.unknownControl, {}],
    ["unknown-control", { x, "options.constructor": 1 }, "options.constructor", UI_INPUT_ERROR_MESSAGES.reservedName, {}],
  ] as const)("%s at %j gives its message ID", (code, values, path, messageId, extra) => {
    const error = one(values);
    expect(error).toMatchObject({ code, path, messageId });
    const control = definition.controls.find((item) => item.path === path);
    expect(error.params).toEqual({ ...extra, label: control?.label ?? path, path });
    expect(error.labelMessageId).toBe(control ? "f:sig-01:" + path + ":label" : undefined);
    expect(error.message).toMatch(/\S/); // the English text for developers stays
  });

  it("type, for a rest parameter that is not an array", () => {
    expect(one({ values: 5 }, restDefinition)).toMatchObject({
      code: "type", path: "values", messageId: UI_INPUT_ERROR_MESSAGES.restType,
      message: "A rest parameter must be supplied as an array.", labelMessageId: "g:sig-01:values:label",
    });
  });

  it("an exclusive and an open bound in interval notation", () => {
    const exclusive: ResolvedUiDefinition = { ...definition, controls: definition.controls.map(({ min, ...control }) =>
      control.path === "options.level" ? { ...control, exclusiveMax: true } : { ...control, ...(min === undefined ? {} : { min }) }) };
    expect(one({ x, "options.level": 1 }, exclusive).params?.interval).toBe("(−∞, 1)");
  });

  it("a control's own labelMessageId is the one looked up", () => {
    const own: ResolvedUiDefinition = { ...definition, controls: definition.controls.map((control) =>
      control.path === "x" ? { ...control, labelMessageId: "app.x.label" } : control) };
    expect(one({}, own).labelMessageId).toBe("app.x.label");
  });
});

describe("formatUiInputError", () => {
  const german = createUiTranslator(createUiLocalizationCatalog(
    rendererFile("en"), rendererFile("de"), { locale: "de", messages: { "f:sig-01:x:label": "Werte" } },
  ), "de");

  it("gives the text in the translator's language, with the control's translated label", () => {
    expect(formatUiInputError(one({}), german)).toBe("Das Feld „Werte“ ist erforderlich.");
    // a label the translator lacks: the label of the definition
    expect(formatUiInputError(one({ x: [1], "options.level": 2 }), german)).toBe("„Level“ muss im Bereich [0, 1] liegen.");
    expect(formatUiInputError(one({ x: [1], bogus: 1 }), german)).toBe("„bogus“ ist keine Einstellung dieses Formulars.");
  });

  it("falls back to English: no translator, or a language without the texts", () => {
    expect(formatUiInputError(one({}))).toBe("Values is required.");
    expect(formatUiInputError(one({ x: [1], "options.n": 0 }))).toBe("Count must be an integer in [1, ∞).");
    const korean = createUiTranslator(createUiLocalizationCatalog(
      { locale: "ko", messages: { "f:sig-01:x:label": "값" } },
    ), "ko", { fallbackLocales: [] });
    expect(formatUiInputError(one({}), korean)).toBe("값 is required.");
    // with the English renderer.json as the fallback of the catalog: the same English text
    const fallback = createUiTranslator(createUiLocalizationCatalog(rendererFile("en")), "ko");
    expect(formatUiInputError(one({}), fallback)).toBe("Values is required.");
  });

  it("gives an error without a message ID (made by an application) as its message", () => {
    expect(formatUiInputError({ path: "x", code: "required", message: "Own text." }, german)).toBe("Own text.");
    expect(formatUiInputError({ path: "x", code: "required", message: "Own text.", messageId: "constructor" })).toBe("Own text.");
  });

  it("formats an error of the real metadata in Japanese with the package's locale files", () => {
    const metadata = metadataFor("mean");
    const mean = metadata.functions.find((item) => item.name === "mean")!;
    const resolved = resolveUiDefinition(metadata, mean.id, "sig-01");
    const errors = buildFunctionArguments(resolved, {});
    expect(errors.ok).toBe(false);
    const japanese = createUiTranslator(createUiLocalizationCatalog(
      rendererFile("en"), localeArea("en", "descriptive"), rendererFile("ja"), localeArea("ja", "descriptive"),
    ), "ja");
    expect(!errors.ok && errors.errors.map((error) => formatUiInputError(error, japanese)))
      .toEqual(["「数値の観測値」を指定してください。"]);
  });
});

describe("input error texts in the locale files", () => {
  it("every locale has every error text, with the placeholders of the English", () => {
    for (const locale of LOCALES) {
      const messages = rendererFile(locale).messages;
      for (const id of ERROR_IDS) expect(messages[id], locale + " " + id).toMatch(/\S/);
    }
    const issues = validateUiLocalizationCatalog(createUiLocalizationCatalog(...LOCALES.map((locale) => ({
      locale, messages: Object.fromEntries(ERROR_IDS.map((id) => [id, rendererFile(locale).messages[id]!])),
    }))));
    expect(issues).toEqual([]);
  });

  it("the package's English (the fallback without a translator) is that of locales/en/renderer.json", () => {
    const english = createUiTranslator(createUiLocalizationCatalog(rendererFile("en")), "en");
    const levelsDefinition: ResolvedUiDefinition = {
      ...definition,
      parameters: [
        { name: "status", position: 1, required: true, rest: false, typeText: "string[]",
          shape: { kind: "array", element: { kind: "string" } } },
        ...definition.parameters.slice(1),
      ],
      controls: [
        { path: "status", widget: "array-input", source: "test", label: "Status", help: "", required: true, order: 0 },
        { path: "options.levels", widget: "record-input", source: "test", label: "Levels", help: "", required: false, order: 1,
          levelLists: [{ key: "status", count: 2, meaning: "binary", valuesFrom: "status" }] },
      ],
    };
    const levelErrors = errorsOf({ status: ["alive", "dead"], options: { levels: { status: ["alive", "lost"] } } }, levelsDefinition);
    const samples = [one({}), one({ x: "abc" }), one({ values: 5 }, restDefinition), one({ x: [1], "options.method": "c" }),
      one({ x: [1], "options.level": 2 }), one({ x: [1], "options.n": 0 }), one({ x: [1], "options.k": 1.5 }),
      one({ x: [1], bogus: 1 }), one({ x: [1], "options.constructor": 1 }), ...levelErrors];
    expect(new Set(samples.map((error) => error.messageId))).toEqual(new Set(ERROR_IDS));
    for (const error of samples) expect(formatUiInputError(error)).toBe(formatUiInputError(error, english));
  });

  it("the locale files have the texts of scripts/renderer-messages.json in every language", () => {
    const source = JSON.parse(readFileSync(new URL("../scripts/renderer-messages.json", import.meta.url), "utf8"));
    for (const locale of LOCALES) {
      const messages = rendererFile(locale).messages;
      expect(Object.keys(messages).sort(), locale).toEqual(Object.keys(source).sort());
      for (const id of Object.keys(source)) expect(messages[id], locale + " " + id).toBe(source[id][locale]);
    }
  });
});
