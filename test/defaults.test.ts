// Section 4 of the plan: a value equal to an optional control's documented default is not passed to the function, so
// a default that does not apply (emmeans' ordinal mode on a linear mixed model) never reaches it; the conditions of the
// metadata hide the options that do not apply to the fit's class.
import { describe, expect, it } from "vitest";
import { emmeans, emmSummary } from "@numero-uno-jpn/rstats/emmeans";
import { lmer } from "@numero-uno-jpn/rstats/mixed";
import {
  argumentsToFormValues,
  buildFunctionArguments,
  getVisibleUiControls,
  invokeUiFunction,
  resolveUiDefinition,
} from "../src/index.js";
import { metadataFor } from "./helpers/metadata.js";

const data = {
  y: [9.8, 10.4, 10.1, 12.3, 12.9, 12.0, 8.1, 7.6, 8.4, 11.0, 11.6, 10.9],
  g: ["a", "a", "a", "b", "b", "b", "c", "c", "c", "d", "d", "d"],
  t: ["u", "v", "u", "v", "u", "v", "u", "v", "u", "v", "u", "v"],
};
const fit = lmer("y ~ t + (1 | g)", data);
const metadata = metadataFor("emmeans");
const emmeansFn = metadata.functions.find((item) => item.name === "emmeans")!;
// the overload with specs `~${string}` | readonly string[] (a one-sided formula or variable names)
const overloadId = emmeansFn.overloads.find((overload) => overload.signature.includes("`~${string}`"))!.id;
const definition = resolveUiDefinition(metadata, emmeansFn.id, overloadId);

describe("documented defaults are not passed", () => {
  it("shows the default of emmeans' mode in the form", () => {
    expect((definition.initialValues.options as Record<string, unknown>).mode).toBe("latent");
  });

  it("does not pass mode for an lmer fit, with or without fitClass", () => {
    const values = { ...definition.initialValues, object: fit, specs: ["t"] };
    for (const context of [{}, { fitClass: "lmer" }]) {
      const built = buildFunctionArguments(definition, values, context);
      expect(built.ok).toBe(true);
      if (!built.ok) continue;
      const options = built.args[2] as Record<string, unknown> | undefined;
      expect(options === undefined || !Object.hasOwn(options, "mode")).toBe(true);
    }
    const invoked = invokeUiFunction(emmeans as (...args: unknown[]) => unknown, definition, values, { fitClass: "lmer" });
    expect(invoked.ok).toBe(true);
    if (invoked.ok) {
      expect(emmSummary(invoked.value as Parameters<typeof emmSummary>[0])).toEqual(emmSummary(emmeans(fit, ["t"])));
    }
  });

  it("passes a value the user chose that differs from the default", () => {
    const values = { ...definition.initialValues, object: fit, specs: ["t"], options: { ...(definition.initialValues.options as object), mode: "prob" } };
    // the fit's class is not known: the ordinal option stays visible and the chosen value is passed
    const built = buildFunctionArguments(definition, values);
    expect(built.ok).toBe(true);
    if (built.ok) expect((built.args[2] as Record<string, unknown>).mode).toBe("prob");
    // for a clm fit the option applies and is passed
    const ordinal = buildFunctionArguments(definition, values, { fitClass: "clm" });
    expect(ordinal.ok && (ordinal.args[2] as Record<string, unknown>).mode).toBe("prob");
  });

  it("hides the ordinal options for an lmer fit (conditions with fitClass)", () => {
    const values = { ...definition.initialValues, object: fit, specs: ["t"], options: { mode: "prob" } };
    const visible = new Set(getVisibleUiControls(definition, values, { fitClass: "lmer" }).map((control) => control.path));
    expect(visible.has("options.mode")).toBe(false);
    expect(visible.has("options.rescale")).toBe(false);
    expect(visible.has("options.lmerDf")).toBe(true);
    const built = buildFunctionArguments(definition, values, { fitClass: "lmer" });
    expect(built.ok).toBe(true);
    if (built.ok) expect(built.args.length).toBe(2);
    const clm = new Set(getVisibleUiControls(definition, values, { fitClass: "clm" }).map((control) => control.path));
    expect(clm.has("options.mode")).toBe(true);
    expect(clm.has("options.lmerDf")).toBe(false);
  });
});

describe("argumentsToFormValues", () => {
  it("puts each argument under its parameter, over the defaults", () => {
    const values = argumentsToFormValues(definition, [fit, ["t"], { lmerDf: "satterthwaite" }]);
    expect(values.object).toBe(fit);
    expect(values.specs).toEqual(["t"]);
    const options = values.options as Record<string, unknown>;
    expect(options.lmerDf).toBe("satterthwaite");
    expect(options.mode).toBe("latent");
    const rebuilt = buildFunctionArguments(definition, values, { fitClass: "lmer" });
    expect(rebuilt.ok && rebuilt.args).toEqual([fit, ["t"], { lmerDf: "satterthwaite" }]);
  });

  it("rejects more arguments than the overload takes", () => {
    expect(() => argumentsToFormValues(definition, [fit, ["t"], {}, 4])).toThrow(RangeError);
  });

  it("leaves out arguments that are undefined", () => {
    const values = argumentsToFormValues(definition, [fit, ["t"], undefined]);
    const rebuilt = buildFunctionArguments(definition, values);
    expect(rebuilt.ok && rebuilt.args).toEqual([fit, ["t"]]);
  });
});
