#!/usr/bin/env node
/**
 * Translates the texts of the locale files (labels, help and choice help of every control, the renderer's texts) from
 * the English into the six languages of rStats.js's /locales (zh-Hans, ko, es, de, fr, pt-BR) and into Japanese where
 * rStats.js has no Japanese, with anthropic/claude-haiku-5.5 on OpenRouter (the user's choice), then rebuilds the locale
 * files (scripts/lib/locales.mjs).
 *
 *   node scripts/translate-locales.mjs [--locales zh-Hans,ko,...] [--budget 6] [--batch 60] [--workers 8]
 *                                      [--work <dir>] [--limit <n>] [--dry-run] [--apply-only] [--prune]
 *
 * - Each distinct English text is translated once (a text that repeats across controls and overloads too) and kept in
 *   the translation memory translations/<locale>.json (English -> translation); a text already there is not sent again.
 * - Batches of about 60 texts, JSON answers; the system prompt (cached) holds the rules and, as terminology examples,
 *   the words of rStats.js's format dictionary of that language (the published @numero-uno-jpn/rstats: localeDe() ...;
 *   for Japanese localeJa() and the API glossary of rStats.js, docs/ja/api-glossary.md, if the repository is beside).
 * - Mechanical checks before anything is kept: not empty; the {@link ...} tags, inline code and {name} placeholders
 *   of the English (backticks may be added around the English's own words, such as `true`); the numbers of the English kept; the expected script (Hangul for ko, Han for zh-Hans,
 *   kana or kanji for ja, Latin and no CJK for the others); no English left: a label of two or more words (code and
 *   single letters not counted: "Matrix x" may stay), or a help text, must not be the English unchanged, and English function words (the, of, and ...) outside code must not
 *   remain. A rejected text is sent once more with the problem; what still fails is not written (the runtime shows the
 *   English) and is listed in the report.
 * - --limit n sends only the first n texts of each language (a pilot).
 * - --mask-code sends the {@link ...} tags, inline code and {placeholders} as numbered markers (⟦1⟧, ⟦2⟧, ...) and puts
 *   them back in the answer, for the texts whose code the model keeps changing (`"1"` written as “1”, code that wraps
 *   lines); the checks run on the text with the code put back.
 * - --apply-only rebuilds the locale files from the memories without calling the model (after editing a memory by hand).
 * - --prune removes memory entries whose English is no longer in the locale files.
 * - The English of the locale files is presented (scripts/lib/locales.mjs presentMarkup: {@link X} as `X`), the memory
 *   keeps the texts as they were sent; both are compared presented (presentMemory), and new texts are sent presented.
 * Clean room: the material is only rstats-ui's and rStats.js's own English texts and dictionaries.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  LANGUAGES, localeSizes, presentMarkup, presentMemory, readLocaleSources, readMemory, writeLocaleFiles, writeMemory,
} from "./lib/locales.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const flag = (name, dflt) => { const i = argv.indexOf(`--${name}`); return i < 0 ? dflt : argv[i + 1]; };
const has = (name) => argv.includes(`--${name}`);
const MODEL = "anthropic/claude-haiku-5.5";
const TARGETS = LANGUAGES.map((item) => item.tag).filter((tag) => tag !== "en");
const targets = flag("locales") ? flag("locales").split(",") : TARGETS;
for (const tag of targets) if (!TARGETS.includes(tag)) throw new Error(`unknown locale ${tag}; one of ${TARGETS.join(", ")}`);
const budget = Number(flag("budget", "6"));
const batchSize = Number(flag("batch", "60"));
const maskCode = has("mask-code");
/** The text with its tokens (TOKEN: links, inline code, placeholders) as markers ⟦1⟧, ⟦2⟧, ..., and the tokens */
function masked(text) {
  const tokens = [];
  const out = text.replace(TOKEN, (token) => { tokens.push(token); return "⟦" + tokens.length + "⟧"; });
  return { text: out, tokens };
}
/** The answer with the markers replaced by their tokens; unchanged (so that the checks reject it) when a marker is lost or repeated */
function unmasked(answer, tokens) {
  if (typeof answer !== "string") return answer;
  for (let i = 1; i <= tokens.length; i++) if (answer.split("⟦" + i + "⟧").length !== 2) return answer;
  return answer.replace(/⟦(\d+)⟧/g, (marker, n) => tokens[Number(n) - 1] ?? marker);
}
const workers = Number(flag("workers", "8"));
const WORK = resolve(flag("work", join(tmpdir(), "rstats-ui-translate")));
mkdirSync(WORK, { recursive: true });
const ledger = join(WORK, "ledger.jsonl");
const log = join(WORK, "calls.log");

