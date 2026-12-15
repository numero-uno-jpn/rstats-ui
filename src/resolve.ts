import { evaluateUiCondition } from "./conditions.js";
import { localizeUiControl } from "./i18n.js";
import type { UiTranslator } from "./i18n.js";
import type {
  ResolvedUiDefinition,
  UiControlMetadata,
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
  const controls = translator
    ? rawControls.map((control) => localizeUiControl(control, translator))
    : rawControls;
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
    returnType: overload.returnType,
    parameters: overload.parameters,
    controls,
    initialValues,
    ...(translator ? { locale: translator.locale } : {}),
  };
}

export function getVisibleUiControls(
  definition: ResolvedUiDefinition,
  values: Readonly<Record<string, unknown>> = {},
): readonly UiControlMetadata[] {
  return definition.controls.filter((control) =>
    !control.visibleWhen || evaluateUiCondition(control.visibleWhen, {
      overload: definition.overloadId,
      values,
      literals: definition.overloadIds,
      identifiers: definition.controls.map((item) => item.path),
    }));
}

export function isUiControlEnabled(
  definition: ResolvedUiDefinition,
  control: UiControlMetadata,
  values: Readonly<Record<string, unknown>> = {},
): boolean {
  return !control.enabledWhen || evaluateUiCondition(control.enabledWhen, {
    overload: definition.overloadId,
    values,
    literals: definition.overloadIds,
    identifiers: definition.controls.map((item) => item.path),
  });
}
