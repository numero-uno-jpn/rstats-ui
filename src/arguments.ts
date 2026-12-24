import { createUiInputError, UI_INPUT_ERROR_MESSAGES } from "./errors.js";
import { distinctLevelValues, expectedLevelCount, validateLevelListValue } from "./levels.js";
import { getVisibleUiControls } from "./resolve.js";
import type {
  BuildArgumentsResult,
  ResolvedUiDefinition,
  UiControlMetadata,
  UiEvaluationContext,
  UiInputError,
  UiParameterMetadata,
  UiTypeShape,
} from "./types.js";

function hasPath(values: Readonly<Record<string, unknown>>, path: string): boolean {
  if (Object.hasOwn(values, path)) return true;
  let current: unknown = values;
  for (const part of path.split(".")) {
    if (current === null || typeof current !== "object" || !Object.hasOwn(current, part)) return false;
    current = (current as Record<string, unknown>)[part];
  }
  return true;
}

function getPath(values: Readonly<Record<string, unknown>>, path: string): unknown {
  if (Object.hasOwn(values, path)) return values[path];
  let current: unknown = values;
  for (const part of path.split(".")) {
    if (current === null || typeof current !== "object" || !Object.hasOwn(current, part)) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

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

function mergeNestedValues(
  values: Readonly<Record<string, unknown>>,
  parameterName: string,
  directValue: unknown,
): unknown {
  const prefix = parameterName + ".";
  const nestedEntries = Object.entries(values).filter(([key]) => key.startsWith(prefix));
  if (nestedEntries.length === 0) return directValue;
  const result: Record<string, unknown> =
    directValue !== null && typeof directValue === "object" && !Array.isArray(directValue)
      ? { ...(directValue as Record<string, unknown>) }
      : {};
  for (const [key, value] of nestedEntries) {
    setPath(result, key.slice(prefix.length), value);
  }
  return result;
}

function isTypedArray(value: unknown): value is ArrayBufferView {
  return ArrayBuffer.isView(value) && !(value instanceof DataView);
}

function isModelResultShape(shape: UiTypeShape): boolean {
  if (shape.kind === "object") return /(?:Result|Fit|Grid)$/.test((shape.text ?? "").trim());
  if (shape.kind === "union") {
    const variants = shape.variants ?? [];
    return variants.length > 0 && variants.every(isModelResultShape);
  }
  return false;
}
function matchesShape(
  shape: UiTypeShape,
  value: unknown,
  path: string,
  hiddenPaths: ReadonlySet<string>,
): boolean {
  if (hiddenPaths.has(path)) return true;
  if (isModelResultShape(shape)) return value !== null && typeof value === "object" && !Array.isArray(value);
  if (value === undefined) return shape.allowsUndefined === true || shape.kind === "undefined";
  if (shape.acceptedValues && !shape.acceptedValues.some((item) => Object.is(item, value))) return false;
  switch (shape.kind) {
    case "number": return typeof value === "number";
    case "string": return typeof value === "string";
    case "boolean": return typeof value === "boolean";
    case "null": return value === null;
    case "undefined":
    case "void": return value === undefined;
    case "array": {
      const arrayLikeObject = shape.arrayLike && value !== null && typeof value === "object" &&
        typeof (value as { length?: unknown }).length === "number";
      if (!Array.isArray(value) && !(shape.typedArray && isTypedArray(value)) && !arrayLikeObject) return false;
      if (!shape.element) return true;
      return Array.from(value as ArrayLike<unknown>).every((item, index) =>
        matchesShape(shape.element!, item, path + "[" + index + "]", hiddenPaths));
    }
    case "tuple":
      return Array.isArray(value) && value.length === (shape.elements?.length ?? 0) &&
        shape.elements!.every((item, index) =>
          matchesShape(item, value[index], path + "[" + index + "]", hiddenPaths));
    case "record": {
      if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
      if (!shape.value) return true;
      return Object.entries(value).every(([key, item]) =>
        matchesShape(shape.value!, item, path ? path + "." + key : key, hiddenPaths));
    }
    case "object": {
      if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
      return (shape.properties ?? []).every((property) => {
        const present = Object.hasOwn(value, property.name);
        const propertyPath = path ? path + "." + property.name : property.name;
        if (hiddenPaths.has(propertyPath)) return true;
        if (!present) return property.optional || Object.hasOwn(property, "defaultValue") ||
          Object.hasOwn(property, "documentedDefaultValue");
        const propertyValue = (value as Record<string, unknown>)[property.name];
        if (property.optional && propertyValue === undefined) return true;
        return matchesShape(property.type, propertyValue, propertyPath, hiddenPaths);
      });
    }
    case "union":
      return (shape.variants ?? []).some((variant) => matchesShape(variant, value, path, hiddenPaths));
    case "intersection":
      return (shape.members ?? []).every((member) => matchesShape(member, value, path, hiddenPaths));
    case "any":
    case "unknown": return true;
    case "never": return false;
    case "opaque":
    case "other":
    default:
      return true;
  }
}

function shapeMismatchPath(
  shape: UiTypeShape,
  value: unknown,
  path: string,
  hiddenPaths: ReadonlySet<string>,
): string | undefined {
  if (matchesShape(shape, value, path, hiddenPaths)) return undefined;
  if (hiddenPaths.has(path)) return undefined;
  switch (shape.kind) {
    case "array": {
      if (!Array.isArray(value) && !(shape.typedArray && isTypedArray(value)) &&
          !(shape.arrayLike && value !== null && typeof value === "object" &&
            typeof (value as { length?: unknown }).length === "number")) {
        const actual = value === undefined ? "undefined" : value === null ? "null" : typeof value;
        return path + " (expected array, got " + actual + ")";
      }
      if (!shape.element) return path;
      for (let index = 0; index < (value as ArrayLike<unknown>).length; index++) {
        const itemPath = path + "[" + index + "]";
        const mismatch = shapeMismatchPath(shape.element, (value as ArrayLike<unknown>)[index], itemPath, hiddenPaths);
        if (mismatch) return mismatch;
      }
      return path;
    }
    case "object": {
      if (value === null || typeof value !== "object" || Array.isArray(value)) return path;
      for (const property of shape.properties ?? []) {
        const propertyPath = path ? path + "." + property.name : property.name;
        if (hiddenPaths.has(propertyPath)) continue;
        const present = Object.hasOwn(value, property.name);
        if (!present) {
          if (property.optional || Object.hasOwn(property, "defaultValue") ||
              Object.hasOwn(property, "documentedDefaultValue")) continue;
          return propertyPath;
        }
        const propertyValue = (value as Record<string, unknown>)[property.name];
        if (property.optional && propertyValue === undefined) continue;
        const mismatch = shapeMismatchPath(property.type, propertyValue, propertyPath, hiddenPaths);
        if (mismatch) return mismatch;
      }
      return path;
    }
    case "union": {
      const variants = shape.variants ?? [];
      const mismatches = variants.map((variant) => shapeMismatchPath(variant, value, path, hiddenPaths));
      return mismatches.find((item) => item !== undefined) ?? path;
    }
    case "intersection": {
      for (const member of shape.members ?? []) {
        const mismatch = shapeMismatchPath(member, value, path, hiddenPaths);
        if (mismatch) return mismatch;
      }
      return path;
    }
    case "tuple":
    case "record":
    default:
      return path;
  }
}

function validateParameter(
  definition: ResolvedUiDefinition,
  parameter: UiParameterMetadata,
  value: unknown,
  present: boolean,
  visible: boolean,
  hiddenPaths: ReadonlySet<string>,
  errors: UiInputError[],
): void {
  if (!visible) return;
  if (!present) {
    if (parameter.required && !parameter.rest && !parameter.shape.allowsUndefined &&
        !Object.hasOwn(parameter, "defaultValue")) {
      errors.push(createUiInputError(definition, "required", parameter.name,
        "A value is required for " + parameter.name + ".", UI_INPUT_ERROR_MESSAGES.required));
    }
    return;
  }
  if (!matchesShape(parameter.shape, value, parameter.name, hiddenPaths)) {
    const mismatch = shapeMismatchPath(parameter.shape, value, parameter.name, hiddenPaths);
    errors.push(createUiInputError(definition, "type", parameter.name,
      "The value does not match the TypeScript input shape " + parameter.typeText +
        (mismatch && mismatch !== parameter.name ? " at " + mismatch : "") + ".",
      UI_INPUT_ERROR_MESSAGES.type));
  }
}


function omitPath(target: Record<string, unknown>, path: string): void {
  // Values may contain both a flat control key and its nested-object form.
  // Remove both representations so a hidden stale value cannot leak through
  // after the flat key is deleted.
  if (Object.hasOwn(target, path)) delete target[path];
  const parts = path.split(".");
  let current = target;
  for (const part of parts.slice(0, -1)) {
    if (!Object.hasOwn(current, part)) return;
    const next = current[part];
    if (next === null || typeof next !== "object" || Array.isArray(next)) return;
    const clone = { ...(next as Record<string, unknown>) };
    setOwnProperty(current, part, clone);
    current = clone;
  }
  delete current[parts.at(-1)!];
}

function valuesWithoutHiddenControls(
  definition: ResolvedUiDefinition,
  formValues: Readonly<Record<string, unknown>>,
  values: Readonly<Record<string, unknown>>,
  context: UiEvaluationContext,
): { values: Record<string, unknown>; hiddenPaths: Set<string>; visiblePaths: Set<string> } {
  // the conditions see the form as the renderer does (a cleared control is not given, also one with a default)
  const visibleControls = getVisibleUiControls(definition, formValues, context);
  const visiblePaths = new Set(visibleControls.map((control) => control.path));
  const groups = new Set(definition.controls.filter((control) => control.widget === "group").map((control) => control.path));
  const hiddenPaths = new Set<string>();
  for (const control of definition.controls) {
    let visible = visiblePaths.has(control.path);
    const parts = control.path.split(".");
    while (visible && parts.length > 1) {
      parts.pop();
      const parent = parts.join(".");
      if (groups.has(parent) && !visiblePaths.has(parent)) visible = false;
    }
    if (!visible) hiddenPaths.add(control.path);
  }
  const result = { ...values };
  for (const path of hiddenPaths) omitPath(result, path);
  return { values: result, hiddenPaths, visiblePaths };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value) || ArrayBuffer.isView(value)) return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

/** Names never accepted as a segment of a form key (they reach an object's prototype). */
const RESERVED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * The form values the build reads: a value cleared to undefined is left out (not passed, so a required control that is
 * cleared is `required`), and a key that matches no control of the overload (or names __proto__, constructor or
 * prototype) is an `unknown-control` error. A key of a group (options) is read field by field, flat ("options.trim") or
 * nested ({ options: { trim } }); the value of any other control is the control's own (a record, glm's link { power }).
 * A flat key below an argument that is one control ("x.a" where x has no fields) has nowhere to go: it is unknown too.
 */