const sources = readLocaleSources(ROOT);
const rebuild = () => {
  const summary = writeLocaleFiles(ROOT, sources);
  for (const [tag, counts] of Object.entries(summary.replacements)) console.log(`terms ${tag}: ${JSON.stringify(counts)}`);
  const sizes = localeSizes(ROOT);
  for (const [tag, count] of Object.entries(summary.locales)) {
    console.log(`locales/${tag}/: ${count.messages} messages (${count.machineTranslated} from the memory, ${count.missing} missing), ${(sizes[tag] / 1024).toFixed(0)} kB`);
  }
};

// --- the texts: every distinct English text, with the kinds of its uses -------------------------------------------
const english = new Map(); // text -> Set(kind)
const kindOf = (id) => id.startsWith("ui.") ? "help" : id.endsWith(":label") ? "label" : id.includes("=") ? "choice-help" : "help";
for (const messages of sources.en.values()) {
  for (const [id, text] of Object.entries(messages)) {
    if (!english.has(text)) english.set(text, new Set());
    english.get(text).add(kindOf(id));
  }
}
// the Japanese texts rStats.js does not have
const japaneseGaps = new Set();
for (const [area, messages] of sources.en) {
  for (const [id, text] of Object.entries(messages)) if (sources.ja.get(area)?.[id] === undefined) japaneseGaps.add(text);
}

if (has("prune")) {
  for (const tag of TARGETS) {
    const memory = readMemory(ROOT, tag);
    const before = Object.keys(memory.texts).length;
    memory.texts = Object.fromEntries(Object.entries(memory.texts).filter(([en]) => english.has(presentMarkup(en))));
    writeMemory(ROOT, tag, memory);
    console.log(`translations/${tag}.json: ${before - Object.keys(memory.texts).length} entries pruned`);
  }
}
if (has("apply-only") || has("prune")) {
  rebuild();
  process.exit(0);
}

// --- mechanical checks -------------------------------------------------------------------------------------------
const TOKEN = /\{@link\s[^}]*\}|`[^`]*`|\{[A-Za-z_][A-Za-z0-9_.-]*\}/g;
// (white space inside a token compared as one space: the English wraps lines inside inline code, the translation joins them)
const tokenList = (text) => (text.match(TOKEN) ?? []).map((token) => token.replace(/\s+/g, " ")).sort();
/**
 * Whether the translation keeps every {@link ...} tag, inline code and placeholder of the English (as many times), and
 * adds none, except backticks around words of the English (`true` for true: the English's own words as code).
 */
function keepsTokens(english, translated) {
  const extra = tokenList(translated);
  for (const token of tokenList(english)) {
    const at = extra.indexOf(token);
    if (at < 0) return false;
    extra.splice(at, 1);
  }
  return extra.every((token) => /^`[^`]+`$/.test(token) && english.includes(token.slice(1, -1)));
}
const withoutTokens = (text) => text.replace(TOKEN, " ");
const numbers = (text) => withoutTokens(text).match(/\d+(?:\.\d+)?/g) ?? [];
const HAN = /\p{Script=Han}/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HANGUL = /\p{Script=Hangul}/u;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const LETTERS = /\p{L}{2,}/u;
// whole words only: \b of JavaScript is ASCII, so "Or" of "Orçamento" would count
const ENGLISH_WORDS = /(?<!\p{L})(?:the|of|and|is|are|with|which|when|from|for|that|this|each|by|or)(?!\p{L})/giu;
/** The words of a text that are not code: not a single letter, no digit, dot or underscore, no inner capital. */
const words = (text) => withoutTokens(text).split(/\s+/)
  .filter((word) => /\p{L}{2,}/u.test(word) && !/[0-9._]|\p{Ll}\p{Lu}/u.test(word));
const normalise = (text) => text.toLowerCase().replace(/[\s.,;:()]+/g, " ").trim();

