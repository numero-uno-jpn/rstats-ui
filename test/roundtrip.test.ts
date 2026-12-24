// The round trip over the recorded base calls (test/fixtures/calls.json) and the manual calls for functions the
// exporter skipped (test/fixtures/calls-extra.json): the call's arguments become form values
// (argumentsToFormValues), the form values become arguments again (buildFunctionArguments), and
// - the rebuilt arguments equal the original ones without the values equal to a documented default;
// - calling the function with them gives the same result as the direct call (for a random function: both succeed).
// Calls that do not make the round trip are sorted by reason; a reason outside KNOWN_REASONS fails the test.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { describe, expect, it } from "vitest";
import {
  argumentsToFormValues,
  buildFunctionArguments,
  getVisibleUiControls,
  resolveUiDefinition,
} from "../src/index.js";
import type { ResolvedUiDefinition, UiFunctionMetadata } from "../src/index.js";
import { allMetadata, metadataIndex } from "./helpers/metadata.js";
import { rstatsFunction } from "./helpers/rstats.js";

interface RecordedCall {
  readonly args: unknown[];
  readonly source: string;
  readonly deterministic: boolean;
  readonly fitClass?: string;
}
interface CallsFixture {
  readonly formatVersion: string;
  readonly generatedBy: string;
  readonly rstats: { readonly version: string; readonly commit?: string };
  readonly encoding: string;
  readonly summary: Record<string, number>;
  readonly functions: readonly { readonly name: string; readonly subpaths: readonly string[]; readonly calls: readonly RecordedCall[] }[];
  readonly skipped: readonly { readonly name: string; readonly reasons: readonly string[] }[];
}

const fixture = JSON.parse(readFileSync(new URL("./fixtures/calls.json", import.meta.url), "utf8")) as CallsFixture;
const extraFixture = JSON.parse(readFileSync(new URL("./fixtures/calls-extra.json", import.meta.url), "utf8")) as CallsFixture;
const allCalls = [...fixture.functions, ...extraFixture.functions];
const extraNames = new Set(extraFixture.functions.map((item) => item.name));
const remainingSkipped = fixture.skipped.filter((item) => !extraNames.has(item.name));
const manifest = allMetadata();

function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (value !== null && typeof value === "object") {
    const tagged = value as Record<string, unknown>;
    if ("$num" in tagged) return tagged.$num === "-0" ? -0 : Number(tagged.$num);
    if ("$undefined" in tagged) return undefined;
    if ("$typed" in tagged) {
      const Typed = (globalThis as unknown as Record<string, new (values: number[]) => unknown>)[tagged.$typed as string]!;
      return new Typed(decode(tagged.values) as number[]);
    }
    if ("$call" in tagged) {
      const producer = rstatsFunction(tagged.$call as string);
      if (!producer) throw new Error("no function " + String(tagged.$call));
      return producer(...(decode(tagged.args) as unknown[]));
    }
    return Object.fromEntries(Object.entries(tagged).map(([key, item]) => [key, decode(item)]));
  }
  return value;
}

function stable(value: unknown): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(value, (key, item: unknown) => {
    if (key === "call" || key === "warnings") return undefined;
    if (typeof item === "number" && !Number.isFinite(item)) return "#" + String(item);
    if (typeof item === "function") return "#fn";
    if (typeof item === "bigint") return "#" + String(item);
    if (ArrayBuffer.isView(item)) return Array.from(item as unknown as ArrayLike<unknown>);
    if (item instanceof Map) return [...item.entries()];
    if (item !== null && typeof item === "object") {
      if (seen.has(item)) return "#cycle";
      seen.add(item);
    }
    return item;
  }) ?? "undefined";
}

