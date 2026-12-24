#!/usr/bin/env node
/**
 * Build the UI metadata (metadata/index.json, metadata/<area>.json) and the locale resources (locales/index.json,
 * locales/<locale>/<area>.json, see scripts/lib/locales.mjs) of rstats-ui from one commit of rStats.js.
 *
 *   node scripts/build-metadata.mjs --rstats <rStats.js repository> --ref <ref> [--tag v1.45.0] [--calls] [--calls-fuzz]
 *
 * 1. The ref is checked out into a temporary worktree outside both repositories (removed at the end).
 * 2. There: npm ci, npm run spec:ui-metadata (spec/rstats-cs/generated/ui-api-metadata.json).
 * 3. The manifest is slimmed (no documentation copies, no declaration positions, type shapes cut to what argument
 *    checking needs) and split by area. The texts of labels, help and choices in the eight languages are those of
 *    spec/rstats-cs/locales/ at the commit, keyed by the stable message IDs of src/i18n.ts (function name, overload,
 *    path, field): rStats.js holds one ID without the overload for a text that is the same in every overload, and an
 *    ID with the overload (looked up first) where the English differs. A translation whose English has changed is left
 *    out (the form shows the English) and counted as missing. In the metadata's texts {@link X} becomes `X` and
 *    {@link X | text} becomes text (scripts/lib/locales.mjs presentMarkup); the locale texts are in that form already.
 *    The renderer's own texts, in all eight languages, are scripts/renderer-messages.json.
 * The library code must be the released one: `git diff <tag> <commit> -- src` must be empty (the tag defaults to
 * v<version of package.json at the ref>); the header of every file records the version, the ref, the commit and the tag.
 * With --calls, scripts/rstats-cs/export-base-calls.mjs of that commit writes test/fixtures/calls.json (--calls-fuzz:
 * with the fuzz1351 recordings, slow).
 * --save-manifest <file> keeps the manifest of step 2; --manifest <file> uses such a file instead of steps 1's worktree
 * and 2 (the ref is still resolved and checked; the file must come from that ref).
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createUiChoiceMessageId, createUiControlMessageId } from "../src/i18n.ts";
import { LANGUAGES, RENDERER_AREA, localeSizes, presentMarkup, writeLocaleFiles } from "./lib/locales.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const argv = process.argv.slice(2);
const flag = (name, dflt) => { const i = argv.indexOf(`--${name}`); return i < 0 ? dflt : argv[i + 1]; };
const has = (name) => argv.includes(`--${name}`);
const repo = flag("rstats") && resolve(flag("rstats"));
const ref = flag("ref");
if (!repo || !ref) {
  console.error("usage: build-metadata.mjs --rstats <rStats.js repository> --ref <ref> [--tag <tag>] [--calls] [--calls-fuzz]");
  process.exit(2);
}
const run = (cmd, args, opts = {}) =>
  String(execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], ...opts }) ?? "").trim();
const git = (...args) => run("git", ["-C", repo, ...args]);

// --- 1. the commit, its version, and the check that its library code is the released one -----------------------------
const commit = git("rev-parse", "--verify", ref + "^{commit}");
const version = JSON.parse(git("show", commit + ":package.json")).version;
const tag = flag("tag", "v" + version);
const tagCommit = git("rev-parse", "--verify", tag + "^{commit}");
try {
  execFileSync("git", ["-C", repo, "diff", "--quiet", tag, commit, "--", "src"]);
} catch {
  console.error(`refused: git diff ${tag} ${commit} -- src is not empty (the metadata must describe the released library)`);
  process.exit(1);
}
console.log(`rStats.js ${version}: ref ${ref} = ${commit}; src equals ${tag} (${tagCommit})`);

// --- 2. a temporary worktree, npm ci, spec:ui-metadata -------------------------------------------------------------
const work = mkdtempSync(join(tmpdir(), "rstats-ui-metadata-"));
const tree = join(work, "rStats.js");
let manifest = flag("manifest") ? JSON.parse(readFileSync(resolve(flag("manifest")), "utf8")) : undefined;
let callsFile = null;
if (!manifest) try {
  git("worktree", "add", "--detach", tree, commit);
  const npm = (args) => run("npm", args, { cwd: tree, stdio: ["ignore", "ignore", "inherit"] });
  console.log("npm ci in " + tree);
  npm(["ci", "--no-audit", "--no-fund"]);
  console.log("npm run spec:ui-metadata");
  npm(["run", "spec:ui-metadata"]);
  manifest = JSON.parse(readFileSync(join(tree, "spec/rstats-cs/generated/ui-api-metadata.json"), "utf8"));
  if (flag("save-manifest")) writeFileSync(resolve(flag("save-manifest")), JSON.stringify(manifest));
  if (has("calls") || has("calls-fuzz")) {
    const script = join(tree, "scripts/rstats-cs/export-base-calls.mjs");
    if (!existsSync(script)) throw new Error("this commit has no scripts/rstats-cs/export-base-calls.mjs");
    callsFile = join(work, "calls.json");
    console.log("export-base-calls" + (has("calls-fuzz") ? " --fuzz" : ""));
    run("node", [script, "--out", callsFile, "--tmp", join(work, "calls-tmp"), ...(has("calls-fuzz") ? ["--fuzz"] : [])],
      { cwd: tree, stdio: ["ignore", "inherit", "inherit"] });
  }
  if (callsFile) {
    const calls = JSON.parse(readFileSync(callsFile, "utf8"));
    calls.rstats = { ...calls.rstats, ref, commit, tag, srcEqualsTag: true };
    mkdirSync(join(ROOT, "test/fixtures"), { recursive: true });
    writeFileSync(join(ROOT, "test/fixtures/calls.json"), JSON.stringify(calls) + "\n");
    console.log("wrote test/fixtures/calls.json: " + JSON.stringify(calls.summary));
  }
} finally {
  try { git("worktree", "remove", "--force", tree); } catch (error) { console.error("could not remove the worktree: " + error.message); }
  rmSync(work, { recursive: true, force: true });
  try { git("worktree", "prune"); } catch {}
}

// --- 3. slim, split, locales --------------------------------------------------------------------------------------
const header = {
  formatVersion: "1.0.0",
  generatedBy: "rstats-ui scripts/build-metadata.mjs",
  rstats: { name: manifest.package?.name ?? "@numero-uno-jpn/rstats", version, ref, commit, tag, srcEqualsTag: true },
  manifestFormatVersion: manifest.formatVersion,
};

/** The first paragraph of a description, at most 300 characters (the full text is in the rStats.js API reference). */
function shortDescription(text) {
  const paragraph = String(text ?? "").split(/\n\s*\n/)[0].replace(/\s+/g, " ").trim();
  return paragraph.length <= 300 ? paragraph : paragraph.slice(0, 297).replace(/\s+\S*$/, "") + "...";
}

