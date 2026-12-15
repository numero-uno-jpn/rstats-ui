import { describe, expect, it } from "vitest";
import {
  buildFunctionArguments,
  createUiChoiceMessageId,
  createUiControlMessageId,
  createUiTranslator,
  getUiLocalizationCoverage,
  resolveUiDefinition,
  validateUiLocalizationCatalog,
  validateUiLocalizationReferences,
} from "../src/ui/index.js";
import type { UiLocalizationCatalog, UiMetadataManifest } from "../src/ui/index.js";

const catalog: UiLocalizationCatalog = {
  formatVersion: "1.0.0",
  resources: [
    {
      locale: "ja",
      messages: {
        "demo.adjustment.label": "P値の補正方法",
        "demo.adjustment.help": "多重検定における補正方法を指定します。",
        "demo.bh.label": "Benjamini-Hochberg法",
        "demo.bh.help": "偽発見率（FDR）を制御します。",
        "demo.count": "{count} 件",
      },
    },
    {
      locale: "en",
      messages: {
        "demo.adjustment.label": "P-value adjustment method",
        "demo.adjustment.help": "Select the multiple-testing adjustment method.",
        "demo.bh.label": "Benjamini-Hochberg",
        "demo.bh.help": "Controls the false discovery rate (FDR).",
        "demo.count": "{count} items",
      },
    },
  ],
};

const manifest: UiMetadataManifest = {
  functions: [{
    id: "demo.adjust",
    name: "adjust",
    description: "",
    areas: ["tests"],
    uiRole: "analysis",
    overloads: [{
      id: "default",
      parameters: [{
        name: "p",
        position: 1,
        required: true,
        rest: false,
        typeText: "readonly number[]",
        shape: { kind: "array", text: "readonly number[]" },
      }, {
        name: "method",
        position: 2,
        required: false,
        rest: false,
        typeText: "string",
        shape: { kind: "string", text: "string" },
      }],
      returnType: "number[]",
      signature: "adjust(p, method?)",
      controls: [{
        path: "method",
        widget: "select",
        source: "test",
        label: "Method",
        help: "",
        labelMessageId: "demo.adjustment.label",
        helpMessageId: "demo.adjustment.help",
        required: false,
        order: 1,
        acceptedValues: ["BH", "holm"],
        choices: [{
          value: "BH",
          label: "BH",
          help: "",
          labelMessageId: "demo.bh.label",
          helpMessageId: "demo.bh.help",
        }, {
          value: "holm",
          label: "Holm",
        }],
      }],
    }],
  }],
};