/** The problem of a translation, or undefined when it passes. */
function problem(tag, item, translated) {
  if (typeof translated !== "string" || translated.trim() === "") return "the translation is missing or empty";
  if (!keepsTokens(item.en, translated)) {
    return "the {@link ...} tags, inline code (`...`) or {placeholders} differ from the English; keep them exactly";
  }
  const kept = withoutTokens(translated);
  const lostNumber = numbers(item.en).find((number) => !kept.includes(number));
  if (lostNumber) return `the number ${lostNumber} of the English is missing; keep numbers as written in the English`;
  const hasText = LETTERS.test(withoutTokens(item.en).replace(/\b[A-Za-z]+[A-Z0-9_.][A-Za-z0-9_.]*\b/g, " "));
  if (hasText) {
    if (tag === "ko" && !HANGUL.test(kept)) return "the translation has no Korean (Hangul) text";
    if (tag === "zh-Hans" && !HAN.test(kept)) return "the translation has no Chinese text";
    if (tag === "ja" && !HAN.test(kept) && !KANA.test(kept)) return "the translation has no Japanese text";
    if (!["ko", "zh-Hans", "ja"].includes(tag) && CJK.test(kept)) return "the translation contains Chinese, Japanese or Korean characters";
  }
  if (tag === "ja" && /[（）]/.test(translated)) return "use half-width parentheses ( ), not （）";
  // (a comma in [a, b], the notation of an array, stays half-width)
  if (tag === "zh-Hans" && /\p{Script=Han}[,;] ?|[,;] ?\p{Script=Han}/u.test(withoutTokens(translated).replace(/\[[^\]]*\]/g, ""))) {
    return "use the Chinese full-width comma ， (or 、) and semicolon ； in sentences, not , or ;";
  }
  if (/^- /.test(item.en) !== /^- /.test(translated)) return 'keep the "- " at the start exactly as in the English';
  const englishWords = words(item.en).length;
  if (normalise(translated) === normalise(item.en) && (item.kind === "label" ? englishWords >= 2 : englishWords >= 3)) {
    return "the translation is the English unchanged; translate it";
  }
  const leftover = (kept.match(ENGLISH_WORDS) ?? []).length;
  if (leftover >= (item.kind === "label" ? 1 : 2) && leftover > (withoutTokens(item.en).match(ENGLISH_WORDS) ?? []).length / 4) {
    return "English words are left in the translation; translate everything except names and code";
  }
  if (translated.length > item.en.length * 4 + 40) return "the translation is much longer than the English; do not add content";
  return undefined;
}

const todo = new Map(); // tag -> [{ en, kind }]
for (const tag of targets) {
  const memory = presentMemory(readMemory(ROOT, tag).texts);
  const wanted = tag === "ja" ? [...japaneseGaps] : [...english.keys()];
  // a text not in the memory, or whose translation there fails the current checks
  todo.set(tag, wanted.map((en) => ({ en, kind: english.get(en).has("label") ? "label" : english.get(en).has("help") ? "help" : "choice-help" }))
    .filter((item) => !memory.has(item.en) || problem(tag, item, memory.get(item.en))));
}
if (flag("limit")) for (const [tag, items] of todo) todo.set(tag, items.slice(0, Number(flag("limit"))));
for (const [tag, items] of todo) {
  console.log(`${tag}: ${items.length} texts to translate (${items.reduce((sum, item) => sum + item.en.length, 0)} characters)`);
}
if (has("dry-run")) process.exit(0);

const { chatJson, ledgerCost, MODELS } = await import("./lib/openrouter.mjs");
if (!MODELS.includes(MODEL)) throw new Error(`${MODEL} is not allowed`);

// --- the system prompt of a language ---------------------------------------------------------------------------
const NAMES = {
  ja: "Japanese", "zh-Hans": "Simplified Chinese (zh-Hans, as used in mainland China)", ko: "Korean",
  es: "Spanish", de: "German", fr: "French", "pt-BR": "Brazilian Portuguese (pt-BR)",
};
const DICTIONARY = { ja: "localeJa", "zh-Hans": "localeZh", ko: "localeKo", es: "localeEs", de: "localeDe", fr: "localeFr", "pt-BR": "localePt" };
const formatModule = await import("@numero-uno-jpn/rstats/format");
const localesModule = await import("@numero-uno-jpn/rstats/locales");
const englishWords = formatModule.localeEn();

