/**
 * The locale files of rstats-ui: locales/<locale>/<area>.json (one resource per area of the metadata, plus
 * renderer.json for the renderer's own texts) and locales/index.json (the languages and areas).
 *
 * Sources: English and Japanese come from rStats.js (scripts/build-metadata.mjs). The other languages, and the Japanese
 * texts rStats.js does not have, come from the translation memories translations/<locale>.json (English text ->
 * translation, written by scripts/translate-locales.mjs), so a text that repeats across controls is translated once
 * and a rebuild of the metadata keeps every translation whose English is unchanged. translations/ja-gaps.json lists
 * the message IDs whose Japanese is from the memory (not from rStats.js), so the files can be rebuilt without rStats.js.
 *
 * Presentation (rstats-ui owns how the texts read in a form): when the files are written, every text goes through
 * presentText: the TSDoc links of rStats.js become inline code or their text (presentMarkup), and each language's
 * terminology table (TERM_REPLACEMENTS) is applied. The memories keep what the model wrote; the changes are made again
 * on every write, so a rebuild (scripts/build-metadata.mjs) or `translate-locales.mjs --apply-only` reapplies them.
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
  + "scripts/translate-locales.mjs; the texts new in 0.4.0 by a Claude Sonnet agent), samples reviewed";

/**
 * The TSDoc links of rStats.js's texts as a form shows them: `{@link X}` becomes the inline code `` `X` `` and
 * `{@link X | text}` becomes `text` (TSDoc's two forms; `{@link X }` with a space too). Placeholders such as `{widget}`
 * are not links and stay. Renderers show inline code with splitUiInlineCode (src/text.ts). Used for the help texts
 * (labels and choice labels have no links) of the locale files and of the metadata (scripts/build-metadata.mjs).
 */
export function presentMarkup(text) {
  return text
    .replace(/\{@link\s+[^}|]*\|\s*([^}]*?)\s*\}/g, "$1")
    .replace(/\{@link\s+([^}\s|]+)\s*\}/g, "`$1`");
}

/**
 * Terminology normalisation: [from, to] replacements applied, in order, to every text of a language when the locale
 * files are written (the texts from rStats.js and from the translation memory alike), so that one concept has one term
 * across the forms. Each entry was checked against every text where it occurs (2026-12-16); check again when adding one.
 * - ja: 欠測 for missing data (the glossary of rStats.js's Japanese API reference uses 欠測値 only; the 欠損 of the texts,
 *   from rStats.js's UI labels, all mean missing data: 欠損値の扱い, 欠損のある行の扱い, 欠損の重み), and パラメータ without
 *   the long vowel mark, as the API reference.
 * - ko: one term for "shape parameter", 형상 모수 (36 uses; 형상 매개변수 12 and 모양 모수 3 replaced), and the spacing of
 *   "scale parameter", 척도 모수 (5 uses; 척도모수 2 replaced). "rate parameter" has one form (비율 모수).
 */
export const TERM_REPLACEMENTS = {
  ja: [["欠損", "欠測"], ["パラメーター", "パラメータ"]],
  ko: [["형상 매개변수", "형상 모수"], ["모양 모수", "형상 모수"], ["척도모수", "척도 모수"]],
};

/**
 * A text of a language as the locale files hold it: presentMarkup, then the language's TERM_REPLACEMENTS. With
 * `counts` (an object), the number of each replacement made is added to counts["from -> to"].
 */
export function presentText(tag, text, counts) {
  let out = presentMarkup(text);
  for (const [from, to] of TERM_REPLACEMENTS[tag] ?? []) {
    const parts = out.split(from);
    if (parts.length === 1) continue;
    if (counts) counts[from + " -> " + to] = (counts[from + " -> " + to] ?? 0) + parts.length - 1;
    out = parts.join(to);
  }
  return out;
}

/**
 * A translation memory looked up by the presented English (presentMarkup of the key; the values presented too), so a
 * memory written from rStats.js's raw texts serves the presented English of the locale files. Two keys that present the
 * same (`{@link roc }` and `{@link roc}`) give the entry whose key is already presented, else the first in key order.
 */
export function presentMemory(texts) {
  const out = new Map();
  for (const [english, translation] of Object.entries(texts).sort(byKey)) {
    const key = presentMarkup(english);
    if (!out.has(key) || key === english) out.set(key, presentMarkup(translation));
  }
  return out;
}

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
 * memories, and translations/ja-gaps.json, every text through presentText. The English may be rStats.js's raw text or
 * the presented one read back (readLocaleSources); the memory is looked up by the presented English. Returns the
 * counts, and the replacements of TERM_REPLACEMENTS made, by locale, for the log.
 */
export function writeLocaleFiles(root, { header, en, ja }) {
  const dir = join(root, "locales");
  rmSync(dir, { recursive: true, force: true });
  const areas = [...en.keys()].sort();
  const summary = { locales: {}, bytes: {}, replacements: {} };
  const gaps = [];
  const index = { ...header, defaultLocale: "en", locales: {}, areas: {} };
  for (const { tag, name } of LANGUAGES) {
    mkdirSync(join(dir, tag), { recursive: true });
    const memory = tag === "en" ? new Map() : presentMemory(readMemory(root, tag).texts);
    const replacements = {};
    let messages = 0;
    let missing = 0;
    let machine = 0;
    let bytes = 0;
    for (const area of areas) {
      const out = {};
      for (const [id, text] of Object.entries(en.get(area))) {
        let value;
        if (tag === "en") value = text;
        else if (tag === "ja" && ja.get(area)?.[id] !== undefined) value = ja.get(area)[id];
        else if (memory.has(presentMarkup(text))) {
          value = memory.get(presentMarkup(text));
          machine++;
          if (tag === "ja") gaps.push(id);
        } else missing++;
        if (value !== undefined) out[id] = presentText(tag, value, replacements);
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
    if (Object.keys(replacements).length > 0) summary.replacements[tag] = replacements;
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
