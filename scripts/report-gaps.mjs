#!/usr/bin/env node
/**
 * What the generated metadata (metadata/*.json, locales/<locale>/<area>.json) still lacks, for the analysis and support functions
 * (and in total): controls without a label or help, in English and in each of the seven translations, and the controls that need an application
 * adapter, by widget (the list of docs/guide.md).
 *
 *   node scripts/report-gaps.mjs [--markdown] [--json <file>]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createUiControlMessageId } from "../src/i18n.ts";

const root = (path) => fileURLToPath(new URL("../" + path, import.meta.url));
const read = (path) => JSON.parse(readFileSync(root(path), "utf8"));
const argv = process.argv.slice(2);
const index = read("metadata/index.json");
const localeIndex = read("locales/index.json");
const messagesOf = (locale) => Object.assign({}, ...Object.keys(localeIndex.areas).map((area) => read(`locales/${locale}/${area}.json`).messages));
const en = messagesOf("en");
const translations = Object.keys(localeIndex.locales).filter((tag) => tag !== "en").map((tag) => [tag, messagesOf(tag)]);
const functions = Object.values(index.areas).flatMap((area) => read("metadata/" + area.file).functions);

const roles = ["analysis", "support", "developer"];
const counts = Object.fromEntries(roles.map((role) => [role, {
  functions: 0, controls: 0, noLabel: 0, noHelp: 0, adapterRequired: 0,
  // the controls whose label or help a language does not have, the same count for the seven translations
  untranslated: Object.fromEntries(translations.map(([tag]) => [tag, { label: 0, help: 0 }])),
}]));
const missingHelp = [];
const adapters = new Map();
for (const fn of functions) {
  const count = counts[fn.uiRole];
  if (!count) continue;
  count.functions++;
  for (const overload of fn.overloads) {
    for (const control of overload.controls) {
      count.controls++;
      const id = (field) => createUiControlMessageId(fn.name, overload.id, control.path, field);
      if (!control.label?.trim()) count.noLabel++;
      for (const [tag, messages] of translations) {
        if (!messages[id("label")]) count.untranslated[tag].label++;
        if (control.help?.trim() && !messages[id("help")]) count.untranslated[tag].help++;
      }
      if (!control.help?.trim()) {
        count.noHelp++;
        if (fn.uiRole !== "developer") missingHelp.push(`${fn.name}/${overload.id} ${control.path} (${control.widget})`);
      }
      if (!en[id("label")]) count.noLabel++;
      if (control.requiresAdapter) {
        count.adapterRequired++;
        if (fn.uiRole === "developer") continue;
        const entry = adapters.get(control.widget) ?? { widget: control.widget, controls: 0, functions: new Set() };
        entry.controls++;
        entry.functions.add(fn.name);
        adapters.set(control.widget, entry);
      }
    }
  }
}
const adapterList = [...adapters.values()].sort((a, b) => b.controls - a.controls || a.widget.localeCompare(b.widget))
  .map((entry) => ({ widget: entry.widget, controls: entry.controls, functions: [...entry.functions].sort() }));
const report = { rstats: index.rstats, counts, missingHelp, adapterRequired: adapterList };
if (argv.includes("--json")) writeFileSync(argv[argv.indexOf("--json") + 1], JSON.stringify(report, null, 1) + "\n");
const markdown = [];
const print = argv.includes("--update-docs") ? (line) => markdown.push(line) : (line) => console.log(line);
if (argv.includes("--markdown") || argv.includes("--update-docs")) {
  // the table of the guide (docs/guide.md, docs/guide.ja.md), then each widget's functions in full
  print("| widget | controls | functions |\n|---|---:|---:|");
  for (const entry of adapterList) print(`| \`${entry.widget}\` | ${entry.controls} | ${entry.functions.length} |`);
  print("");
  for (const entry of adapterList) {
    print(`<details><summary><code>${entry.widget}</code> (${entry.functions.length})</summary>\n\n${entry.functions.map((name) => "`" + name + "`").join(", ")}\n\n</details>\n`);
  }
} else {
  console.log(JSON.stringify({ rstats: index.rstats.version, counts, missingHelp: missingHelp.length,
    adapterRequiredByWidget: Object.fromEntries(adapterList.map((entry) => [entry.widget, entry.controls])) }, null, 1));
}

if (argv.includes("--update-docs")) {
  // the list between the markers of docs/guide.md and docs/guide.ja.md
  for (const file of ["docs/guide.md", "docs/guide.ja.md"]) {
    const text = readFileSync(root(file), "utf8");
    const start = "<!-- adapter-list:start -->";
    const end = "<!-- adapter-list:end -->";
    if (!text.includes(start) || !text.includes(end)) throw new Error(file + " has no adapter-list markers");
    const updated = text.slice(0, text.indexOf(start) + start.length) + "\n" + markdown.join("\n").trim() + "\n" + text.slice(text.indexOf(end));
    writeFileSync(root(file), updated);
    console.log("updated " + file);
  }
}