const MAX_SHAPE_DEPTH = 6;
const isResultText = (text) => /(?:Result|Fit|Grid)$/.test(String(text ?? "").trim());
/** A type shape with what argument checking (src/arguments.ts) reads: kind, accepted values, structure to a depth. */
function slimShape(shape, depth = 0) {
  if (!shape || typeof shape !== "object") return { kind: "unknown" };
  if (depth >= MAX_SHAPE_DEPTH) return { kind: "opaque" };
  // a type the inventory cut (deep or recursive) has no members to check against: any value of it is accepted
  if (shape.truncated) return { kind: "opaque", ...(depth === 0 ? { text: shape.text } : {}) };
  const out = { kind: shape.kind };
  if (depth === 0 || shape.kind === "object") out.text = shape.text;
  for (const key of ["allowsUndefined", "typedArray", "arrayLike", "typeParameter", "keyType"]) {
    if (shape[key] !== undefined) out[key] = shape[key];
  }
  if (Array.isArray(shape.acceptedValues)) out.acceptedValues = shape.acceptedValues;
  // a library result is checked as an object only (src/arguments.ts isModelResultShape): its fields are not needed
  if (shape.kind === "object" && isResultText(shape.text)) return out;
  if (Array.isArray(shape.variants)) out.variants = shape.variants.map((item) => slimShape(item, depth + 1));
  if (Array.isArray(shape.members)) out.members = shape.members.map((item) => slimShape(item, depth + 1));
  if (Array.isArray(shape.elements)) out.elements = shape.elements.map((item) => slimShape(item, depth + 1));
  if (shape.element) out.element = slimShape(shape.element, depth + 1);
  if (shape.value) out.value = slimShape(shape.value, depth + 1);
  if (Array.isArray(shape.properties)) {
    out.properties = shape.properties.map((property) => ({
      name: property.name,
      optional: property.optional,
      type: slimShape(property.type, depth + 1),
      ...(Object.hasOwn(property, "defaultValue") ? { defaultValue: property.defaultValue } : {}),
      ...(Object.hasOwn(property, "documentedDefaultValue") ? { documentedDefaultValue: property.documentedDefaultValue } : {}),
    }));
  }
  return out;
}

const CONTROL_KEYS = ["path", "widget", "requiresAdapter", "label", "help", "labelMessageId", "helpMessageId", "required",
  "defaultValue", "defaultExpression", "semanticType", "acceptedValues", "choicesOpen", "valueKind", "indexOf", "shorthand", "group", "order", "visibleWhen",
  "visibleWhenSource", "enabledWhen", "advanced", "options", "min", "max", "exclusiveMin", "exclusiveMax", "integer",
  "constraintSource", "semanticRole", "acceptedScales"];
