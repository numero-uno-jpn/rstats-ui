import { describe, expect, it } from "vitest";
import { defaultBinaryLevels, distinctLevelValues, levelValueKey, validateLevelListValue } from "../src/levels.js";
import { resolveUiDefinition } from "../src/resolve.js";
import { buildFunctionArguments } from "../src/arguments.js";
import type { ResolvedUiDefinition, UiMetadataManifest } from "../src/types.js";
describe("levels UI-146", () => {
  it("derives descriptors from contract option keys", () => {
    const manifest = { functions: [{ id: "f", name: "f", description: "", areas: [], uiRole: "analysis",
      overloads: [{ id: "o", parameters: [], signature: "f()", controls: [{
        path: "options.levels", widget: "record-input", source: "test", label: "Levels", help: "", required: false, order: 0,
      }], contractArguments: [{ id: "options", options: [{ id: "levels", type: "level-list-map", keys: [{
        key: "status", type: "level-list", typeParameters: { count: 2, meaning: "binary", valuesFrom: "status" },
      }] }] }] }] }] } as unknown as UiMetadataManifest;
    expect(resolveUiDefinition(manifest, "f", "o").controls[0]?.levelLists).toEqual([
      { key: "status", count: 2, meaning: "binary", valuesFrom: "status" },
    ]);
  });
  it("resolves level-list-map keys on a direct contract argument", () => {
    const manifest = { functions: [{ id: "f", name: "f", description: "", areas: [], uiRole: "analysis",
      overloads: [{ id: "o", parameters: [], signature: "f()", controls: [{
        path: "levels", widget: "record-input", source: "test", label: "Levels", help: "", required: false, order: 0,
      }], contractArguments: [{ id: "levels", type: "level-list-map", keys: [{
        key: "status", type: "level-list", typeParameters: { count: 2, meaning: "binary", valuesFrom: "status" },
      }] }] }] }] } as unknown as UiMetadataManifest;
    expect(resolveUiDefinition(manifest, "f", "o").controls[0]?.levelLists).toEqual([
      { key: "status", count: 2, meaning: "binary", valuesFrom: "status" },
    ]);
  });
  it("leaves formula keysFrom metadata for the application adapter", () => {
    const manifest = { functions: [{ id: "f", name: "f", description: "", areas: [], uiRole: "analysis",
      overloads: [{ id: "o", parameters: [], signature: "f()", controls: [{
        path: "options.levels", widget: "record-input", source: "test", label: "Levels", help: "", required: false, order: 0,
      }], contractArguments: [{ id: "options", options: [{ id: "levels", type: "level-list-map", keys: [{
        keysFrom: "data", role: "event", type: "level-list", typeParameters: { count: 2, meaning: "binary" },
      }] }] }] }] }] } as unknown as UiMetadataManifest;
    expect(resolveUiDefinition(manifest, "f", "o").controls[0]?.levelLists).toBeUndefined();
  });
  it("deduplicates textual identities and preserves the first scalar type", () => {
    expect(distinctLevelValues([1, "1", true, "TRUE", null, "", NaN, 2])).toEqual([1, true, 2]);
    expect(levelValueKey(true)).toBe("TRUE");
  });
  it("defaults only numeric and logical binary pairs", () => {
    expect(defaultBinaryLevels(["dead", "alive"])).toBeUndefined();
    expect(defaultBinaryLevels([1, 0])).toEqual([0, 1]);
    expect(defaultBinaryLevels([true, false])).toEqual([false, true]);
  });
  it("validates count, uniqueness and candidate membership", () => {
    const config = { key: "status", count: 2, meaning: "binary", valuesFrom: "status" } as const;
    expect(validateLevelListValue(config, ["alive", "dead"], ["alive", "dead"])).toBeUndefined();
    expect(validateLevelListValue(config, ["alive", "alive"], ["alive", "dead"])).toBe("duplicate-or-missing");
    expect(validateLevelListValue(config, ["alive", "lost"], ["alive", "dead"])).toBe("unlisted");
    expect(validateLevelListValue(config, ["alive", "dead"], ["alive", "dead", "lost"])).toBe("unlisted");
    expect(validateLevelListValue(config, ["alive", "dead"], undefined)).toBeUndefined();
  });
  it("rejects invalid levels while building function arguments", () => {
    const definition = {
      functionId: "f", name: "f", description: "", areas: [], uiRole: "analysis", overloadId: "o", overloadIds: ["o"],
      signature: "f(status, options)", parameters: [
        { name: "status", position: 1, required: true, rest: false, typeText: "string[]", shape: { kind: "array", element: { kind: "string" } } },
        { name: "options", position: 2, required: false, rest: false, typeText: "object", shape: { kind: "object", properties: [] } },
      ],
      controls: [
        { path: "status", widget: "array-input", source: "test", label: "Status", help: "", required: true, order: 0 },
        { path: "options.levels", widget: "record-input", source: "test", label: "Levels", help: "", required: false, order: 1,
          levelLists: [{ key: "status", count: 2, meaning: "binary", valuesFrom: "status" }] },
      ], initialValues: {},
    } as unknown as ResolvedUiDefinition;
    const result = buildFunctionArguments(definition, { status: ["alive", "dead"], options: { levels: { status: ["alive", "lost"] } } });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.some((error) => error.code === "levels")).toBe(true);
  });
});