function prepareFormValues(
  definition: ResolvedUiDefinition,
  values: Readonly<Record<string, unknown>>,
  errors: UiInputError[],
): Record<string, unknown> {
  const controls = new Map(definition.controls.map((control) => [control.path, control]));
  const isGroupPath = (path: string): boolean => controls.get(path)?.widget === "group" ||
    (!controls.has(path) && definition.controls.some((control) => control.path.startsWith(path + ".")));
  const hasFields = (name: string): boolean => definition.controls.some((control) => control.path.startsWith(name + "."));
  const insideControl = (path: string): boolean => {
    const parts = path.split(".");
    while (parts.length > 1) {
      parts.pop();
      const control = controls.get(parts.join("."));
      if (control) return control.widget !== "group" && (parts.length > 1 || hasFields(parts[0]!));
    }
    return false;
  };
  const unknown = (path: string, reserved: boolean): void => {
    errors.push(createUiInputError(definition, "unknown-control", path, reserved
      ? "The name " + path + " is not accepted in form values."
      : path + " is not a control of " + definition.name + "/" + definition.overloadId + ".",
    reserved ? UI_INPUT_ERROR_MESSAGES.reservedName : UI_INPUT_ERROR_MESSAGES.unknownControl));
  };
  const read = (source: Readonly<Record<string, unknown>>, prefix: string): Record<string, unknown> => {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(source)) {
      const path = prefix ? prefix + "." + key : key;
      if (path.split(".").some((part) => RESERVED_KEYS.has(part))) {
        unknown(path, true);
        continue;
      }
      if (value === undefined) continue;
      const control = controls.get(path);
      if (control && control.widget !== "group") {
        setOwnProperty(result, key, value);
      } else if (isGroupPath(path)) {
        setOwnProperty(result, key, isPlainObject(value) ? read(value, path) : value);
        if (!control && !isPlainObject(value)) unknown(path, false);
      } else if (insideControl(path)) {
        setOwnProperty(result, key, value);
      } else {
        unknown(path, false);
      }
    }
    return result;
  };
  return read(values, "");
}