/** The numbers of a value in a fixed order (the fields named in `skip` left out): equal results up to echoed options. */
function numbersOf(value: unknown, skip: ReadonlySet<string>): string {
  const numbers: string[] = [];
  const seen = new WeakSet<object>();
  const walk = (item: unknown, key?: string): void => {
    if (key !== undefined && (skip.has(key) || key === "call" || key === "warnings")) return;
    if (typeof item === "number") { numbers.push(Number.isFinite(item) ? item.toPrecision(15) : String(item)); return; }
    if (ArrayBuffer.isView(item)) { for (const x of Array.from(item as unknown as ArrayLike<number>)) walk(Number(x)); return; }
    if (item === null || typeof item !== "object") return;
    if (seen.has(item)) return;
    seen.add(item);
    if (Array.isArray(item)) item.forEach((x) => walk(x));
    else if (item instanceof Map) for (const [k, x] of item) walk(x, String(k));
    else for (const k of Object.keys(item).sort()) walk((item as Record<string, unknown>)[k], k);
  };
  walk(value);
  return numbers.join(",");
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) && !ArrayBuffer.isView(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value) as object | null);

/** The original arguments without the values equal to an optional control's documented default (written independently of src). */
function withoutDefaults(definition: ResolvedUiDefinition, args: readonly unknown[]): unknown[] {
  const out = [...args];
  const isDefault = (path: string, value: unknown): boolean => {
    const control = definition.controls.find((item) => item.path === path);
    return Boolean(control && !control.required && control.widget !== "group" &&
      Object.hasOwn(control, "defaultValue") && Object.is(control.defaultValue, value));
  };
  for (const parameter of definition.parameters) {
    const index = parameter.position - 1;
    if (parameter.rest || index >= out.length) continue;
    let value = out[index];
    // a string in place of the options object is the control it stands for (pAdjust(p, "BH"): { method: "BH" })
    const shorthand = definition.controls.find((control) => control.path === parameter.name)?.shorthand;
    if (shorthand && typeof value === "string") out[index] = value = { [shorthand.split(".")[1]!]: value };
    if (isDefault(parameter.name, value)) { out[index] = undefined; continue; }
    if (!isPlainObject(value)) continue;
    const copy: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) if (!isDefault(parameter.name + "." + key, item)) copy[key] = item;
    out[index] = Object.keys(copy).length === 0 && !parameter.required ? undefined : copy;
  }
  while (out.length > 0 && out.at(-1) === undefined) out.pop();
  return out;
}

/** Whether every optional control default is explicitly present in the recorded call. */
function hasExplicitDefaults(definition: ResolvedUiDefinition, args: readonly unknown[]): boolean {
  return definition.controls.filter((control) => !control.required && control.widget !== "group" &&
    Object.hasOwn(control, "defaultValue")).every((control) => {
    const [parameterName, ...keys] = control.path.split(".");
    const parameter = definition.parameters.find((item) => item.name === parameterName);
    if (!parameter) return false;
    let value = args[parameter.position - 1];
    for (const key of keys) {
      if (!isPlainObject(value) || !Object.hasOwn(value, key)) return false;
      value = value[key];
    }
    return isDeepStrictEqual(value, control.defaultValue);
  });
}

/** The arguments without the values at these control paths (copies along the paths). */
function withoutPaths(definition: ResolvedUiDefinition, args: readonly unknown[], paths: readonly string[]): unknown[] {
  const out = [...args];
  for (const path of paths) {
    const [name, ...rest] = path.split(".");
    const parameter = definition.parameters.find((item) => item.name === name);
    if (!parameter || rest.length === 0) {
      if (parameter) out[parameter.position - 1] = undefined;
      continue;
    }
    const index = parameter.position - 1;
    const copy = (node: unknown, keys: readonly string[]): unknown => {
      if (!isPlainObject(node)) return node;
      const [key, ...tail] = keys;
      const next = { ...node };
      if (tail.length === 0) delete next[key!];
      else next[key!] = copy(node[key!], tail);
      return next;
    };
    out[index] = copy(out[index], rest);
  }
  return out;
}

type Outcome =
  | { readonly kind: "covered"; readonly overloadId: string; readonly resultCompared: boolean; readonly echo?: boolean; readonly hidden?: string }
  | { readonly kind: "failed"; readonly reason: string; readonly detail: string };

