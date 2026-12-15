import type { UiChoiceMetadata, UiControlMetadata } from "./types.js";

export interface UiLocaleResource {
  readonly locale: string;
  readonly messages: Readonly<Record<string, string>>;
}

export interface UiLocalizationCatalog {
  readonly formatVersion: "1.0.0";
  readonly resources: readonly UiLocaleResource[];
  readonly requiredMessageIds?: readonly string[];
}


export type UiMessageField = "label" | "help" | "description";

function encodeMessageIdPart(value: string): string {
  return encodeURIComponent(value);
}

function validateMessageIdentity(functionId: string, overloadId: string, path: string): void {
  if (![functionId, overloadId, path].every((value) =>
    typeof value === "string" && value.trim().length > 0)) {
    throw new TypeError("functionId, overloadId, and path must be non-empty.");
  }
}

/** Creates a stable message ID for one control field, independent of translated text. */
export function createUiControlMessageId(
  functionId: string,
  overloadId: string,
  path: string,
  field: UiMessageField,
): string {
  validateMessageIdentity(functionId, overloadId, path);
  return ["rstats-ui", functionId, overloadId, path, field].map(encodeMessageIdPart).join(":");
}

/** Creates a stable, type-aware message ID for one option value's label or help. */
export function createUiChoiceMessageId(
  functionId: string,
  overloadId: string,
  path: string,
  value: string | number | boolean | null,
  field: "label" | "help",
): string {
  validateMessageIdentity(functionId, overloadId, path);
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new TypeError("Choice values used in message IDs must be finite numbers.");
  }
  const valueType = value === null ? "null" : typeof value;
  const identity = valueType + ":" + JSON.stringify(value);
  return ["rstats-ui", functionId, overloadId, path, "choice", identity, field]
    .map(encodeMessageIdPart).join(":");
}

export type UiMessageParams = Readonly<Record<string, string | number | boolean>>;

/** Applications can inject an ICU MessageFormat implementation without adding it to rStats.js core. */
export type UiMessageFormatter = (message: string, params?: UiMessageParams) => string;

export interface UiTranslator {
  readonly locale: string;
  translate(messageId: string, params?: UiMessageParams): string | undefined;
}

export interface CreateUiTranslatorOptions {
  readonly fallbackLocales?: readonly string[];
  readonly formatMessage?: UiMessageFormatter;
}

function canonicalLocale(locale: string): string {
  if (typeof locale !== "string" || locale.trim() === "") {
    throw new TypeError("A non-empty BCP 47 locale is required.");
  }
  try {
    const canonical = Intl.getCanonicalLocales(locale);
    if (canonical.length !== 1) throw new RangeError();
    return canonical[0]!;
  } catch {
    throw new RangeError("Invalid BCP 47 locale: " + locale);
  }
}

function defaultFormatMessage(message: string, params?: UiMessageParams): string {
  if (!params) return message;
  return message.replace(/\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g, (token, key: string) =>
    Object.hasOwn(params, key) ? String(params[key]) : token);
}

function localeChain(locale: string, fallbackLocales: readonly string[]): string[] {
  const result: string[] = [];
  const appendParents = (candidate: string): void => {
    const canonical = canonicalLocale(candidate);
    const parts = canonical.split("-");
    while (parts.length > 0) {
      const item = parts.join("-");
      if (!result.includes(item)) result.push(item);
      parts.pop();
    }
  };
  appendParents(locale);
  for (const fallback of fallbackLocales) appendParents(fallback);
  return result;
}

export function createUiTranslator(
  catalog: UiLocalizationCatalog,
  locale: string,
  options: CreateUiTranslatorOptions = {},
): UiTranslator {
  if (catalog.formatVersion !== "1.0.0" || !Array.isArray(catalog.resources)) {
    throw new TypeError("Unsupported UI localization catalog format.");
  }
  const requestedLocale = canonicalLocale(locale);
  const fallbackLocales = options.fallbackLocales ?? ["en"];
  const resources = new Map<string, Readonly<Record<string, string>>>();
  for (const resource of catalog.resources) {
    const key = canonicalLocale(resource.locale);
    if (resources.has(key)) throw new TypeError("Duplicate locale resource: " + key);
    if (!resource.messages || typeof resource.messages !== "object" || Array.isArray(resource.messages)) {
      throw new TypeError("Messages for " + key + " must be an object.");
    }
    for (const [messageId, message] of Object.entries(resource.messages)) {
      if (!messageId.trim() || typeof message !== "string") {
        throw new TypeError("Invalid translation entry in locale " + key + ".");
      }
    }
    resources.set(key, resource.messages);
  }
  const chain = localeChain(requestedLocale, fallbackLocales);
  const formatter = options.formatMessage ?? defaultFormatMessage;
  return {
    locale: requestedLocale,
    translate(messageId, params) {
      if (!messageId.trim()) throw new TypeError("messageId must not be empty.");
      for (const candidate of chain) {
        const message = resources.get(candidate)?.[messageId];
        if (message !== undefined) return formatter(message, params);
      }
      return undefined;
    },
  };
}

