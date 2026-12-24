// The metadata and the argument builder after the requests of 0.6.0: options types written as A & B split into fields,
// choices beside other accepted values, lists of numbers, positions, and "leave one empty" groups.
import { describe, expect, it } from "vitest";
import { cut, dexp, pAdjust, powerTTest } from "@numero-uno-jpn/rstats";
import { loess } from "@numero-uno-jpn/rstats/smoothing";
import {
  argumentsToFormValues, buildFunctionArguments, invokeUiFunction, resolveUiDefinition,
} from "../src/index.js";
import type { ResolvedUiDefinition } from "../src/index.js";
import { allMetadata } from "./helpers/metadata.js";

const manifest = allMetadata();
const define = (name: string, overload = "sig-01"): ResolvedUiDefinition => resolveUiDefinition(manifest, name, overload);
const control = (definition: ResolvedUiDefinition, path: string) => definition.controls.find((item) => item.path === path)!;
const overloads = manifest.functions.flatMap((fn) => fn.overloads.map((overload) => ({ fn, overload })));

describe("options written as an intersection", () => {
  it("are one control per option", () => {
    const definition = define("dexp");
    expect(control(definition, "options").widget).toBe("group");
    expect(control(definition, "options.rate").widget).toBe("number-input");
    const built = buildFunctionArguments(definition, { x: [1], "options.rate": 2 });
    expect(built).toMatchObject({ ok: true, args: [[1], { rate: 2 }] });
    expect(invokeUiFunction(dexp as (...args: unknown[]) => unknown, definition, { x: [1], "options.rate": 2 }))
      .toMatchObject({ ok: true, value: dexp([1], { rate: 2 }) });
  });

  it("leave no options object as one control, but one without options and the fit or options of geeAnova", () => {
    const left = overloads.flatMap(({ fn, overload }) => overload.controls
      .filter((item) => item.path === "options" && item.widget !== "group").map(() => fn.name));
    expect([...new Set(left)].sort()).toEqual(["geeAnova", "geeSummary", "glmerAnova", "glmerSummary", "rlmSummary", "rlmVcov"]);
  });

  it("take a method name in place of the object", () => {
    const definition = define("pAdjust");
    const p = [0.01, 0.02, 0.03];
    const values = argumentsToFormValues(definition, [p, "BH"]);
    expect(values).toMatchObject({ options: { method: "BH" } });
    expect(invokeUiFunction(pAdjust as (...args: unknown[]) => unknown, definition, values)).toMatchObject({ ok: true, value: pAdjust(p, "BH") });
  });
});

it("the fit of metacum and metainf, of two result types, is picked and not typed in", () => {
  for (const name of ["metacum", "metainf", "trimfill"]) expect(control(define(name), "m").widget, name).toBe("model-result-picker");
});

it("the options typed string that take known words have them as choices", () => {
  const kernels = ["gaussian", "epanechnikov", "rectangular", "triangular", "biweight", "cosine", "optcosine"];
  const adjust = ["none", "sidak", "bonferroni", "holm", "hochberg", "hommel", "BH", "BY"];
  const weights = ["equal", "proportional", "outer", "cells", "flat"];
  const words: [string, string, string[]][] = [
    ["dist", "options.method", ["euclidean", "maximum", "manhattan", "canberra", "binary", "minkowski"]],
    ["hclust", "options.method", ["ward.D", "ward.D2", "single", "complete", "average", "mcquitty", "median", "centroid"]],
    ["density", "options.kernel", kernels],
    ["smoothRoc", "options.kernel", kernels],
    ["glmNb", "options.link", ["log", "sqrt", "identity"]],
    ["geeglm", "options.family", ["gaussian", "binomial", "poisson", "Gamma", "inverse.gaussian", "quasibinomial", "quasipoisson"]],
    ["geeglm", "options.link", ["identity", "log", "logit", "probit", "cloglog", "cauchit", "inverse", "sqrt"]],
    ["contrast", "method", ["eff", "pairwise", "revpairwise", "trt.vs.ctrl", "trt.vs.ctrlk", "consec", "poly", "mean_chg", "del.eff", "identity"]],
    ["emmeans", "options.weights", weights],
    ["emtrends", "options.weights", weights],
    ["emmTest", "options.crossAdjust", adjust],
    ["emmSummary", "options.crossAdjust", adjust],
  ];
  for (const [name, path, expected] of words) {
    const item = control(define(name), path);
    expect(item.choices?.map((choice) => choice.value), name + " " + path).toEqual(expect.arrayContaining(expected));
    expect(item.choicesOpen, name + " " + path).toBe(true);
  }
});