/** English -> translation pairs of the format dictionary of rStats.js (labels, messages, method names, explanations). */
function terminology(tag) {
  const dictionary = (formatModule[DICTIONARY[tag]] ?? localesModule[DICTIONARY[tag]])();
  const pairs = new Map();
  const add = (en, translated) => {
    if (typeof en !== "string" || typeof translated !== "string" || en === translated) return;
    const key = en.trim().toLowerCase();
    if (!pairs.has(key)) pairs.set(key, [en.trim(), translated.trim()]);
  };
  for (const [key, en] of Object.entries(englishWords.labels)) add(en, dictionary.labels[key]);
  for (const [key, en] of Object.entries(englishWords.messages)) add(en, dictionary.messages[key]);
  for (const [en, translated] of Object.entries(dictionary.terms)) add(en, translated);
  for (const [group, entries] of Object.entries(englishWords.explain ?? {})) {
    for (const [key, en] of Object.entries(entries)) add(en, dictionary.explain?.[group]?.[key]);
  }
  return [...pairs.values()].map(([en, translated]) => `${en} => ${translated}`).join("\n");
}

const JAPANESE_STYLE = `Japanese style (the house style of rStats.js's Japanese API documentation, which the other Japanese
texts of these forms follow): help texts in です・ます体; labels as short noun phrases without 。; 「。」 and 「、」;
half-width parentheses ( ) with a space outside them, never （）; half-width colon; a half-width space between
Japanese and half-width letters, digits or inline code (「\`fromRows\` で」「p 値」「1 つ」); "R's \`foo\`" becomes
「R の \`foo\`」; パラメータ (not パラメーター). Follow the glossary below for terms.`;

const CHINESE_STYLE = `Chinese punctuation: in sentences use the full-width comma ，, the enumeration comma 、, the
semicolon ； and the full stop 。; parentheses ( ) and the colon : stay half-width, as in the word list. Put a
half-width space between Chinese and half-width letters, digits or inline code, as in the word list ("F 统计量").`;

function systemPrompt(tag) {
  const glossaryFile = resolve(ROOT, "../rStats.js/docs/ja/api-glossary.md");
  const glossary = tag === "ja" && existsSync(glossaryFile) ? readFileSync(glossaryFile, "utf8") : "";
  return `You translate the user-interface texts of rstats-ui, which generates settings forms for the functions of
rStats.js (an MIT-licensed TypeScript statistics library whose results match R), from English into ${NAMES[tag]}.

Each item has a kind:
- "label": the label of a form field. Translate it as a concise UI label (a short noun phrase, no final period),
  as a statistics program in ${NAMES[tag]} would label it.
- "help": the help text under a field (one or more sentences). Write natural, neutral technical ${NAMES[tag]}, as in
  the reference documentation of statistics software. Do not add or drop information; keep every condition, default
  and number.
- "choice-help": the description of one option of a select field (a phrase or a sentence).

Rules:
- Keep exactly as they are, character for character and as many times as in the English: {@link ...} tags (with their
  content and spacing), inline code in backticks, placeholders in braces such as {widget} or {name}, numbers (with the
  decimal point "." as in the English, they are values typed into the form), units, option values, quoted strings,
  function, argument, property, type and package names (glm, lmer, emmeans, \`options.method\` ...), and R names.
- Use the standard statistical terminology of ${NAMES[tag]}. The word list below (from rStats.js's ${NAMES[tag]}
  dictionary for printed results) shows the terms already used; use the same words for the same concepts.
- Proper names of methods stay recognisable (Kenward-Roger, Satterthwaite, Holm, Benjamini-Hochberg, Wald, Tukey ...),
  written as is customary in ${NAMES[tag]}.
- Line breaks inside a paragraph of the English are only the wrapping of the source: join them. Keep a blank line
  (paragraph break) and keep list items that start with "- " on their own lines.
- Translate every item; never leave English sentences or words except names and code.
- Keep a "- " at the very start of the English (it starts a list item) at the start of the translation.
- Clean room: use only the English text given; do not use or recall the source code of R or of any R package.
${tag === "ja" ? "\n" + JAPANESE_STYLE + "\n" : ""}${tag === "zh-Hans" ? "\n" + CHINESE_STYLE + "\n" : ""}
${maskCode ? "- Markers such as ⟦1⟧ stand for code; keep every marker exactly once, unchanged, where the code belongs in your sentence.\n" : ""}Input: {"items": {"<key>": {"kind": "...", "en": "..."}, ...}} (a retried item also has "previous" and "problem": fix
that problem). Answer with strict JSON only: {"t": {"<key>": "<translation>", ...}} with exactly the same keys.

=== Terminology examples (English => ${NAMES[tag]}) ===
${terminology(tag)}
${glossary ? "\n=== Glossary of rStats.js's Japanese API documentation (docs/ja/api-glossary.md) ===\n" + glossary : ""}`;
}