export function localizeUiControl(
  control: UiControlMetadata,
  translator: UiTranslator,
): UiControlMetadata {
  const label = control.labelMessageId
    ? translator.translate(control.labelMessageId) ?? control.label
    : control.label;
  const help = control.helpMessageId
    ? translator.translate(control.helpMessageId) ?? control.help
    : control.help;
  const choices: readonly UiChoiceMetadata[] | undefined = control.choices?.map((choice) => ({
    ...choice,
    label: choice.labelMessageId
      ? translator.translate(choice.labelMessageId) ?? choice.label ?? String(choice.value)
      : choice.label ?? String(choice.value),
    help: choice.helpMessageId
      ? translator.translate(choice.helpMessageId) ?? choice.help ?? ""
      : choice.help ?? "",
  }));
  return {
    ...control,
    label,
    help,
    ...(choices ? { choices } : {}),
  };
}

export interface UiLocalizationValidationIssue {
  readonly code: "locale" | "duplicate-locale" | "message" | "placeholder-mismatch" | "missing-reference" | "unused-message";
  readonly locale?: string;
  readonly messageId?: string;
  readonly message: string;
}

function placeholders(message: string): string[] {
  return [...message.matchAll(/\{\s*([A-Za-z_][A-Za-z0-9_.-]*)\s*(?:,|\})/g)]
    .map((match) => match[1]!)
    .filter((value, index, values) => values.indexOf(value) === index)
    .sort();
}

/** Checks locale tags, duplicate locales, message values, and named placeholder parity. */
export function validateUiLocalizationCatalog(
  catalog: UiLocalizationCatalog,
): readonly UiLocalizationValidationIssue[] {
  const issues: UiLocalizationValidationIssue[] = [];
  if (catalog.formatVersion !== "1.0.0" || !Array.isArray(catalog.resources)) {
    return [{ code: "message", message: "Unsupported UI localization catalog format." }];
  }
  const seen = new Set<string>();
  const referencePlaceholders = new Map<string, string[]>();
  for (const resource of catalog.resources) {
    let locale: string;
    try {
      locale = canonicalLocale(resource.locale);
    } catch (error) {
      issues.push({ code: "locale", locale: resource.locale, message: String(error) });
      continue;
    }
    if (seen.has(locale)) {
      issues.push({ code: "duplicate-locale", locale, message: "Duplicate locale resource: " + locale });
      continue;
    }
    seen.add(locale);
    if (!resource.messages || typeof resource.messages !== "object" || Array.isArray(resource.messages)) {
      issues.push({ code: "message", locale, message: "Messages must be an object." });
      continue;
    }
    for (const [messageId, message] of Object.entries(resource.messages)) {
      if (!messageId.trim() || typeof message !== "string") {
        issues.push({ code: "message", locale, messageId, message: "Message IDs must be non-empty and values must be strings." });
        continue;
      }
      const found = placeholders(message);
      const previous = referencePlaceholders.get(messageId);
      if (!previous) referencePlaceholders.set(messageId, found);
      else if (previous.join("\0") !== found.join("\0")) {
        issues.push({
          code: "placeholder-mismatch",
          locale,
          messageId,
          message: "Named placeholders differ between locale resources for " + messageId + ".",
        });
      }
    }
  }
  return issues;
}


/** Checks whether referenced messages exist and whether locale resources contain orphaned entries. */
export function validateUiLocalizationReferences(
  messageIds: readonly string[],
  catalog: UiLocalizationCatalog,
): readonly UiLocalizationValidationIssue[] {
  const issues: UiLocalizationValidationIssue[] = [];
  const referenced = new Set(messageIds);
  for (const resource of catalog.resources) {
    for (const messageId of referenced) {
      if (!Object.hasOwn(resource.messages, messageId)) {
        issues.push({
          code: "missing-reference",
          locale: resource.locale,
          messageId,
          message: "Missing translation for referenced message " + messageId + " in " + resource.locale + ".",
        });
      }
    }
    for (const messageId of Object.keys(resource.messages)) {
      if (!referenced.has(messageId)) {
        issues.push({
          code: "unused-message",
          locale: resource.locale,
          messageId,
          message: "Unreferenced translation message " + messageId + " in " + resource.locale + ".",
        });
      }
    }
  }
  return issues;
}

export function getUiLocalizationCoverage(
  messageIds: readonly string[],
  catalog: UiLocalizationCatalog,
): Readonly<Record<string, { translated: number; missing: number }>> {
  const uniqueIds = [...new Set(messageIds)];
  const result: Record<string, { translated: number; missing: number }> = {};
  for (const resource of catalog.resources) {
    const translated = uniqueIds.filter((id) => Object.hasOwn(resource.messages, id)).length;
    result[resource.locale] = { translated, missing: uniqueIds.length - translated };
  }
  return result;
}