describe("a value with nowhere to go", () => {
  const base = define("dexp");
  // the form of 0.5.0: options as one control
  const single = {
    ...base,
    controls: base.controls.filter((item) => !item.path.startsWith("options."))
      .map((item) => (item.path === "options" ? { ...item, widget: "composite-input" } : item)),
  } as ResolvedUiDefinition;

  it("is an error, not dropped", () => {
    expect(buildFunctionArguments(single, { x: [1], "options.rate": 2 }))
      .toMatchObject({ ok: false, errors: [{ path: "options.rate", code: "unknown-control" }] });
    expect(buildFunctionArguments(base, { x: [1], "x.a": 2 }))
      .toMatchObject({ ok: false, errors: [{ path: "x.a", code: "unknown-control" }] });
  });

  it("does not concern the object value of a control", () => {
    expect(buildFunctionArguments(single, { x: [1], options: { rate: 2 } })).toMatchObject({ ok: true, args: [[1], { rate: 2 }] });
  });
});

describe("the new fields", () => {
  it("choicesOpen: a value outside the choices is accepted, and the control has no acceptedValues", () => {
    const open = overloads.flatMap(({ overload }) => overload.controls.filter((item) => item.choicesOpen));
    expect(open.length).toBeGreaterThan(200);
    for (const item of open) {
      expect(item.choices?.length, item.path).toBeGreaterThan(0);
      expect(item.acceptedValues, item.path).toBeUndefined();
    }
  });

  it("valueKind is on every list of numbers", () => {
    for (const { fn, overload } of overloads) {
      for (const item of overload.controls) {
        // svyglm's y also takes the labels of two classes
        if (item.widget === "numeric-vector-input" && fn.name !== "svyglm") expect(item.valueKind, fn.name + " " + item.path).toBeDefined();
      }
    }
    expect(control(define("cut"), "breaks")).toMatchObject({ widget: "union-input", valueKind: "number-or-numbers" });
    expect(cut([1, 2, 3], 2)).not.toEqual(cut([1, 2, 3], [2, 3]));
  });

  it("indexOf names an argument of the overload", () => {
    const found = overloads.flatMap(({ fn, overload }) => overload.controls.filter((item) => item.indexOf).map((item) => {
      expect(overload.controls.some((other) => other.path === item.indexOf!.argument)).toBe(true);
      return `${fn.name}.${item.path} ${item.indexOf!.argument} ${item.indexOf!.axis} ${item.indexOf!.base}`;
    }));
    expect(found.sort()).toMatchInlineSnapshot(`
      [
        "ca.options.supcol input column 1",
        "ca.options.suprow input row 1",
        "loess.options.dropSquare x column 0",
        "loess.options.parametric x column 0",
        "mjca.options.supcol input column 1",
        "partialR.i x column 0",
        "partialR.j x column 0",
      ]
    `);
  });

  it("the base of the positions is the function's", () => {
    // loess: 0 is the first column of x
    const x = Array.from({ length: 30 }, (_, i) => [i / 3, Math.sin(i) * 4]);
    const y = x.map(([a, b]) => a! + b! * b!);
    const fitted = (options: object) => JSON.stringify(Array.from(loess(x, y, options).fitted as ArrayLike<number>));
    // with a first column of 1, [0] would name no column and leave the fit as it is
    expect(new Set([fitted({}), fitted({ parametric: [0] }), fitted({ parametric: [1] })]).size).toBe(3);
  });

  it("solvedFor: exactly one entry empty, passed as it says", () => {
    const groups = overloads.filter(({ overload }) => overload.solvedFor);
    expect(new Set(groups.map(({ fn }) => fn.name)).size).toBe(22);
    for (const { fn, overload } of groups) {
      for (const entry of overload.solvedFor!.flat()) {
        for (const path of entry.paths) expect(overload.controls.some((item) => item.path === path), fn.name + " " + path).toBe(true);
      }
    }
    const definition = define("powerTTest");
    expect(definition.solvedFor).toBeDefined();
    const given: Record<string, number> = { n: 20, delta: 1, sd: 1, sigLevel: 0.05, power: 0.8 };
    for (const entry of definition.solvedFor![0]!) {
      const values: Record<string, unknown> = {};
      for (const item of definition.solvedFor![0]!) for (const path of item.paths) values[path] = given[path.split(".").at(-1)!];
      for (const path of entry.paths) values[path] = entry.emptyAs === "null" ? null : undefined;
      const result = invokeUiFunction(powerTTest as (...args: unknown[]) => unknown, definition, values);
      expect(result.ok, entry.paths.join()).toBe(true);
      const name = entry.paths[0]!.split(".").at(-1)!;
      expect(Number.isFinite((result as { value: Record<string, number> }).value[name]), name).toBe(true);
    }
  });
});
