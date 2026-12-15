/**
 * The locale files of rstats-ui: locales/<locale>/<area>.json (one resource per area of the metadata, plus
 * renderer.json for the renderer's own texts) and locales/index.json (the languages and areas).
 *
 * Sources: English and Japanese come from rStats.js (scripts/build-metadata.mjs). The other languages, and the Japanese
 * texts rStats.js does not have, come from the translation memories translations/<locale>.json (English text ->
 * translation, written by scripts/translate-locales.mjs), so a text that repeats across controls is translated once
 * and a rebuild of the metadata keeps every translation whose English is unchanged. translations/ja-gaps.json lists
 * the message IDs whose Japanese is from the memory (not from rStats.js), so the files can be rebuilt without rStats.js.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The languages of the package: English, Japanese and the six of rStats.js's /locales (the same tags). */
export const LANGUAGES = [
  { tag: "en", name: "English" },
  { tag: "ja", name: "日本語" },
  { tag: "zh-Hans", name: "简体中文" },
  { tag: "ko", name: "한국어" },
  { tag: "es", name: "Español" },
  { tag: "de", name: "Deutsch" },
  { tag: "fr", name: "Français" },
  { tag: "pt-BR", name: "Português (Brasil)" },
];
export const RENDERER_AREA = "renderer";
const SOURCE = {
  en: "rStats.js: the TSDoc and the UI specification",
  ja: "rStats.js: the Japanese API translations and the UI specification; the rest machine-translated from the English",
};
export const MACHINE_SOURCE = "machine-translated from the English (anthropic/claude-haiku-5.5 through OpenRouter, "
  + "scripts/translate-locales.mjs), samples reviewed";

const byKey = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);
/** A JSON object with one entry of `field` per line (readable diffs), the other fields on the first line. */
export function stringifyWithEntries(head, field, entries) {
  const lines = Object.entries(entries).sort(byKey).map(([key, value]) => JSON.stringify(key) + ":" + JSON.stringify(value));
  const first = JSON.stringify({ ...head, [field]: {} });
  return first.slice(0, -3) + "{\n" + lines.join(",\n") + "\n}}\n";
}

export const memoryFile = (root, tag) => join(root, "translations", tag + ".json");
/** The translation memory of a language: { locale, texts: { English: translation } }. */
export function readMemory(root, tag) {
  const file = memoryFile(root, tag);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { locale: tag, texts: {} };
}
export function writeMemory(root, tag, memory) {
  mkdirSync(join(root, "translations"), { recursive: true });
  const { texts, ...head } = memory;
  writeFileSync(memoryFile(root, tag), stringifyWithEntries({ ...head, locale: tag }, "texts", texts));
}

/** The English messages and the Japanese messages from rStats.js, by area, read back from the locale files. */
export function readLocaleSources(root) {
  const index = JSON.parse(readFileSync(join(root, "locales/index.json"), "utf8"));
  const gaps = new Set(JSON.parse(readFileSync(join(root, "translations/ja-gaps.json"), "utf8")).ids);
  const read = (tag) => new Map(Object.keys(index.areas).map((area) =>
    [area, JSON.parse(readFileSync(join(root, "locales", tag, area + ".json"), "utf8")).messages]));
  const en = read("en");
  const ja = new Map([...read("ja")].map(([area, messages]) =>
    [area, Object.fromEntries(Object.entries(messages).filter(([id]) => !gaps.has(id)))]));
  const { formatVersion, generatedBy, rstats, manifestFormatVersion } = index;
  return { header: { formatVersion, generatedBy, rstats, manifestFormatVersion }, en, ja };
}

/**
 * Writes locales/ (removed first) from the English and Japanese sources (Map area -> { id: text }) and the translation
 * memories, and translations/ja-gaps.json. Returns the sizes, for the log.
 */
export function writeLocaleFiles(root, { header, en, ja }) {
  const dir = join(root, "locales");
  rmSync(dir, { recursive: true, force: true });
  const areas = [...en.keys()].sort();
  const summary = { locales: {}, bytes: {} };
  const gaps = [];
  const index = { ...header, defaultLocale: "en", locales: {}, areas: {} };
  for (const { tag, name } of LANGUAGES) {
    mkdirSync(join(dir, tag), { recursive: true });
    const memory = tag === "en" ? {} : readMemory(root, tag).texts;
    let messages = 0;
    let missing = 0;
    let machine = 0;
    let bytes = 0;
    for (const area of areas) {
      const out = {};
      for (const [id, text] of Object.entries(en.get(area))) {
        if (tag === "en") out[id] = text;
        else if (tag === "ja" && ja.get(area)?.[id] !== undefined) out[id] = ja.get(area)[id];
        else if (memory[text] !== undefined) {
          out[id] = memory[text];
          machine++;
          if (tag === "ja") gaps.push(id);
        } else missing++;
      }
      messages += Object.keys(out).length;
      const text = stringifyWithEntries({ ...header, locale: tag, area }, "messages", out);
      writeFileSync(join(dir, tag, area + ".json"), text);
      bytes += Buffer.byteLength(text);
      if (tag === "en") index.areas[area] = { file: area + ".json", messages: Object.keys(out).length };
    }
    index.locales[tag] = { name, source: SOURCE[tag] ?? MACHINE_SOURCE, messages, machineTranslated: machine, missing };
    summary.locales[tag] = { messages, machineTranslated: machine, missing };
    summary.bytes[tag] = bytes;
  }
  writeFileSync(join(dir, "index.json"), JSON.stringify(index, null, 1) + "\n");
  mkdirSync(join(root, "translations"), { recursive: true });
  const note = "The message IDs whose Japanese text comes from translations/ja.json (rStats.js has none for them).";
  writeFileSync(join(root, "translations/ja-gaps.json"), JSON.stringify({ note }).slice(0, -1) + ',"ids":[\n'
    + gaps.sort().map((id) => JSON.stringify(id)).join(",\n") + "\n]}\n");
  return summary;
}

/** Every locale file's size in bytes, by locale. */
export function localeSizes(root) {
  const dir = join(root, "locales");
  const sizes = {};
  for (const tag of readdirSync(dir)) {
    if (tag.endsWith(".json")) continue;
    sizes[tag] = readdirSync(join(dir, tag)).reduce((sum, file) => sum + readFileSync(join(dir, tag, file)).length, 0);
  }
  return sizes;
}