/**
 * The parts of an overload's contract arguments that the forms read (rStats.js 1.46.0): the level lists and the maps
 * of level lists (type, typeParameters and the keys with key or keysFrom and role) of the arguments and their options.
 * Undefined when the overload has none.
 */
function slimContractArguments(contractArguments) {
  const LEVEL_TYPES = new Set(["level-list", "level-list-map", "level-list-or-map"]);
  const slimKey = (key) => {
    const out = {};
    for (const k of ["key", "keysFrom", "role", "type", "typeParameters"]) if (key[k] !== undefined) out[k] = key[k];
    return out;
  };
  const slimNode = (node) => {
    if (!LEVEL_TYPES.has(node.type)) return undefined;
    const out = { id: node.id, type: node.type };
    if (node.typeParameters !== undefined) out.typeParameters = node.typeParameters;
    if (Array.isArray(node.keys)) out.keys = node.keys.map(slimKey);
    return out;
  };
  const result = [];
  for (const argument of contractArguments ?? []) {
    const own = slimNode(argument);
    const options = (argument.options ?? []).map(slimNode).filter(Boolean);
    if (own === undefined && options.length === 0) continue;
    result.push({ ...(own ?? { id: argument.id, type: argument.type }), ...(options.length ? { options } : {}) });
  }
  return result.length ? result : undefined;
}
function slimControl(control) {
  const out = {};
  for (const key of CONTROL_KEYS) if (Object.hasOwn(control, key)) out[key] = control[key];
  for (const key of ["label", "help"]) if (typeof out[key] === "string") out[key] = presentMarkup(out[key]);
  // a group takes the defaults of its fields; a default parsed from the group's own TSDoc is not one of its values
  if (control.widget === "group") delete out.defaultValue;
  if (control.choices) {
    out.choices = control.choices.map((choice) => {
      const item = { value: choice.value };
      for (const key of ["label", "help", "labelMessageId", "helpMessageId"]) if (choice[key] !== undefined) item[key] = choice[key];
      for (const key of ["label", "help"]) if (typeof item[key] === "string") item[key] = presentMarkup(item[key]);
      return item;
    });
  }
  return out;
}

const fileAreaOf = (fn) => fn.areas.find((area) => area !== "root") ?? "root";
// the messages of the eight languages by area (the area file of the function, as the metadata)
const specFile = (tag, area) => {
  try {
    return JSON.parse(run("git", ["-C", repo, "show", `${commit}:spec/rstats-cs/locales/${tag}/${area}.json`],
      { maxBuffer: 1 << 28 })).messages;
  } catch {
    throw new Error(`the commit has no spec/rstats-cs/locales/${tag}/${area}.json`);
  }
};
const hashOf = (english) => createHash("sha256").update(english).digest("hex").slice(0, 12);
/** The message ID without its overload (the second part; a ":" of a name or a value is escaped). */
const withoutOverload = (id) => id.split(":").toSpliced(1, 1).join(":");
const messages = new Map(LANGUAGES.map(({ tag }) => [tag, new Map()]));
const machine = new Map();
const spec = new Map(); // tag -> area -> messages of rStats.js
const specOf = (tag, area) => {
  if (!spec.has(tag + "/" + area)) spec.set(tag + "/" + area, specFile(tag, area));
  return spec.get(tag + "/" + area);
};
let area;
const areaMessages = (tag) => {
  if (!messages.get(tag).has(area)) messages.get(tag).set(area, {});
  return messages.get(tag).get(area);
};
const count = (tag) => machine.set(tag, (machine.get(tag) ?? 0) + 1);
/** Puts the texts of one label or help (`text`: the manifest's English) in every language. */
const put = (id, text) => {
  if (typeof text !== "string" || !text.trim()) return;
  const english = specOf("en", area);
  const key = Object.hasOwn(english, id) ? id : withoutOverload(id);
  if (english[key] !== presentMarkup(text)) {
    throw new Error(`spec/rstats-cs/locales/en is not up to date (node scripts/rstats-cs/locales.mjs --sync): ${id}`);
  }
  areaMessages("en")[id] = english[key];
  for (const { tag } of LANGUAGES) {
    if (tag === "en") continue;
    const entry = specOf(tag, area)[key];
    if (entry === undefined || entry.en !== hashOf(english[key])) continue;
    areaMessages(tag)[id] = entry.text;
    if (entry.source === "machine") count(tag);
  }
};
const byArea = new Map();
const index = [];
for (const fn of manifest.functions) {
  area = fileAreaOf(fn);
  // every area has a locale file, also one whose functions have no texts (locales: functions without arguments)
  for (const { tag } of LANGUAGES) areaMessages(tag);
  const overloads = fn.overloads.map((overload) => {
    for (const control of overload.controls) {
      const id = (field) => createUiControlMessageId(fn.name, overload.id, control.path, field);
      put(id("label"), control.label);
      put(id("help"), control.help);
      for (const choice of control.choices ?? []) {
        if (typeof choice.value === "number" && !Number.isFinite(choice.value)) continue;
        const cid = (field) => createUiChoiceMessageId(fn.name, overload.id, control.path, choice.value, field);
        put(cid("label"), choice.label);
        put(cid("help"), choice.help);
      }
    }
    return {
      id: overload.id,
      signature: overload.signature,
      returnType: overload.returnType,
      parameters: overload.parameters.map((parameter) => ({
        name: parameter.name,
        position: parameter.position,
        required: parameter.required,
        rest: parameter.rest,
        typeText: parameter.typeText,
        shape: slimShape(parameter.shape),
        ...(Object.hasOwn(parameter, "defaultValue") ? { defaultValue: parameter.defaultValue } : {}),
      })),
      controls: overload.controls.map(slimControl),
      // rStats.js 1.46.0: the roles of the formula's columns, the preflight rules and the level lists of the contract
      ...(overload.columnRoles?.length ? { columnRoles: overload.columnRoles } : {}),
      ...(overload.preflightConditions?.length ? { preflightConditions: overload.preflightConditions } : {}),
      ...(overload.solvedFor?.length ? { solvedFor: overload.solvedFor } : {}),
      ...((contract) => contract ? { contractArguments: contract } : {})(slimContractArguments(overload.contractArguments)),
    };
  });
  const slim = {
    id: fn.id,
    name: fn.name,
    description: shortDescription(presentMarkup(String(fn.description ?? ""))),
    areas: fn.areas,
    subpaths: fn.subpaths,
    uiRole: fn.uiRole,
    ...(fn.contract ? { contractId: fn.contract.id } : {}),
    overloads,
  };
  if (!byArea.has(area)) byArea.set(area, []);
  byArea.get(area).push(slim);
  index.push({ id: fn.id, name: fn.name, file: area + ".json", areas: fn.areas, uiRole: fn.uiRole,
    overloads: overloads.map((overload) => overload.id) });
}