/**
 * Values equal to the documented default of an optional control are left out (the function then uses its own default):
 * a default that does not apply to this call (emmeans' ordinal `mode` on a linear mixed model) never reaches the
 * function, and the arguments stay as short as a hand-written call. A plain object of options left empty by this is
 * left out as a whole when its parameter is optional.
 */
function omitDefaultValues(definition: ResolvedUiDefinition, values: Record<string, unknown>): void {
  for (const control of definition.controls) {
    if (control.required || control.widget === "group" || !Object.hasOwn(control, "defaultValue")) continue;
    if (!hasPath(values, control.path)) continue;
    if (Object.is(getPath(values, control.path), control.defaultValue)) omitPath(values, control.path);
  }
  // a group of optional settings (options.control ...) left empty is left out, the deepest first
  const groups = definition.controls
    .filter((control) => control.widget === "group" && !control.required && control.path.includes("."))
    .sort((a, b) => b.path.split(".").length - a.path.split(".").length);
  for (const group of groups) {
    const value = getPath(values, group.path);
    if (isPlainObject(value) && Object.keys(value).length === 0 &&
        !Object.keys(values).some((key) => key.startsWith(group.path + "."))) omitPath(values, group.path);
  }
  for (const parameter of definition.parameters) {
    if (parameter.required || parameter.rest || !Object.hasOwn(values, parameter.name)) continue;
    const value = values[parameter.name];
    const nested = Object.keys(values).some((key) => key.startsWith(parameter.name + "."));
    if (!nested && isPlainObject(value) && Object.keys(value).length === 0) delete values[parameter.name];
  }
}