function roundTrip(
  fn: UiFunctionMetadata,
  implementation: (...args: unknown[]) => unknown,
  call: RecordedCall,
  requireExplicitDefaults = false,
  onlyOverloadId?: string,
): Outcome {
  let args: unknown[];
  try {
    args = decode(call.args) as unknown[];
  } catch (error) {
    return { kind: "failed", reason: "decode", detail: String(error) };
  }
  const context = call.fitClass ? { fitClass: call.fitClass } : {};
  const attempts: string[] = [];
  for (const overload of fn.overloads.filter((item) => !onlyOverloadId || item.id === onlyOverloadId)) {
    const definition = resolveUiDefinition(manifest, fn.id, overload.id);
    if (requireExplicitDefaults && !hasExplicitDefaults(definition, args)) {
      attempts.push(overload.id + ": documented default value is not explicit");
      continue;
    }
    let values: Record<string, unknown>;
    try {
      values = argumentsToFormValues(definition, args);
    } catch (error) {
      attempts.push(overload.id + ": " + (error as Error).message);
      continue;
    }
    const built = buildFunctionArguments(definition, values, context);
    if (!built.ok) {
      attempts.push(overload.id + ": " + built.errors.map((error) => error.code + " " + error.path).join(", "));
      continue;
    }
    let hidden: string | undefined;
    if (!isDeepStrictEqual(built.args, withoutDefaults(definition, args))) {
      // options the call gives where the metadata's condition says they do not apply are left out by the form: the
      // arguments must then equal the call without them, and the result must not change (else the condition is wrong)
      const visible = new Set(getVisibleUiControls(definition, values, context).map((control) => control.path));
      const named = Object.fromEntries(definition.parameters.map((parameter) => [parameter.name, args[parameter.position - 1]]));
      const hiddenGiven = definition.controls.filter((control) => !visible.has(control.path) &&
        control.path.split(".").reduce<unknown>((node, part) => (isPlainObject(node) ? node[part] : undefined), named) !== undefined);
      if (hiddenGiven.length === 0 || !isDeepStrictEqual(built.args, withoutDefaults(definition, withoutPaths(definition, args, hiddenGiven.map((control) => control.path))))) {
        attempts.push(overload.id + ": arguments differ");
        continue;
      }
      hidden = hiddenGiven.map((control) => control.path + " (" + control.visibleWhen + ")").join(", ");
    }
    let directValue: unknown;
    try {
      directValue = Reflect.apply(implementation, undefined, args);
    } catch (error) {
      return { kind: "failed", reason: "the recorded call throws here", detail: String((error as Error).message).slice(0, 160) };
    }
    let viaUiValue: unknown;
    try {
      viaUiValue = Reflect.apply(implementation, undefined, built.args);
    } catch (error) {
      return { kind: "failed", reason: "the rebuilt call throws", detail: overload.id + ": " + String((error as Error).message).slice(0, 160) };
    }
    if (!call.deterministic) return { kind: "covered", overloadId: overload.id, resultCompared: false, ...(hidden ? { hidden } : {}) };
    if (stable(directValue) !== stable(viaUiValue)) {
      // a result that keeps its options (rmaMh's mhTables.options) differs in the echo of a default left out: compare
      // the numbers without the fields named like the left-out options
      const leftOut = new Set(definition.controls.map((control) => control.path.split(".").at(-1)!));
      if (numbersOf(directValue, leftOut) === numbersOf(viaUiValue, leftOut) && numbersOf(directValue, new Set()) !== "") {
        return { kind: "covered", overloadId: overload.id, resultCompared: true, echo: true, ...(hidden ? { hidden } : {}) };
      }
      return hidden
        ? { kind: "failed", reason: "a condition hides an option that changes the result", detail: overload.id + ": " + hidden }
        : { kind: "failed", reason: "result differs", detail: overload.id };
    }
    return { kind: "covered", overloadId: overload.id, resultCompared: true, ...(hidden ? { hidden } : {}) };
  }
  return { kind: "failed", reason: "no overload rebuilds the call", detail: attempts.join(" | ") };
}

