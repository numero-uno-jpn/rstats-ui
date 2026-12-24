import { evaluateUiCondition, usesFitClass } from "./conditions.js";
import { localizeUiControl } from "./i18n.js";
import type { UiTranslator } from "./i18n.js";
import type {
  ResolvedUiDefinition,
  UiControlMetadata,
  UiEvaluationContext,
  UiFunctionMetadata,
  UiMetadataManifest,
} from "./types.js";

function setOwnProperty(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    configurable: true,
    enumerable: true,
    writable: true,
    value,
  });
}

function setPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split(".");
  let current = target;
  for (const part of parts.slice(0, -1)) {
    const existing = Object.hasOwn(current, part) ? current[part] : undefined;
    if (existing === null || typeof existing !== "object" || Array.isArray(existing)) {
      setOwnProperty(current, part, {});
    }
    current = current[part] as Record<string, unknown>;
  }
  setOwnProperty(current, parts.at(-1)!, value);
}


function validateControlChoices(control: UiControlMetadata): void {
  if (!control.choices) return;
  const values = control.choices.map((choice) => choice.value);
  if (values.some((value) =>
    value !== null && typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean")) {
    throw new TypeError("Choice values must be scalar for control " + control.path);
  }
  if (values.some((value, index) => values.slice(0, index).some((previous) => Object.is(previous, value)))) {
    throw new TypeError("Duplicate choice value for control " + control.path);
  }
  const accepted = control.acceptedValues ?? control.options;
  if (accepted && (accepted.length !== values.length ||
      accepted.some((value) => !values.some((choice) => Object.is(choice, value))))) {
    throw new TypeError("Choice descriptors must match accepted values for control " + control.path);
  }
}


function levelListDescriptors(
  controlPath: string,
  contractArguments: readonly import("./types.js").UiContractArgumentMetadata[] | undefined,
): readonly import("./types.js").UiLevelListMetadata[] | undefined {
  if (!contractArguments) return undefined;
  const result: import("./types.js").UiLevelListMetadata[] = [];
  const validCount = (count: unknown): count is import("./types.js").UiLevelListCount =>
    typeof count === "number" ? Number.isInteger(count) && count >= 2
      : count !== null && typeof count === "object" &&
        Number.isInteger((count as { min?: unknown }).min) && (count as { min: number }).min >= 2;
  const addList = (key: string | undefined, type: string, parameters: Readonly<Record<string, unknown>> | undefined,
    keyMetadata?: import("./types.js").UiContractLevelKeyMetadata): void => {
    if (type !== "level-list" || !parameters ||
        !validCount(parameters.count) ||
        !(parameters.meaning === "binary" || parameters.meaning === "ordered" || parameters.meaning === "reference-first")) return;
    result.push({
      ...(key !== undefined ? { key } : {}),
      count: parameters.count,
      meaning: parameters.meaning,
      ...(typeof parameters.valuesFrom === "string" ? { valuesFrom: parameters.valuesFrom } : {}),
      ...(typeof keyMetadata?.keysFrom === "string" ? { keysFrom: keyMetadata.keysFrom } : {}),
      ...(typeof keyMetadata?.role === "string" ? { role: keyMetadata.role } : {}),
    });
  };
  const addMapKeys = (keys: readonly import("./types.js").UiContractLevelKeyMetadata[] | undefined): void => {
    for (const key of keys ?? []) {
      // keysFrom (notably keysFrom: "data") is formula-column metadata; keep it with the app's record/formula adapter.
      if (key.key) addList(key.key, key.type, key.typeParameters, key);
    }
  };
  for (const argument of contractArguments) {
    if (argument.id === controlPath) {
      if (argument.type === "level-list") addList(undefined, argument.type, argument.typeParameters);
      if (argument.type === "level-list-map") addMapKeys(argument.keys);
    }
    for (const option of argument.options ?? []) {
      if (argument.id + "." + option.id !== controlPath) continue;
      if (option.type === "level-list") addList(undefined, option.type, option.typeParameters);
      if (option.type === "level-list-map") addMapKeys(option.keys);
    }
  }
  return result.length ? result : undefined;
}

function compareControls(a: UiControlMetadata, b: UiControlMetadata): number {
  return a.order - b.order || a.path.localeCompare(b.path);
}

export function listUiFunctions(
  manifest: UiMetadataManifest,
  area?: string,
  role?: UiFunctionMetadata["uiRole"],
): readonly UiFunctionMetadata[] {
  const functions = manifest.functions.filter((item) =>
    (!area || item.areas.includes(area)) && (!role || item.uiRole === role));
  return [...functions].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function resolveUiDefinition(
  manifest: UiMetadataManifest,
  functionIdOrName: string,
  overloadId?: string,
  translator?: UiTranslator,
): ResolvedUiDefinition {
  const exact = manifest.functions.filter((item) => item.id === functionIdOrName);
  const matches = exact.length > 0
    ? exact
    : manifest.functions.filter((item) => item.name === functionIdOrName);
  if (matches.length === 0) throw new RangeError("Unknown rStats.js function: " + functionIdOrName);
  if (matches.length > 1) {
    throw new RangeError(
      "Ambiguous function name " + functionIdOrName + "; use one of: " + matches.map((item) => item.id).join(", "),
    );
  }
  const fn = matches[0]!;
  const overloads = overloadId
    ? fn.overloads.filter((item) => item.id === overloadId)
    : fn.overloads;
  if (overloads.length === 0) {
    throw new RangeError("Unknown overload " + overloadId + " for " + fn.name);
  }
  if (overloads.length > 1) {
    throw new RangeError("Function " + fn.name + " has multiple overloads; select an overload ID.");
  }
  const overload = overloads[0]!;
  const rawControls = [...overload.controls].sort(compareControls);
  for (const control of rawControls) validateControlChoices(control);
  const controlsWithLevels = rawControls.map((control) => {
    const levelLists = levelListDescriptors(control.path, overload.contractArguments);
    return levelLists ? { ...control, levelLists } : control;
  });
  const controls = translator
    ? controlsWithLevels.map((control) => localizeUiControl(control, translator, { functionName: fn.name, overloadId: overload.id }))
    : controlsWithLevels;
  const initialValues: Record<string, unknown> = {};
  for (const control of controls) {
    if (control.widget === "group" || control.widget === "non-input") continue;
    if (Object.hasOwn(control, "defaultValue")) {
      setPath(initialValues, control.path, control.defaultValue);
    }
  }
  return {
    functionId: fn.id,
    name: fn.name,
    description: fn.description,
    areas: fn.areas,
    uiRole: fn.uiRole,
    overloadId: overload.id,
    overloadIds: fn.overloads.map((item) => item.id),
    signature: overload.signature,
    ...(overload.returnType !== undefined ? { returnType: overload.returnType } : {}),
    parameters: overload.parameters,
    controls,
    ...(overload.contractArguments ? { contractArguments: overload.contractArguments } : {}),
    ...(overload.columnRoles ? { columnRoles: overload.columnRoles } : {}),
    ...(overload.preflightConditions ? { preflightConditions: overload.preflightConditions } : {}),
    ...(overload.solvedFor ? { solvedFor: overload.solvedFor } : {}),
    initialValues,
    ...(translator ? { locale: translator.locale } : {}),
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) && !ArrayBuffer.isView(value);
}

/** The form values over the documented defaults: what the function sees for each control (a value not given = its default). */
function withDefaults(
  defaults: Readonly<Record<string, unknown>>,
  values: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(defaults)) setOwnProperty(result, key, value);
  for (const [key, value] of Object.entries(values)) {
    const base = result[key];
    setOwnProperty(result, key, isPlainObject(base) && isPlainObject(value) ? withDefaults(base, value) : value);
  }
  return result;
}

function readPath(values: Readonly<Record<string, unknown>>, path: string): unknown {
  if (Object.hasOwn(values, path)) return values[path];
  let current: unknown = values;
  for (const part of path.split(".")) {
    if (!isPlainObject(current) || !Object.hasOwn(current, part)) return undefined;
    current = current[part];
  }
  return current;
}

function evaluateControlCondition(
  definition: ResolvedUiDefinition,
  source: string,
  values: Readonly<Record<string, unknown>>,
  context: UiEvaluationContext,
): boolean {
  const merged = withDefaults(definition.initialValues, values);
  // facts that are not known: the fitted model's class without the application's answer, and a control that is not
  // given and has no documented default (tsFilter's method): the parts of the condition that use them are undecided
  const unknown = definition.controls
    .filter((control) => control.widget !== "group" && !Object.hasOwn(control, "defaultValue") &&
      readPath(merged, control.path) === undefined)
    .map((control) => control.path);
  if (context.fitClass === undefined && usesFitClass(source)) unknown.push("fitClass");
  return evaluateUiCondition(source, {
    overload: definition.overloadId,
    ...(context.fitClass !== undefined ? { fitClass: context.fitClass } : {}),
    values: merged,
    literals: definition.overloadIds,
    identifiers: definition.controls.map((item) => item.path),
    unknown,
  });
}

/**
 * The controls that apply with these values: a control whose visibleWhen is false is hidden (and its value is not passed
 * to the function). A control's value that is not given counts as its default; `context.fitClass` names the function
 * that produced the fitted model (from the application's model-result adapter).
 */
export function getVisibleUiControls(
  definition: ResolvedUiDefinition,
  values: Readonly<Record<string, unknown>> = {},
  context: UiEvaluationContext = {},
): readonly UiControlMetadata[] {
  return definition.controls.filter((control) =>
    !control.visibleWhen || evaluateControlCondition(definition, control.visibleWhen, values, context));
}

export function isUiControlEnabled(
  definition: ResolvedUiDefinition,
  control: UiControlMetadata,
  values: Readonly<Record<string, unknown>> = {},
  context: UiEvaluationContext = {},
): boolean {
  return !control.enabledWhen || evaluateControlCondition(definition, control.enabledWhen, values, context);
}

/**
 * Joins metadata files (metadata/index.json is not needed): the functions of several area files
 * (metadata/emmeans.json, metadata/mixed.json ...) as one manifest for resolveUiDefinition. A function in two files is
 * kept once.
 */
export function combineUiMetadata(...parts: readonly UiMetadataManifest[]): UiMetadataManifest {
  if (parts.length === 0) throw new TypeError("combineUiMetadata needs at least one metadata file.");
  const versions = new Set(parts.map((part) => part.rstats?.version ?? part.package?.version).filter(Boolean));
  if (versions.size > 1) throw new RangeError("Metadata files of different rStats.js versions: " + [...versions].join(", "));
  const seen = new Set<string>();
  const functions: UiFunctionMetadata[] = [];
  for (const part of parts) {
    for (const fn of part.functions) {
      if (seen.has(fn.id)) continue;
      seen.add(fn.id);
      functions.push(fn);
    }
  }
  const first = parts[0]!;
  return {
    ...(first.package ? { package: first.package } : {}),
    ...(first.formatVersion ? { formatVersion: first.formatVersion } : {}),
    ...(first.rstats ? { rstats: first.rstats } : {}),
    functions,
  };
}
