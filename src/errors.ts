import { createUiControlMessageId } from "./i18n.js";
import type { UiMessageParams, UiTranslator } from "./i18n.js";
import type { ResolvedUiDefinition, UiInputError } from "./types.js";

/**
 * Message IDs of the texts of the input errors (in locales/<locale>/renderer.json, every language). The placeholders:
 * {label} the control's label (translated by formatUiInputError), {path} the key of the form values, {interval} a
 * value range in interval notation ("[0, 1]", "(0, ∞)").
 */
export const UI_INPUT_ERROR_MESSAGES = {
  /** `required`: a required value is not given */
  required: "ui.error.required",
  /** `type`: the value does not match the TypeScript input shape */
  type: "ui.error.type",
  /** `type`: the value of a rest parameter is not an array */
  restType: "ui.error.type.rest",
  /** `choice`: not one of the accepted values */
  choice: "ui.error.choice",
  /** `range`: outside a verified range */
  range: "ui.error.range",
  /** `range`: not an integer, or outside the range, of an integer control with a range */
  integerRange: "ui.error.range.integer",
  /** `range`: not an integer, of an integer control without a range */
  integer: "ui.error.integer",
  /** `unknown-control`: a key that matches no control */
  unknownControl: "ui.error.unknown-control",
  /** `unknown-control`: `__proto__`, `constructor` or `prototype` in a key */
  reservedName: "ui.error.unknown-control.reserved",
  levelsInvalid: "ui.error.levels.invalid",
} as const;

/** The English texts (the same as locales/en/renderer.json): the fallback when a translator has none. */
const ENGLISH: Readonly<Record<string, string>> = {
  [UI_INPUT_ERROR_MESSAGES.required]: "{label} is required.",
  [UI_INPUT_ERROR_MESSAGES.type]: "The value of {label} is not of the expected type.",
  [UI_INPUT_ERROR_MESSAGES.restType]: "{label} must be a list of values.",
  [UI_INPUT_ERROR_MESSAGES.choice]: "Choose one of the listed values for {label}.",
  [UI_INPUT_ERROR_MESSAGES.range]: "{label} must be in {interval}.",
  [UI_INPUT_ERROR_MESSAGES.integerRange]: "{label} must be an integer in {interval}.",
  [UI_INPUT_ERROR_MESSAGES.integer]: "{label} must be an integer.",
  [UI_INPUT_ERROR_MESSAGES.unknownControl]: "{path} is not a setting of this form.",
  [UI_INPUT_ERROR_MESSAGES.reservedName]: "The name {path} is not accepted.",
  [UI_INPUT_ERROR_MESSAGES.levelsInvalid]: "{label} must list {expected} distinct, non-missing values from its input.",
};

const fill = (message: string, params: UiMessageParams): string =>
  message.replace(/\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g, (token, key: string) =>
    Object.hasOwn(params, key) ? String(params[key]) : token);

/**
 * An input error of the form values with the message ID and parameters for its text in each language: the label (the
 * control's label in the definition, or the path when the path is no control) and the label's message ID (the control's
 * own labelMessageId or the stable createUiControlMessageId), so that formatUiInputError can translate it.
 */
export function createUiInputError(
  definition: ResolvedUiDefinition,
  code: UiInputError["code"],
  path: string,
  message: string,
  messageId: string,
  params: UiMessageParams = {},
): UiInputError {
  const control = definition.controls.find((item) => item.path === path);
  let labelMessageId = control?.labelMessageId;
  if (control && !labelMessageId) {
    try {
      labelMessageId = createUiControlMessageId(definition.name, definition.overloadId, path, "label");
    } catch {
      // a definition without a name (hand-written): the label as it is
    }
  }
  return {
    path,
    code,
    message,
    messageId,
    params: { ...params, label: control?.label ?? path, path },
    ...(labelMessageId ? { labelMessageId } : {}),
  };
}

/**
 * The text of an input error for a person, in the translator's language: the message of `error.messageId` with the
 * control's translated label in place of the path. Without a translator, or when it has no text for the message (in
 * the locale or its fallbacks), the English text of this package; an error without a message ID (made by an
 * application) gives its `message`. The label is looked up by `error.labelMessageId`, else the label the error carries
 * (that of the definition it was built from), else the path.
 */
export function formatUiInputError(error: UiInputError, translator?: UiTranslator): string {
  if (!error.messageId) return error.message;
  const label = (error.labelMessageId ? translator?.translate(error.labelMessageId) : undefined) ??
    error.params?.label ?? error.path;
  const params: UiMessageParams = { ...error.params, path: error.params?.path ?? error.path, label };
  const translated = translator?.translate(error.messageId, params);
  if (translated !== undefined) return translated;
  if (error.messageId === UI_INPUT_ERROR_MESSAGES.levelsInvalid) {
    const locale = translator?.locale ?? "en";
    const language = locale === "zh" || locale.startsWith("zh-") ? "zh-Hans"
      : locale === "pt" || locale.startsWith("pt-") ? "pt-BR" : locale.split("-")[0]!;
    const messages: Readonly<Record<string, string>> = {
      en: "{label} must list {expected} distinct, non-missing values from its input.",
      ja: "{label} には、入力に含まれる欠測のない異なる値を {expected} 個並べてください。",
      "zh-Hans": "{label} 必须按要求列出输入中的不同非缺失值（{expected}）。",
      ko: "{label}에는 입력에 있는 서로 다른 결측값이 아닌 값을 {expected}개 나열해야 합니다.",
      es: "{label} debe enumerar {expected} valores distintos y no ausentes de su entrada.",
      de: "{label} muss {expected} verschiedene, nicht fehlende Werte aus der Eingabe aufführen.",
      fr: "{label} doit énumérer {expected} valeurs distinctes et non manquantes de son entrée.",
      "pt-BR": "{label} deve listar {expected} valores distintos e não ausentes da entrada.",
    };
    return fill(messages[locale] ?? messages[language] ?? messages.en!, params);
  }
  return Object.hasOwn(ENGLISH, error.messageId) ? fill(ENGLISH[error.messageId]!, params) : error.message;
}