/** A value range in interval notation: "[0, 1]", "(0, ∞)", "(−∞, 10]". */
function intervalText(control: UiControlMetadata): string {
  const lower = control.min === undefined ? "(−∞" : (control.exclusiveMin ? "(" : "[") + control.min;
  const upper = control.max === undefined ? "∞)" : control.max + (control.exclusiveMax ? ")" : "]");
  return lower + ", " + upper;
}

function checkRange(
  definition: ResolvedUiDefinition,
  control: UiControlMetadata,
  value: unknown,
  errors: UiInputError[],
): void {
  // only ranges checked by running the library are enforced; those written by an LLM are display hints
  if (control.constraintSource !== "verified") return;
  if (control.min === undefined && control.max === undefined && !control.integer) return;
  const items = typeof value === "number" ? [value]
    : Array.isArray(value) || ArrayBuffer.isView(value) ? Array.from(value as ArrayLike<unknown>) : [];
  const bad = items.some((item) => {
    if (typeof item !== "number" || Number.isNaN(item)) return false;
    if (control.integer && Number.isFinite(item) && !Number.isInteger(item)) return true;
    if (control.min !== undefined && (control.exclusiveMin ? item <= control.min : item < control.min)) return true;
    if (control.max !== undefined && (control.exclusiveMax ? item >= control.max : item > control.max)) return true;
    return false;
  });
  if (!bad) return;
  const bounds = [
    control.min !== undefined ? (control.exclusiveMin ? "> " : ">= ") + control.min : null,
    control.max !== undefined ? (control.exclusiveMax ? "< " : "<= ") + control.max : null,
    control.integer ? "an integer" : null,
  ].filter(Boolean).join(", ");
  const bounded = control.min !== undefined || control.max !== undefined;
  const messageId = !bounded ? UI_INPUT_ERROR_MESSAGES.integer
    : control.integer ? UI_INPUT_ERROR_MESSAGES.integerRange : UI_INPUT_ERROR_MESSAGES.range;
  errors.push(createUiInputError(definition, "range", control.path,
    "The value of " + control.path + " must be " + bounds + ".", messageId,
    bounded ? { interval: intervalText(control) } : {}));
}