// These five cases reflect conditional TSDoc defaults misread by the 1.46.0 metadata.
// Extraction was fixed in rStats.js 1.47.0; remove these entries when regenerating metadata for 0.3.0.
// tamhaneT2Test remains known: fuzz1351 supplies an undefined group label outside GroupLabel[].
// (The library tolerates it.)
// (the 9 failures of 1.46.0's metadata, its conditional and expression defaults read as values: metabin, metacont,
// metainc, metagen and stl's, rmaMh and rmaPeto's add, coxph and survfitCoxph's tolerChol, are gone with the
// metadata of rStats.js 1.47.0)
const KNOWN_FAILURES = new Map([
  ["tamhaneT2Test", "no overload rebuilds the call"],
]);

describe("manual round-trip fixture integrity", () => {
  it("matches the base fixture version, skipped functions, and declared counts", () => {
    const baseNames = new Set(fixture.functions.map((item) => item.name));
    const skippedNames = new Set(fixture.skipped.map((item) => item.name));
    const extraNamesList = extraFixture.functions.map((item) => item.name);
    const callCount = extraFixture.functions.reduce((total, item) => total + item.calls.length, 0);

    expect(extraFixture.rstats.version).toBe(fixture.rstats.version);
    expect(extraFixture.formatVersion).toBe(fixture.formatVersion);
    // This fixture is hand-authored, not emitted by the base-call exporter.
    expect(extraFixture.generatedBy).toBe("manual T3 calls for rStats.js 1.46.0");
    expect(extraFixture.encoding).toEqual(fixture.encoding);
    expect(extraFixture.skipped).toEqual([]);
    expect(extraFixture.summary).toEqual({ functions: extraFixture.functions.length, calls: callCount });
    expect(new Set(extraNamesList).size).toBe(extraNamesList.length);
    expect(extraNamesList.filter((name) => baseNames.has(name))).toEqual([]);
    expect(extraNamesList.filter((name) => !skippedNames.has(name))).toEqual([]);
    const metadataByName = new Map(manifest.functions.map((item) => [item.name, item]));
    expect(extraFixture.functions.every((item) =>
      JSON.stringify(item.subpaths) === JSON.stringify(metadataByName.get(item.name)?.subpaths))).toBe(true);
    expect(extraFixture.functions.every((item) => item.calls.length > 0 &&
      item.calls.every((call) => Array.isArray(call.args) && call.source === "manual" &&
        typeof call.deterministic === "boolean"))).toBe(true);
    const areaByName = new Map(metadataIndex.functions.map((item) => [item.name, item.file.replace(/\.json$/, "")]));
    const areaOrder = Object.entries(metadataIndex.areas)
      .sort(([, a], [, b]) => (b?.functions ?? 0) - (a?.functions ?? 0))
      .map(([area]) => area);
    const areaRank = new Map(areaOrder.map((area, index) => [area, index]));
    const ranks = extraFixture.functions.map((item) => areaRank.get(areaByName.get(item.name) ?? ""));
    expect(ranks).toEqual([...ranks].sort((a, b) => (a ?? Number.POSITIVE_INFINITY) - (b ?? Number.POSITIVE_INFINITY)));
  });
});

