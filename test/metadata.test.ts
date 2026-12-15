// The generated metadata and locale resources (scripts/build-metadata.mjs): consistent files, every overload resolvable,
// every condition evaluable, labels and messages for every control of the analysis and support functions.
import { describe, expect, it } from "vitest";
import {
  createUiChoiceMessageId,
  createUiControlMessageId,
  createUiLocalizationCatalog,
  createUiTranslator,
  evaluateUiCondition,
  getVisibleUiControls,
  resolveUiDefinition,
  validateUiLocalizationCatalog,
} from "../src/index.js";
import { allMetadata, areaMetadata, englishMessages, japaneseMessages, localeArea, localeIndex, metadataIndex } from "./helpers/metadata.js";

const manifest = allMetadata();
const userFacing = manifest.functions.filter((fn) => fn.uiRole === "analysis" || fn.uiRole === "support");

describe("metadata files", () => {
  it("record the rStats.js release whose src they describe", () => {
    expect(metadataIndex.rstats?.version).toBe("1.45.0");
    expect(metadataIndex.rstats?.srcEqualsTag).toBe(true);
    expect(metadataIndex.rstats?.tag).toBe("v1.45.0");
    for (const area of Object.values(metadataIndex.areas)) {
      expect(areaMetadata(area.file).rstats).toEqual(metadataIndex.rstats);
    }
    expect(localeIndex.rstats).toEqual(metadataIndex.rstats);
  });

  it("have one locale file per language and area, with the messages of that area's functions", () => {
    expect(Object.keys(localeIndex.locales)).toEqual(["en", "ja", "zh-Hans", "ko", "es", "de", "fr", "pt-BR"]);
    expect(Object.keys(localeIndex.areas).sort()).toEqual([...Object.keys(metadataIndex.areas), "renderer"].sort());
    const areaOf = new Map(metadataIndex.functions.map((entry) => [entry.name, entry.file.replace(/\.json$/, "")]));
    for (const locale of Object.keys(localeIndex.locales)) {
      let count = 0;
      for (const area of Object.keys(localeIndex.areas)) {
        const resource = localeArea(locale, area);
        expect(resource.locale).toBe(locale);
        expect(resource.area).toBe(area);
        expect(resource.rstats).toEqual(metadataIndex.rstats);
        for (const id of Object.keys(resource.messages)) {
          expect(area === "renderer" ? id.startsWith("ui.") : areaOf.get(id.slice(0, id.indexOf(":"))) === area, locale + " " + id).toBe(true);
          if (locale !== "en") expect(englishMessages.messages[id], locale + " " + id).toBeDefined();
        }
        count += Object.keys(resource.messages).length;
      }
      expect(count).toBe(localeIndex.locales[locale]!.messages);
    }
    expect(localeIndex.locales.en!.messages).toBe(Object.keys(englishMessages.messages).length);
  });

  it("index every function once, in the file that describes it", () => {
    expect(metadataIndex.functions).toHaveLength(manifest.functions.length);
    expect(new Set(metadataIndex.functions.map((item) => item.id)).size).toBe(metadataIndex.functions.length);
    for (const entry of metadataIndex.functions) {
      const fn = areaMetadata(entry.file).functions.find((item) => item.id === entry.id);
      expect(fn?.overloads.map((overload) => overload.id)).toEqual(entry.overloads);
    }
  });

  it("resolve every overload of every function", () => {
    let overloads = 0;
    for (const fn of manifest.functions) {
      for (const overload of fn.overloads) {
        const definition = resolveUiDefinition(manifest, fn.id, overload.id);
        expect(definition.controls.length).toBe(overload.controls.length);
        overloads++;
      }
    }
    expect(overloads).toBe(1036);
  });

  it("have conditions that parse and evaluate with and without fitClass", () => {
    let conditions = 0;
    for (const fn of manifest.functions) {
      for (const overload of fn.overloads) {
        const definition = resolveUiDefinition(manifest, fn.id, overload.id);
        for (const context of [{}, { fitClass: "lm" }, { fitClass: "clm" }]) {
          expect(() => getVisibleUiControls(definition, definition.initialValues, context)).not.toThrow();
        }
        for (const control of overload.controls) {
          if (!control.visibleWhen) continue;
          conditions++;
          expect(() => evaluateUiCondition(control.visibleWhen!, {
            overload: overload.id,
            fitClass: "lm",
            values: definition.initialValues,
            identifiers: overload.controls.map((item) => item.path),
            literals: fn.overloads.map((item) => item.id),
          }), fn.name + "/" + overload.id + " " + control.path + ": " + control.visibleWhen).not.toThrow();
        }
      }
    }
    expect(conditions).toBeGreaterThan(400);
  });

  it("give every control of the analysis and support functions a label and a Japanese label", () => {
    const translator = createUiTranslator(createUiLocalizationCatalog(englishMessages, japaneseMessages), "ja", { fallbackLocales: [] });
    const missing: string[] = [];
    for (const fn of userFacing) {
      for (const overload of fn.overloads) {
        for (const control of overload.controls) {
          const id = createUiControlMessageId(fn.name, overload.id, control.path, "label");
          if (!control.label.trim() || englishMessages.messages[id] !== control.label) missing.push("en " + fn.name + ":" + control.path);
          if (!translator.translate(id)) missing.push("ja " + fn.name + ":" + control.path);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("have English messages for every help and choice text of the metadata", () => {
    const missing: string[] = [];
    for (const fn of manifest.functions) {
      for (const overload of fn.overloads) {
        for (const control of overload.controls) {
          if (control.help) {
            const id = createUiControlMessageId(fn.name, overload.id, control.path, "help");
            if (englishMessages.messages[id] !== control.help) missing.push(fn.name + ":" + control.path);
          }
          for (const choice of control.choices ?? []) {
            if (!choice.help) continue;
            const id = createUiChoiceMessageId(fn.name, overload.id, control.path, choice.value, "help");
            if (englishMessages.messages[id] !== choice.help) missing.push(fn.name + ":" + control.path + "=" + String(choice.value));
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("have locale resources that form a valid catalog with the same placeholders", () => {
    expect(validateUiLocalizationCatalog(createUiLocalizationCatalog(englishMessages, japaneseMessages))).toEqual([]);
  });

  it("translate a resolved definition with the stable message IDs", () => {
    const translator = createUiTranslator(createUiLocalizationCatalog(englishMessages, japaneseMessages), "ja");
    const emmeans = manifest.functions.find((fn) => fn.name === "emmeans")!;
    const definition = resolveUiDefinition(manifest, emmeans.id, emmeans.overloads[0]!.id, translator);
    const mode = definition.controls.find((control) => control.path === "options.mode")!;
    expect(mode.label).toMatch(/[ぁ-んァ-ン一-龥]/);
    expect(mode.choices?.find((choice) => choice.value === "prob")?.help).toMatch(/[ぁ-んァ-ン一-龥]/);
    expect(definition.controls.find((control) => control.path === "options")?.label).toBe("オプション");
  });
});
