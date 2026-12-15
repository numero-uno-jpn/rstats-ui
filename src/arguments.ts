import { getVisibleUiControls } from "./resolve.js";
import type {
  BuildArgumentsResult,
  ResolvedUiDefinition,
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
  if (shape.kind === "object") return /(?:Result|Fit|Grid)$/.test(shape.text.trim());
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
      errors.push({
        path: parameter.name,
        code: "required",
        message: "A value is required for " + parameter.name + ".",
      });
    }
    return;
  }
  if (!matchesShape(parameter.shape, value, parameter.name, hiddenPaths)) {
    const mismatch = shapeMismatchPath(parameter.shape, value, parameter.name, hiddenPaths);
    errors.push({
      path: parameter.name,
      code: "type",
      message: "The value does not match the TypeScript input shape " + parameter.typeText +
        (mismatch && mismatch !== parameter.name ? " at " + mismatch : "") + ".",
    });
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
  values: Readonly<Record<string, unknown>>,
): { values: Record<string, unknown>; hiddenPaths: Set<string>; visiblePaths: Set<string> } {
  const visibleControls = getVisibleUiControls(definition, values);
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

export function buildFunctionArguments(
  definition: ResolvedUiDefinition,
  values: Readonly<Record<string, unknown>>,
): BuildArgumentsResult {
  const errors: UiInputError[] = [];
  const filtered = valuesWithoutHiddenControls(definition, values);
  const effectiveValues = filtered.values;
  const ordered: Array<{ position: number; present: boolean; value: unknown; rest: boolean }> = [];
  for (const control of definition.controls) {
    if (control.widget === "group" || !control.required ||
        filtered.hiddenPaths.has(control.path) ||
        Object.hasOwn(control, "defaultValue") || hasPath(effectiveValues, control.path)) continue;
    if (control.path.includes(".")) {
      errors.push({
        path: control.path,
        code: "required",
        message: "A value is required for " + control.path + ".",
      });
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
      errors.push({
        path: parameter.name,
        code: "type",
        message: "A rest parameter must be supplied as an array.",
      });
      continue;
    }
    for (const control of definition.controls) {
      if (!control.acceptedValues || filtered.hiddenPaths.has(control.path) ||
          !hasPath(effectiveValues, control.path)) continue;
      const controlValue = getPath(effectiveValues, control.path);
      if (!control.acceptedValues.some((item) => Object.is(item, controlValue))) {
        errors.push({
          path: control.path,
          code: "choice",
          message: "Choose one of the supported values for " + control.path + ".",
        });
      }
    }
    validateParameter(parameter, value, present, parameterVisible, filtered.hiddenPaths, errors);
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
): InvokeUiFunctionResult<Result> {
  const built = buildFunctionArguments(definition, values);
  if (!built.ok) return built;
  const value = Reflect.apply(fn, undefined, [...built.args]) as Result;
  return { ok: true, value, args: built.args };
}