/**
 * The arguments of the function from the form values: hidden controls (visibleWhen false), values cleared to undefined
 * and values equal to an optional control's documented default are left out; required values, choices, verified ranges
 * and the TypeScript input shapes are checked, and a key that matches no control is an `unknown-control` error. A
 * required options object whose fields are all left out is passed as {}. `context.fitClass` is the producer of the
 * fitted model (for the conditions of the metadata).
 */
export function buildFunctionArguments(
  definition: ResolvedUiDefinition,
  values: Readonly<Record<string, unknown>>,
  context: UiEvaluationContext = {},
): BuildArgumentsResult {
  const errors: UiInputError[] = [];
  const prepared = prepareFormValues(definition, values, errors);
  const filtered = valuesWithoutHiddenControls(definition, values, prepared, context);
  const effectiveValues = filtered.values;
  omitDefaultValues(definition, effectiveValues);
  for (const control of definition.controls) {
    if (filtered.hiddenPaths.has(control.path) || !hasPath(effectiveValues, control.path)) continue;
    checkRange(definition, control, getPath(effectiveValues, control.path), errors);
    for (const config of control.levelLists ?? []) {
      const container = getPath(effectiveValues, control.path);
      const listValue = config.key === undefined ? container :
        container !== null && typeof container === "object" && !Array.isArray(container)
          ? (container as Record<string, unknown>)[config.key] : undefined;
      if (listValue === undefined) continue;
      const sourceValues = config.valuesFrom ? getPath(effectiveValues, config.valuesFrom) : undefined;
      const candidates = sourceValues === undefined || sourceValues === null
        ? undefined : distinctLevelValues(sourceValues);
      const problem = validateLevelListValue(config, listValue, candidates);
      if (problem) errors.push(createUiInputError(definition, "levels", control.path,
        "The levels list for " + (config.key ?? control.path) + " is invalid (" + problem + ").",
        UI_INPUT_ERROR_MESSAGES.levelsInvalid, { expected: expectedLevelCount(config.count).label }));
    }
  }
  const ordered: Array<{ position: number; present: boolean; value: unknown; rest: boolean }> = [];
  for (const control of definition.controls) {
    if (control.widget === "group" || !control.required ||
        filtered.hiddenPaths.has(control.path) ||
        Object.hasOwn(control, "defaultValue") || hasPath(effectiveValues, control.path)) continue;
    // a required field of an optional group (options.locale.tag) is required only when the group is given
    if (definition.controls.some((group) => group.widget === "group" && !group.required &&
        control.path.startsWith(group.path + ".") && !hasPath(effectiveValues, group.path) &&
        !Object.keys(effectiveValues).some((key) => key.startsWith(group.path + ".")))) continue;
    if (control.path.includes(".")) {
      errors.push(createUiInputError(definition, "required", control.path,
        "A value is required for " + control.path + ".", UI_INPUT_ERROR_MESSAGES.required));
    }
  }

  // the accepted values are those of a primitive value; an object value allowed by the type (glm's link { power }) is
  // checked against the TypeScript shape instead
  for (const control of definition.controls) {
    if (!control.acceptedValues || filtered.hiddenPaths.has(control.path) ||
        !hasPath(effectiveValues, control.path)) continue;
    const controlValue = getPath(effectiveValues, control.path);
    if (controlValue !== null && typeof controlValue === "object") continue;
    if (!control.acceptedValues.some((item) => Object.is(item, controlValue))) {
      errors.push(createUiInputError(definition, "choice", control.path,
        "Choose one of the supported values for " + control.path + ".", UI_INPUT_ERROR_MESSAGES.choice));
    }
  }

  for (const parameter of [...definition.parameters].sort((a, b) => a.position - b.position)) {
    const directPresent = hasPath(effectiveValues, parameter.name);
    let present = directPresent;
    let value = getPath(effectiveValues, parameter.name);
    const rootControl = definition.controls.find((control) => control.path === parameter.name);
    const parameterVisible = !rootControl || !filtered.hiddenPaths.has(parameter.name);
    const hasNestedControls = definition.controls.some((control) =>
      control.path.startsWith(parameter.name + "."));
    if (hasNestedControls) {
      value = mergeNestedValues(effectiveValues, parameter.name, directPresent ? value : undefined);
      present = directPresent || Object.keys(effectiveValues).some((key) => key.startsWith(parameter.name + "."));
    }
    if (parameter.rest && present && !Array.isArray(value)) {
      errors.push(createUiInputError(definition, "type", parameter.name,
        "A rest parameter must be supplied as an array.", UI_INPUT_ERROR_MESSAGES.restType));
      continue;
    }
    // a required options object whose fields are all left out (at their defaults, or cleared) is passed as {}
    if (!present && parameter.required && !parameter.rest && parameterVisible && rootControl?.widget === "group") {
      value = {};
      present = true;
    }
    // a required field that is not given is reported once, as required (above), not again as a type error of its object
    if (!errors.some((error) => error.code === "required" && error.path.startsWith(parameter.name + "."))) {
      validateParameter(definition, parameter, value, present, parameterVisible, filtered.hiddenPaths, errors);
    }
    ordered.push({ position: parameter.position, present, value, rest: parameter.rest });
  }

  if (errors.length > 0) return { ok: false, errors };
  let lastPresent = -1;
  for (let index = 0; index < ordered.length; index++) {
    if (ordered[index]!.present) lastPresent = index;
  }
  const args: unknown[] = [];
  for (let index = 0; index <= lastPresent; index++) {
    const item = ordered[index]!;
    if (!item.present) {
      args.push(undefined);
    } else if (item.rest) {
      args.push(...(item.value as unknown[]));
    } else {
      args.push(item.value);
    }
  }
  return { ok: true, args };
}

