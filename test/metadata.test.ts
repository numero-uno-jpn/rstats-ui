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
import { readFileSync } from "node:fs";
import {
  allMetadata, areaMetadata, englishMessages, localeArea, localeIndex, localeResource, metadataIndex,
} from "./helpers/metadata.js";

/** The seven translations; every check below is the same for each. */
const TRANSLATED = ["ja", "zh-Hans", "ko", "es", "de", "fr", "pt-BR"];
const TOKEN = /\{@link\s[^}]*\}|`[^`]*`|\{[A-Za-z_][A-Za-z0-9_.-]*\}/g;
const tokenList = (text: string): string[] => (text.match(TOKEN) ?? []).map((token) => token.replace(/\s+/g, " ")).sort();
/** As rStats.js's scripts/rstats-cs/lib/locales.mjs: every token of the English kept; added only backticks around the English's words. */
function keepsTokens(english: string, translated: string): boolean {
  const extra = tokenList(translated);
  for (const token of tokenList(english)) {
    const at = extra.indexOf(token);
    if (at < 0) return false;
    extra.splice(at, 1);
  }
  return extra.every((token) => /^`[^`]+`$/.test(token) && english.includes(token.slice(1, -1)));
}

const manifest = allMetadata();
const userFacing = manifest.functions.filter((fn) => fn.uiRole === "analysis" || fn.uiRole === "support");

describe("metadata files", () => {
  it("record the rStats.js release whose src they describe", () => {
    expect(metadataIndex.rstats?.version).toBe("1.49.0");
    expect(metadataIndex.rstats?.srcEqualsTag).toBe(true);
    expect(metadataIndex.rstats?.tag).toBe("v1.49.0");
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
    expect(overloads).toBe(1136);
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

  it("give every control of the analysis and support functions a label in every language", () => {
    const translators = TRANSLATED.map((locale) => [locale, createUiTranslator(
      createUiLocalizationCatalog(englishMessages, localeResource(locale)), locale, { fallbackLocales: [] })] as const);
    const missing: string[] = [];
    for (const fn of userFacing) {
      for (const overload of fn.overloads) {
        for (const control of overload.controls) {
          const id = createUiControlMessageId(fn.name, overload.id, control.path, "label");
          if (!control.label.trim() || englishMessages.messages[id] !== control.label) missing.push("en " + fn.name + ":" + control.path);
          for (const [locale, translator] of translators) {
            if (!translator.translate(id)) missing.push(locale + " " + fn.name + ":" + control.path);
          }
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
    expect(validateUiLocalizationCatalog(createUiLocalizationCatalog(englishMessages, ...TRANSLATED.map(localeResource)))).toEqual([]);
  });

  it("have translations with the English's links, inline code and placeholders, in the language's script", () => {
    const script: Record<string, RegExp> = {
      ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, "zh-Hans": /\p{Script=Han}/u, ko: /\p{Script=Hangul}/u,
    };
    // labels that are only the name of the argument, kept in every language (the help text says what it is; the
    // translation memory is keyed by the English, so "beta" cannot be given the meaning it has in one function)
    const argumentNames = new Set(["ncp", "beta", "mu", "sigma", "meanlog", "sdlog", "Cvvc"]);
    const problems: string[] = [];
    for (const locale of TRANSLATED) {
      for (const [id, text] of Object.entries(localeResource(locale).messages)) {
        const english = englishMessages.messages[id]!;
        if (!keepsTokens(english, text)) problems.push(locale + " tokens " + id);
        // (an English text of code words only, such as the label "logP" of pkumar, may stay as it is)
        const words = english.replace(TOKEN, " ").split(/\s+/)
          .filter((word) => /\p{L}{2,}/u.test(word) && !/[0-9._]|\p{Ll}\p{Lu}/u.test(word));
        // (a Greek letter stands for its name: α for alpha)
        if (script[locale] && words.length > 0 && !script[locale]!.test(text) && !/^\p{Script=Greek}$/u.test(text) && !(argumentNames.has(english) && text === english)) {
          problems.push(locale + " script " + id);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("present the texts: no TSDoc links (inline code instead)", () => {
    const problems: string[] = [];
    for (const locale of Object.keys(localeIndex.locales)) {
      for (const [id, text] of Object.entries(localeResource(locale).messages)) {
        if (text.includes("{@link")) problems.push(locale + " link " + id);
      }
    }
    for (const fn of manifest.functions) {
      if (fn.description.includes("{@link")) problems.push("metadata description " + fn.name);
      for (const overload of fn.overloads) {
        for (const control of overload.controls) {
          const texts = [control.label, control.help, ...(control.choices ?? []).flatMap((choice) => [choice.label, choice.help])];
          if (texts.some((text) => text?.includes("{@link"))) problems.push("metadata " + fn.name + " " + control.path);
        }
      }
    }
    expect(problems).toEqual([]);
    // the link of rStats.js's "Result returned by {@link betareg}." is inline code in every language
    expect(englishMessages.messages["betaregConfint:sig-01:fit:help"]).toBe("Result returned by `betareg`.");
    for (const locale of TRANSLATED) {
      expect(localeResource(locale).messages["betaregConfint:sig-01:fit:help"], locale).toContain("`betareg`");
    }
  });

  it("translate every message into every language, and form a valid catalog", () => {
    const total = localeIndex.locales.en!.messages;
    for (const locale of TRANSLATED) {
      expect(localeIndex.locales[locale]!.missing, locale).toBe(0);
    }
    const all = createUiLocalizationCatalog(...Object.keys(localeIndex.locales).map(localeResource));
    expect(validateUiLocalizationCatalog(all)).toEqual([]);
    // pt-BR falls back to pt (none here) and then English; a missing message is the English text
    const brazil = createUiTranslator(all, "pt-BR");
    expect(brazil.translate("emmeans:sig-01:options.lmerDf:label")).toBe(localeResource("pt-BR").messages["emmeans:sig-01:options.lmerDf:label"]);
    expect(createUiTranslator(createUiLocalizationCatalog(englishMessages, { locale: "pt-BR", messages: {} }), "pt-BR")
      .translate("emmeans:sig-01:options.lmerDf:label")).toBe(englishMessages.messages["emmeans:sig-01:options.lmerDf:label"]);
  });

  it("translate a resolved definition with the stable message IDs", () => {
    const emmeans = manifest.functions.find((fn) => fn.name === "emmeans")!;
    const english = resolveUiDefinition(manifest, emmeans.id, emmeans.overloads[0]!.id);
    for (const locale of TRANSLATED) {
      const translator = createUiTranslator(createUiLocalizationCatalog(englishMessages, localeResource(locale)), locale);
      const definition = resolveUiDefinition(manifest, emmeans.id, emmeans.overloads[0]!.id, translator);
      const mode = definition.controls.find((control) => control.path === "options.mode")!;
      const original = english.controls.find((control) => control.path === "options.mode")!;
      expect(mode.label, locale).not.toBe(original.label);
      expect(mode.choices?.find((choice) => choice.value === "prob")?.help, locale)
        .not.toBe(original.choices?.find((choice) => choice.value === "prob")?.help);
      expect(definition.controls.find((control) => control.path === "options")?.label, locale)
        .toBe(localeResource(locale).messages["emmeans:sig-01:options:label"]);
    }
  });
});