const metadataDir = join(ROOT, "metadata");
rmSync(metadataDir, { recursive: true, force: true });
mkdirSync(metadataDir, { recursive: true });
const sizes = {};
for (const [area, functions] of [...byArea].sort(([a], [b]) => a.localeCompare(b))) {
  const text = JSON.stringify({ ...header, package: manifest.package, area, functions }) + "\n";
  writeFileSync(join(metadataDir, area + ".json"), text);
  sizes[area] = text.length;
}
const indexText = JSON.stringify({
  ...header,
  package: manifest.package,
  areas: Object.fromEntries(Object.entries(sizes).map(([area, bytes]) => [area, {
    file: area + ".json", functions: byArea.get(area).length, bytes }])),
  functions: index,
}) + "\n";
writeFileSync(join(metadataDir, "index.json"), indexText);

// the renderer's own texts (src/domRenderer.ts UI_RENDERER_MESSAGES) and the input errors' (src/errors.ts)
const rendererMessages = JSON.parse(readFileSync(join(ROOT, "scripts/renderer-messages.json"), "utf8"));
area = RENDERER_AREA;
for (const [id, texts] of Object.entries(rendererMessages)) {
  for (const { tag } of LANGUAGES) {
    if (typeof texts[tag] !== "string") throw new Error(`scripts/renderer-messages.json: ${id} has no ${tag}`);
    areaMessages(tag)[id] = texts[tag];
    if (tag !== "en") count(tag);
  }
}
const locales = writeLocaleFiles(ROOT, { header, messages, machine });

const kb = (bytes) => (bytes / 1024).toFixed(0) + " kB";
const fileSize = (path) => statSync(path).size;
const total = readdirSync(metadataDir).reduce((sum, file) => sum + fileSize(join(metadataDir, file)), 0);
console.log(`metadata: ${manifest.functions.length} functions in ${byArea.size} areas, ${kb(total)} (index ${kb(indexText.length)})`);
console.log(Object.entries(sizes).map(([area, bytes]) => `  ${area}: ${byArea.get(area).length} functions, ${kb(bytes)}`).join("\n"));
const localeBytes = localeSizes(ROOT);
for (const [locale, count] of Object.entries(locales)) {
  console.log(`locales/${locale}/: ${count.messages} messages (${count.machineTranslated} machine-translated, ${count.missing} missing), ${kb(localeBytes[locale])}`);
}
