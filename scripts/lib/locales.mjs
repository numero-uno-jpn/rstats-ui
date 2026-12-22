/**
 * The locale files of rstats-ui: locales/<locale>/<area>.json (one resource per area of the metadata, plus
 * renderer.json for the renderer's own texts) and locales/index.json (the languages and areas).
 *
 * The texts of the functions' forms come from rStats.js (spec/rstats-cs/locales/, the same place, shape and rules for
 * the seven translations); the renderer's own texts from scripts/renderer-messages.json. scripts/build-metadata.mjs
 * writes both; nothing is translated or changed here.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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
/**
 * The TSDoc links of rStats.js's texts as a form shows them: `{@link X}` becomes the inline code `` `X` `` and
 * `{@link X | text}` becomes `text` (TSDoc's two forms; `{@link X }` with a space too). Placeholders such as `{widget}`
 * are not links and stay. Renderers show inline code with splitUiInlineCode (src/text.ts). Used for the texts of
 * the metadata (scripts/build-metadata.mjs); the texts of rStats.js's locale files are already in this form.
 */
export function presentMarkup(text) {
  return text
    .replace(/\{@link\s+[^}|]*\|\s*([^}]*?)\s*\}/g, "$1")
    .replace(/\{@link\s+([^}\s|]+)\s*\}/g, "`$1`");
}

const byKey = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);
/** A JSON object with one entry of `field` per line (readable diffs), the other fields on the first line. */
export function stringifyWithEntries(head, field, entries) {
  const lines = Object.entries(entries).sort(byKey).map(([key, value]) => JSON.stringify(key) + ":" + JSON.stringify(value));
  const first = JSON.stringify({ ...head, [field]: {} });
  return first.slice(0, -3) + "{\n" + lines.join(",\n") + "\n}}\n";
}

/**
 * Writes locales/ (removed first). `messages`: Map locale -> Map area -> { id: text }; `machine`: Map locale -> the
 * number of its texts that a model wrote. Returns the counts by locale.
 */
export function writeLocaleFiles(root, { header, messages, machine }) {
  const dir = join(root, "locales");
  rmSync(dir, { recursive: true, force: true });
  const english = messages.get("en");
  const areas = [...english.keys()].sort();
  const summary = {};
  const index = { ...header, defaultLocale: "en", locales: {}, areas: {} };
  for (const { tag, name } of LANGUAGES) {
    mkdirSync(join(dir, tag), { recursive: true });
    let count = 0;
    let missing = 0;
    for (const area of areas) {
      const out = messages.get(tag).get(area) ?? {};
      count += Object.keys(out).length;
      missing += Object.keys(english.get(area)).filter((id) => !Object.hasOwn(out, id)).length;
      writeFileSync(join(dir, tag, area + ".json"), stringifyWithEntries({ ...header, locale: tag, area }, "messages", out));
      if (tag === "en") index.areas[area] = { file: area + ".json", messages: Object.keys(out).length };
    }
    summary[tag] = { messages: count, machineTranslated: machine.get(tag) ?? 0, missing };
    const source = `rStats.js spec/rstats-cs/locales/${tag} and scripts/renderer-messages.json`;
    index.locales[tag] = { name, source, ...summary[tag] };
  }
  writeFileSync(join(dir, "index.json"), JSON.stringify(index, null, 1) + "\n");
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