describe("UI localization", () => {

  it("builds stable, type-aware message IDs from function and control identity", () => {
    const controlId = createUiControlMessageId("rstats.htest.adjust", "default", "options.method", "help");
    expect(controlId).toBe(createUiControlMessageId("rstats.htest.adjust", "default", "options.method", "help"));
    expect(controlId).not.toBe(createUiControlMessageId("rstats.htest.other", "default", "options.method", "help"));
    const stringValueId = createUiChoiceMessageId("f", "o", "options.method", "1", "label");
    const numberValueId = createUiChoiceMessageId("f", "o", "options.method", 1, "label");
    expect(stringValueId).not.toBe(numberValueId);
    expect(() => createUiChoiceMessageId("", "o", "path", "BH", "label")).toThrow(/non-empty/);
    expect(() => createUiChoiceMessageId("f", " ", "path", "BH", "label")).toThrow(/non-empty/);
    expect(() => createUiChoiceMessageId("f", "o", "", "BH", "label")).toThrow(/non-empty/);
    expect(() => createUiChoiceMessageId("f", "o", "path", Number.NaN, "label")).toThrow(/finite numbers/);
    expect(() => createUiChoiceMessageId("f", "o", "path", Number.POSITIVE_INFINITY, "help")).toThrow(/finite numbers/);
  });

  it("uses locale parents and fallback locales in order", () => {
    const translator = createUiTranslator(catalog, "ja-JP");
    expect(translator.locale).toBe("ja-JP");
    expect(translator.translate("demo.adjustment.label")).toBe("P値の補正方法");
    expect(translator.translate("demo.count", { count: 3 })).toBe("3 件");
    expect(translator.translate("missing.message")).toBeUndefined();
  });


  it("leaves ICU syntax intact unless an ICU formatter is injected", () => {
    const message = "{count, plural, one {# item} other {# items}}";
    const customCatalog: UiLocalizationCatalog = {
      formatVersion: "1.0.0",
      resources: [{ locale: "en", messages: { "demo.plural": message } }],
    };
    expect(createUiTranslator(customCatalog, "en").translate("demo.plural", { count: 2 })).toBe(message);
    const formatted = createUiTranslator(customCatalog, "en", {
      formatMessage: (source, params) => source + " :: " + String(params?.count),
    });
    expect(formatted.translate("demo.plural", { count: 2 })).toBe(message + " :: 2");
  });

  it("uses English fallback when a requested locale has no translation", () => {
    const translator = createUiTranslator(catalog, "fr-CA");
    expect(translator.translate("demo.adjustment.label")).toBe("P-value adjustment method");
  });

  it("localizes labels and choice help without changing API values", () => {
    const translator = createUiTranslator(catalog, "en");
    const definition = resolveUiDefinition(manifest, "demo.adjust", "default", translator);
    const control = definition.controls[0]!;
    expect(control.label).toBe("P-value adjustment method");
    expect(control.help).toBe("Select the multiple-testing adjustment method.");
    expect(control.choices?.[0]).toMatchObject({
      value: "BH",
      label: "Benjamini-Hochberg",
      help: "Controls the false discovery rate (FDR).",
    });
    const built = buildFunctionArguments(definition, { p: [0.01, 0.04], method: "BH" });
    expect(built).toEqual({ ok: true, args: [[0.01, 0.04], "BH"] });
    expect(definition.locale).toBe("en");
  });


  it("rejects duplicate or incomplete choice descriptors before rendering", () => {
    const fn = manifest.functions[0]!;
    const overload = fn.overloads[0]!;
    const control = overload.controls[0]!;
    const duplicate = {
      ...manifest,
      functions: [{
        ...fn,
        overloads: [{
          ...overload,
          controls: [{
            ...control,
            choices: [...control.choices!, { value: "BH", label: "Duplicate" }],
          }],
        }],
      }],
    };
    expect(() => resolveUiDefinition(duplicate, "demo.adjust", "default")).toThrow(/Duplicate choice value/);

    const incomplete = {
      ...manifest,
      functions: [{
        ...fn,
        overloads: [{
          ...overload,
          controls: [{
            ...control,
            choices: [{ value: "BH", label: "BH" }],
          }],
        }],
      }],
    };
    expect(() => resolveUiDefinition(incomplete, "demo.adjust", "default")).toThrow(/match accepted values/);
  });

  it("validates placeholder parity and locale tags", () => {
    expect(validateUiLocalizationCatalog(catalog)).toEqual([]);
    const invalid: UiLocalizationCatalog = {
      formatVersion: "1.0.0",
      resources: [
        { locale: "en", messages: { "x": "Count {count}" } },
        { locale: "ja", messages: { "x": "件数 {total}" } },
      ],
    };
    expect(validateUiLocalizationCatalog(invalid).some((issue) =>
      issue.code === "placeholder-mismatch" && issue.messageId === "x")).toBe(true);
  });


  it("detects missing and unreferenced locale messages", () => {
    const issues = validateUiLocalizationReferences(["demo.adjustment.label"], catalog);
    expect(issues.some((issue) => issue.code === "unused-message" && issue.messageId === "demo.bh.label")).toBe(true);
    expect(issues.some((issue) => issue.code === "missing-reference")).toBe(false);
    const missing = validateUiLocalizationReferences(["not.translated"], catalog);
    expect(missing.filter((issue) => issue.code === "missing-reference")).toHaveLength(2);
  });

  it("reports translation coverage by locale", () => {
    expect(getUiLocalizationCoverage(["a", "b", "a"], {
      formatVersion: "1.0.0",
      resources: [
        { locale: "en", messages: { a: "A" } },
        { locale: "ja", messages: { a: "A", b: "B" } },
      ],
    })).toEqual({
      en: { translated: 1, missing: 1 },
      ja: { translated: 2, missing: 0 },
    });
  });

  it("rejects duplicate and malformed locale resources", () => {
    expect(() => createUiTranslator({
      formatVersion: "1.0.0",
      resources: [
        { locale: "en", messages: {} },
        { locale: "EN", messages: {} },
      ],
    }, "en")).toThrow(/Duplicate locale/);
    expect(() => createUiTranslator(catalog, "not_a_locale")).toThrow(/Invalid BCP 47/);
  });
});
