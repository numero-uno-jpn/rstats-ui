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

/**
 * Escapes the characters that separate the parts of a message ID: "%" and ":" always, "=" in the parts before a
 * choice's value. No public function name, overload ID or control path of rStats.js has any of them, so the IDs stay
 * readable; the escape only keeps any input unambiguous.
 */
function escapeMessageIdPart(value: string, characters: RegExp): string {
  return value.replace(characters, (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase());
}
const NAME_PART = /[%:=]/g;
const VALUE_PART = /[%:]/g;

function messageIdPrefix(functionName: string, overloadId: string, path: string): string {
  if (![functionName, overloadId, path].every((value) =>
    typeof value === "string" && value.trim().length > 0)) {
    throw new TypeError("functionName, overloadId, and path must be non-empty.");
  }
  return [functionName, overloadId, path].map((part) => escapeMessageIdPart(part, NAME_PART)).join(":");
}

/**
 * The stable message ID of one field of a control: `<function name>:<overload ID>:<control path>:<field>`, such as
 * `balTab:sig-01:covariates:help`. The function name is the public name (unique in rStats.js; `anova` and `Anova`
 * differ by case only).
 */
export function createUiControlMessageId(
  functionName: string,
  overloadId: string,
  path: string,
  field: UiMessageField,
): string {
  return messageIdPrefix(functionName, overloadId, path) + ":" + field;
}

/**
 * The stable, type-aware message ID of an option value's label or help: the control's path, "=" and the value as JSON,
 * such as `pAdjust:sig-01:method="holm":help` (a number is `=1`, so the string "1" and the number 1 differ).
 */
export function createUiChoiceMessageId(
  functionName: string,
  overloadId: string,
  path: string,
  value: string | number | boolean | null,
  field: "label" | "help",
): string {
  const prefix = messageIdPrefix(functionName, overloadId, path);
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new TypeError("Choice values used in message IDs must be finite numbers.");
  }
  return prefix + "=" + escapeMessageIdPart(JSON.stringify(value), VALUE_PART) + ":" + field;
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

/** Uses the package's half-width punctuation convention for Simplified Chinese, without touching code spans. */
function normalizeZhHansPunctuation(message: string): string {
  return message.replace(/`[^`]*`|[（）：]/g, (part) => {
    if (part.startsWith("`")) return part;
    return part === "（" ? "(" : part === "）" ? ")" : ":";
  });
}

function defaultFormatMessage(message: string, params?: UiMessageParams): string {
  if (!params) return message;
  return message.replace(/\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g, (token, key: string) =>
    Object.hasOwn(params, key) ? String(params[key]) : token);
}

/**
 * The locales to look in, in order: the requested one and its parents ("pt-BR", "pt"), then the language with its
 * likely script and region (Intl.Locale.maximize: "zh-CN" finds "zh-Hans", "pt" finds "pt-BR"), then the fallbacks
 * and their parents.
 */
function localeChain(locale: string, fallbackLocales: readonly string[]): string[] {
  const result: string[] = [];
  const add = (item: string): void => {
    if (!result.includes(item)) result.push(item);
  };
  const appendParents = (candidate: string): void => {
    const parts = canonicalLocale(candidate).split("-");
    while (parts.length > 0) {
      add(parts.join("-"));
      parts.pop();
    }
  };
  appendParents(locale);
  try {
    const { language, script, region } = new Intl.Locale(canonicalLocale(locale)).maximize();
    if (script) add(language + "-" + script);
    if (region) add(language + "-" + region);
  } catch {
    // an engine without likely subtags: the parents and fallbacks only
  }
  for (const fallback of fallbackLocales) appendParents(fallback);
  return result;
}

/**
 * A catalog of locale resources: files of this package's locales/<locale>/<area>.json (each a resource; load the areas
 * the application shows and renderer.json) and resources of the application, such as its own texts or another
 * language. A later resource of the same locale adds to and overrides an earlier one.
 */
export function createUiLocalizationCatalog(
  ...resources: readonly UiLocaleResource[]
): UiLocalizationCatalog {
  const merged = new Map<string, Record<string, string>>();
  for (const resource of resources) {
    const locale = canonicalLocale(resource.locale);
    merged.set(locale, { ...(merged.get(locale) ?? {}), ...resource.messages });
  }
  return {
    formatVersion: "1.0.0",
    resources: [...merged].map(([locale, messages]) => ({ locale, messages })),
  };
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
        // own messages only: "constructor", "toString" ... are messages the resource does not have
        const messages = resources.get(candidate);
        if (messages && Object.hasOwn(messages, messageId)) {
          const message = candidate === "zh-Hans"
            ? normalizeZhHansPunctuation(messages[messageId]!)
            : messages[messageId]!;
          return formatter(message, params);
        }
      }
      return undefined;
    },
  };
}

/** The function (its public name) and overload of a control, for the message IDs of the package's locale files. */
export interface UiMessageScope {
  readonly functionName: string;
  readonly overloadId: string;
}

/**
 * The control with its label, help and choice texts in the translator's language. The message IDs are the control's
 * own (labelMessageId ...) or, with `scope`, the stable IDs of createUiControlMessageId / createUiChoiceMessageId (the
 * keys of locales/<locale>/<area>.json). A message the translator does not have (in the locale or its fallbacks)
 * keeps the metadata's English text.
 */
export function localizeUiControl(
  control: UiControlMetadata,
  translator: UiTranslator,
  scope?: UiMessageScope,
): UiControlMetadata {
  const controlId = (field: "label" | "help"): string | undefined =>
    (field === "label" ? control.labelMessageId : control.helpMessageId) ??
    (scope ? createUiControlMessageId(scope.functionName, scope.overloadId, control.path, field) : undefined);
  const choiceId = (choice: UiChoiceMetadata, field: "label" | "help"): string | undefined => {
    const own = field === "label" ? choice.labelMessageId : choice.helpMessageId;
    if (own) return own;
    if (!scope || (typeof choice.value === "number" && !Number.isFinite(choice.value))) return undefined;
    return createUiChoiceMessageId(scope.functionName, scope.overloadId, control.path, choice.value, field);
  };
  const translated = (id: string | undefined): string | undefined => (id ? translator.translate(id) : undefined);
  const label = translated(controlId("label")) ?? control.label;
  const help = translated(controlId("help")) ?? control.help;
  const choices: readonly UiChoiceMetadata[] | undefined = control.choices?.map((choice) => ({
    ...choice,
    label: translated(choiceId(choice, "label")) ?? choice.label ?? String(choice.value),
    help: translated(choiceId(choice, "help")) ?? choice.help ?? "",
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