// --- the calls ---------------------------------------------------------------------------------------------------
const results = new Map(targets.map((tag) => [tag, new Map()]));
const rejected = new Map(targets.map((tag) => [tag, []]));
const systems = new Map(targets.map((tag) => [tag, systemPrompt(tag)]));
for (const [tag, system] of systems) writeFileSync(join(WORK, `system-${tag}.txt`), system);
let spent = 0;
let calls = 0;

function batchesOf(items) {
  const batches = [];
  let current = [];
  let characters = 0;
  for (const item of items) {
    if (current.length >= batchSize || (current.length > 0 && characters + item.en.length > 9000)) {
      batches.push(current);
      current = [];
      characters = 0;
    }
    current.push(item);
    characters += item.en.length;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

async function runQueue(queue) {
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const { tag, batch, retry } = job;
      if (ledgerCost(ledger) >= budget - 0.05) {
        for (const item of batch) rejected.get(tag).push({ ...item, why: "not sent: the budget is reached" });
        continue;
      }
      const masks = batch.map((item) => (maskCode ? masked(item.en) : { text: item.en, tokens: [] }));
      const items = Object.fromEntries(batch.map((item, i) => [String(i + 1), {
        kind: item.kind, en: masks[i].text, ...(retry ? { previous: item.previous ?? "", problem: item.why } : {}),
      }]));
      try {
        const answer = await chatJson({
          model: MODEL, system: systems.get(tag), user: JSON.stringify({ items }), ledger, budget,
          tag: `${tag}${retry ? " retry" : ""} ${batch.length}`, log,
        });
        spent += answer.cost ?? 0;
        calls++;
        batch.forEach((item, i) => {
          const translated = unmasked(answer.json?.t?.[String(i + 1)], masks[i].tokens);
          const why = problem(tag, item, translated);
          if (why) rejected.get(tag).push({ ...item, previous: typeof translated === "string" ? translated : "", why });
          else results.get(tag).set(item.en, translated.trim());
        });
        process.stdout.write(`${tag}${retry ? " retry" : ""}: ${batch.length} texts, $${(answer.cost ?? 0).toFixed(4)} (total $${spent.toFixed(4)})\n`);
      } catch (error) {
        for (const item of batch) rejected.get(tag).push({ ...item, why: `the call failed: ${error.message}` });
        process.stdout.write(`${tag}: a batch of ${batch.length} FAILED: ${error.message}\n`);
      }
    }
  };
  await Promise.all(Array.from({ length: workers }, worker));
}

const save = () => {
  for (const tag of targets) {
    const memory = readMemory(ROOT, tag);
    memory.model = MODEL;
    memory.texts = { ...memory.texts, ...Object.fromEntries(results.get(tag)) };
    writeMemory(ROOT, tag, memory);
  }
};

// the first pass, the languages interleaved
const firstPass = [];
const perLanguage = targets.map((tag) => batchesOf(todo.get(tag)).map((batch) => ({ tag, batch })));
for (let i = 0; perLanguage.some((jobs) => i < jobs.length); i++) for (const jobs of perLanguage) if (jobs[i]) firstPass.push(jobs[i]);
await runQueue(firstPass);
save();
// one retry of the rejected texts, with the problem
const retryPass = [];
const firstRejected = new Map();
for (const tag of targets) {
  firstRejected.set(tag, rejected.get(tag).length);
  const again = rejected.get(tag).filter((item) => !item.why.startsWith("not sent"));
  rejected.set(tag, rejected.get(tag).filter((item) => item.why.startsWith("not sent")));
  for (const batch of batchesOf(again)) retryPass.push({ tag, batch, retry: true });
}
await runQueue(retryPass);
save();
rebuild();

const report = {
  model: MODEL, calls, cost: spent, ledgerTotal: ledgerCost(ledger),
  languages: Object.fromEntries(targets.map((tag) => [tag, {
    asked: todo.get(tag).length, translated: results.get(tag).size,
    rejectedFirst: firstRejected.get(tag), missing: rejected.get(tag).length,
  }])),
  missing: Object.fromEntries(targets.map((tag) => [tag, rejected.get(tag)])),
};
writeFileSync(join(WORK, "report.json"), JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify({ ...report, missing: undefined }, null, 1));
console.log(`report: ${join(WORK, "report.json")}`);