export type InvokeUiFunctionResult<T> =
  | { readonly ok: true; readonly value: T; readonly args: readonly unknown[] }
  | { readonly ok: false; readonly errors: readonly UiInputError[] };

export function invokeUiFunction<Args extends unknown[], Result>(
  fn: (...args: Args) => Result,
  definition: ResolvedUiDefinition,
  values: Readonly<Record<string, unknown>>,
  context: UiEvaluationContext = {},
): InvokeUiFunctionResult<Result> {
  const built = buildFunctionArguments(definition, values, context);
  if (!built.ok) return built;
  const value = Reflect.apply(fn, undefined, [...built.args]) as Result;
  return { ok: true, value, args: built.args };
}

function mergeOverDefaults(
  defaults: Readonly<Record<string, unknown>>,
  values: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(defaults)) setOwnProperty(result, key, value);
  for (const [key, value] of Object.entries(values)) {
    const base = result[key];
    setOwnProperty(result, key, isPlainObject(base) && isPlainObject(value) ? mergeOverDefaults(base, value) : value);
  }
  return result;
}

/**
 * The form values of an existing call (the inverse of buildFunctionArguments): each argument under its parameter's name
 * (an options object as a nested object, so each option fills its control), over the definition's initial values (the
 * documented defaults), so that a form opened on the call shows every control. A rest parameter gets the remaining
 * arguments as an array. Arguments beyond the parameters are an error.
 */
export function argumentsToFormValues(
  definition: ResolvedUiDefinition,
  args: readonly unknown[],
): Record<string, unknown> {
  const parameters = [...definition.parameters].sort((a, b) => a.position - b.position);
  const rest = parameters.find((parameter) => parameter.rest);
  if (!rest && args.length > parameters.length) {
    throw new RangeError(definition.name + "/" + definition.overloadId + " takes at most " + parameters.length +
      " arguments; got " + args.length + ".");
  }
  const fromArgs: Record<string, unknown> = {};
  for (const parameter of parameters) {
    const index = parameter.position - 1;
    if (parameter.rest) {
      if (args.length > index) setOwnProperty(fromArgs, parameter.name, args.slice(index));
      continue;
    }
    if (index >= args.length || args[index] === undefined) continue;
    // a string in place of the options object fills the control it stands for (pAdjust(p, "BH"))
    const shorthand = typeof args[index] === "string"
      ? definition.controls.find((control) => control.path === parameter.name)?.shorthand : undefined;
    if (shorthand) setPath(fromArgs, shorthand, args[index]);
    else setOwnProperty(fromArgs, parameter.name, args[index]);
  }
  return mergeOverDefaults(definition.initialValues, fromArgs);
}