describe("round trip of the recorded and manual calls", () => {
  const outcomes: { name: string; outcome: Outcome }[] = [];
  for (const entry of allCalls) {
    const fn = manifest.functions.find((item) => item.name === entry.name &&
      (item.subpaths ?? []).some((subpath) => entry.subpaths.includes(subpath)))
      ?? manifest.functions.find((item) => item.name === entry.name);
    const implementation = rstatsFunction(entry.name, entry.subpaths);
    for (const call of entry.calls) {
      if (!fn || !implementation) {
        outcomes.push({ name: entry.name, outcome: { kind: "failed", reason: fn ? "no implementation" : "no metadata", detail: "" } });
        continue;
      }
      // a function that gave two results for one call is random: two runs of its other calls may agree by chance
      // (r2dtable with a nearly fixed table), so none of its results is compared
      const random = entry.calls.some((item) => !item.deterministic);
      outcomes.push({
        name: entry.name,
        outcome: roundTrip(fn, implementation, random ? { ...call, deterministic: false } : call, extraNames.has(entry.name)),
      });
    }
  }

  it("covers the functions of the fixture", () => {
    const coveredFunctions = new Set(outcomes.filter((item) => item.outcome.kind === "covered").map((item) => item.name));
    const failed = outcomes.filter((item) => item.outcome.kind === "failed") as { name: string; outcome: Extract<Outcome, { kind: "failed" }> }[];
    const byReason = new Map<string, string[]>();
    for (const item of failed) byReason.set(item.outcome.reason, [...(byReason.get(item.outcome.reason) ?? []), item.name + " [" + item.outcome.detail.slice(0, 160) + "]"]);
    const notCovered = new Set(allCalls.map((item) => item.name).filter((name) => !coveredFunctions.has(name)));
    const defaultOverloadSpecs = extraFixture.functions.flatMap((entry) => {
      const fn = manifest.functions.find((item) => item.name === entry.name);
      if (!fn) return [];
      return fn.overloads
        .filter((overload) => overload.controls.some((control) =>
          !control.required && control.widget !== "group" && Object.hasOwn(control, "defaultValue")))
        .map((overload) => ({ id: entry.name + "/" + overload.id }));
    });
    const coveredDefaultOverloads = new Set(outcomes.flatMap((item) =>
      item.outcome.kind === "covered" ? [item.name + "/" + item.outcome.overloadId] : []));
    // T3 requires at least one recorded call per function, not one per overload. Each recorded manual call
    // is checked with requireExplicitDefaults=true by roundTrip; overloads with no matching call are reported,
    // but are not made a separate pass/fail requirement beyond the written brief.
    const defaultOverloadsWithoutCalls = defaultOverloadSpecs
      .filter((item) => !coveredDefaultOverloads.has(item.id))
      .map((item) => item.id);
    console.log(JSON.stringify({
      rstats: fixture.rstats.version,
      fixtureFunctions: allCalls.length,
      manualFixtureFunctions: extraFixture.functions.length,
      fixtureSkipped: remainingSkipped.length,
      calls: outcomes.length,
      coveredCalls: outcomes.length - failed.length,
      resultComparedCalls: outcomes.filter((item) => item.outcome.kind === "covered" && item.outcome.resultCompared).length,
      resultEqualUpToEchoedOptions: outcomes.filter((item) => item.outcome.kind === "covered" && item.outcome.echo).map((item) => item.name),
      hiddenOptionsWithoutEffect: outcomes.filter((item) => item.outcome.kind === "covered" && item.outcome.hidden).map((item) => item.name + " [" + (item.outcome as { hidden?: string }).hidden!.slice(0, 120) + "]"),
      randomCalls: outcomes.filter((item) => item.outcome.kind === "covered" && !item.outcome.resultCompared).map((item) => item.name),
      coveredFunctions: coveredFunctions.size,
      functionsWithoutACoveredCall: [...notCovered],
      defaultBearingOverloads: defaultOverloadSpecs.length,
      defaultOverloadsWithoutCalls,
      failedByReason: Object.fromEntries([...byReason].map(([reason, items]) => [reason, items])),
    }, null, 1));
    const unexpected = failed.filter((item) => KNOWN_FAILURES.get(item.name) !== item.outcome.reason);
    expect(unexpected.map((item) => item.name + ": " + item.outcome.reason + " " + item.outcome.detail)).toEqual([]);
    expect(coveredFunctions.size).toBeGreaterThan(600);
  });
});
