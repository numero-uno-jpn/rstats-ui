import { formatUiInputError } from "./errors.js";
import { defaultBinaryLevels, distinctLevelValues, levelValueKey } from "./levels.js";
import { getVisibleUiControls, isUiControlEnabled } from "./resolve.js";
import type { ResolvedUiDefinition, UiControlMetadata, UiEvaluationContext, UiInputError, UiLevelListMetadata, UiScalar } from "./types.js";
import type { UiTranslator } from "./i18n.js";
import { splitUiInlineCode, uiPlainText } from "./text.js";

export interface UiWidgetAdapterContext {
  readonly document: Document;
  readonly control: UiControlMetadata;
  readonly value: unknown;
  readonly formValues?: Readonly<Record<string, unknown>>;
  readonly disabled: boolean;
  readonly onChange: (value: unknown) => void;
}

export type UiWidgetAdapter = (context: UiWidgetAdapterContext) => HTMLElement;

export interface UiDomRendererOptions {
  readonly values?: Readonly<Record<string, unknown>>;
  readonly onChange: (path: string, value: unknown) => void;
  readonly adapters?: Readonly<Record<string, UiWidgetAdapter>>;
  readonly document?: Document;
  readonly className?: string;
  readonly translator?: UiTranslator;
  /** Facts for the conditions of the metadata, such as the fitClass of the selected fitted model. */
  readonly context?: UiEvaluationContext;
  /**
   * The start of the element IDs (each control's is the prefix and its encoded path). Without it, each rendered form
   * gets a prefix of its own (rstats-ui-<n>-), so two forms on one page never share an ID.
   */
  readonly idPrefix?: string;
  /**
   * Input errors to show (those of buildFunctionArguments or invokeUiFunction), each as formatUiInputError gives it in
   * the translator's language: under its control (`small.rstats-ui-error`, the input `aria-invalid` and described by
   * it), or, when its path is no visible control, in a list at the top of the form (`div.rstats-ui-errors`).
   */
  readonly errors?: readonly UiInputError[];
}

/** The number of forms rendered (the default ID prefix of each). */
let renderedForms = 0;

/** Message IDs of the renderer's own texts (in locales/en.json and locales/ja.json); {widget} is the widget name. */
export const UI_RENDERER_MESSAGES = {
  selectPlaceholder: "ui.select.placeholder",
  adapterRequired: "ui.adapter.required",
  invalidInput: "ui.input.invalid",
  unsupportedWidget: "ui.widget.unsupported",
  levelFirst: "ui.levels.first",
  levelSecond: "ui.levels.second",
  levelChoose: "ui.levels.choose",
  levelMoveUp: "ui.levels.move-up",
  levelMoveDown: "ui.levels.move-down",
} as const;
const RENDERER_DEFAULTS: Readonly<Record<string, string>> = {
  [UI_RENDERER_MESSAGES.selectPlaceholder]: "Choose...",
  [UI_RENDERER_MESSAGES.adapterRequired]: "This input needs an application adapter for the {widget} widget.",
  [UI_RENDERER_MESSAGES.invalidInput]: "Check the format of the input.",
  [UI_RENDERER_MESSAGES.unsupportedWidget]: "Unsupported widget: {widget}",
};
const LEVEL_PICKER_DEFAULTS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: { [UI_RENDERER_MESSAGES.levelFirst]: "0 / first", [UI_RENDERER_MESSAGES.levelSecond]: "1 / second",
    [UI_RENDERER_MESSAGES.levelChoose]: "Choose a value...", [UI_RENDERER_MESSAGES.levelMoveUp]: "Move up",
    [UI_RENDERER_MESSAGES.levelMoveDown]: "Move down" },
  ja: { [UI_RENDERER_MESSAGES.levelFirst]: "0 とする値", [UI_RENDERER_MESSAGES.levelSecond]: "1 とする値",
    [UI_RENDERER_MESSAGES.levelChoose]: "値を選択…", [UI_RENDERER_MESSAGES.levelMoveUp]: "上へ",
    [UI_RENDERER_MESSAGES.levelMoveDown]: "下へ" },
  "zh-Hans": { [UI_RENDERER_MESSAGES.levelFirst]: "作为 0 的值", [UI_RENDERER_MESSAGES.levelSecond]: "作为 1 的值",
    [UI_RENDERER_MESSAGES.levelChoose]: "选择一个值…", [UI_RENDERER_MESSAGES.levelMoveUp]: "上移",
    [UI_RENDERER_MESSAGES.levelMoveDown]: "下移" },
  ko: { [UI_RENDERER_MESSAGES.levelFirst]: "0으로 지정할 값", [UI_RENDERER_MESSAGES.levelSecond]: "1로 지정할 값",
    [UI_RENDERER_MESSAGES.levelChoose]: "값 선택…", [UI_RENDERER_MESSAGES.levelMoveUp]: "위로",
    [UI_RENDERER_MESSAGES.levelMoveDown]: "아래로" },
  es: { [UI_RENDERER_MESSAGES.levelFirst]: "Valor para 0", [UI_RENDERER_MESSAGES.levelSecond]: "Valor para 1",
    [UI_RENDERER_MESSAGES.levelChoose]: "Elija un valor…", [UI_RENDERER_MESSAGES.levelMoveUp]: "Subir",
    [UI_RENDERER_MESSAGES.levelMoveDown]: "Bajar" },
  de: { [UI_RENDERER_MESSAGES.levelFirst]: "Wert für 0", [UI_RENDERER_MESSAGES.levelSecond]: "Wert für 1",
    [UI_RENDERER_MESSAGES.levelChoose]: "Wert auswählen…", [UI_RENDERER_MESSAGES.levelMoveUp]: "Nach oben",
    [UI_RENDERER_MESSAGES.levelMoveDown]: "Nach unten" },
  fr: { [UI_RENDERER_MESSAGES.levelFirst]: "Valeur pour 0", [UI_RENDERER_MESSAGES.levelSecond]: "Valeur pour 1",
    [UI_RENDERER_MESSAGES.levelChoose]: "Choisir une valeur…", [UI_RENDERER_MESSAGES.levelMoveUp]: "Monter",
    [UI_RENDERER_MESSAGES.levelMoveDown]: "Descendre" },
  "pt-BR": { [UI_RENDERER_MESSAGES.levelFirst]: "Valor para 0", [UI_RENDERER_MESSAGES.levelSecond]: "Valor para 1",
    [UI_RENDERER_MESSAGES.levelChoose]: "Escolha um valor…", [UI_RENDERER_MESSAGES.levelMoveUp]: "Mover para cima",
    [UI_RENDERER_MESSAGES.levelMoveDown]: "Mover para baixo" },
};
function levelPickerText(translator: UiTranslator | undefined, id: string): string {
  const translated = translator?.translate(id);
  if (translated !== undefined) return translated;
  const locale = translator?.locale ?? "en";
  const key = locale === "zh" || locale.startsWith("zh-") ? "zh-Hans"
    : locale === "pt" || locale.startsWith("pt-") ? "pt-BR"
    : locale.split("-")[0]!;
  return LEVEL_PICKER_DEFAULTS[key]?.[id] ?? LEVEL_PICKER_DEFAULTS.en![id]!;
}

function rendererText(translator: UiTranslator | undefined, id: string, params?: Readonly<Record<string, string>>): string {
  const text = translator?.translate(id, params);
  if (text !== undefined) return text;
  return (RENDERER_DEFAULTS[id] ?? id).replace(/\{([A-Za-z_]+)\}/g, (token, key: string) => params?.[key] ?? token);
}

/** Fills an element with a help text: plain text as text nodes, inline code (`...`) as <code> elements; text only. */
function appendInlineText(document: Document, element: HTMLElement, text: string): void {
  for (const segment of splitUiInlineCode(text)) {
    if (!segment.code) {
      element.append(document.createTextNode(segment.text));
      continue;
    }
    const code = document.createElement("code");
    code.textContent = segment.text;
    element.append(code);
  }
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

// widgets whose text is read back as JSON (parseTextareaValue): an array or object is shown as JSON, so that it reads back
const JSON_WIDGETS = new Set(["array-input", "tuple-input", "object-editor", "advanced-object", "union-input",
  "composite-input", "unknown"]);

const isRow = (item: unknown): boolean => Array.isArray(item) || (ArrayBuffer.isView(item) && !(item instanceof DataView));

function displayValue(value: unknown, widget?: string): string {
  if (value === undefined || value === null) return "";
  // a matrix of a vector-or-matrix input: one row per line (parseVectorOrMatrix reads it back)
  if (widget === "vector-or-matrix-input" && Array.isArray(value) && value.length > 0 && value.every(isRow)) {
    return value.map((row) => Array.from(row as ArrayLike<unknown>).join(", ")).join("\n");
  }
  if (widget && JSON_WIDGETS.has(widget) && typeof value === "object") {
    return JSON.stringify(ArrayBuffer.isView(value) ? Array.from(value as unknown as ArrayLike<unknown>) : value);
  }
  if (Array.isArray(value) || ArrayBuffer.isView(value)) return Array.from(value as unknown as ArrayLike<unknown>).join(", ");
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

/**
 * The text of a vector-or-matrix input: a JSON array (a vector, or an array of rows), or numbers separated by commas or
 * white space, one row per line for a matrix (a single line is a vector). Empty text clears the control (undefined).
 * Anything else, or rows of different lengths, throws (an input error shown at the control).
 */
function parseVectorOrMatrix(source: string): unknown {
  const trimmed = source.trim();
  if (trimmed === "") return undefined;
  const number = (token: string): number => {
    const value = Number(token);
    if (Number.isNaN(value) && token !== "NaN") throw new SyntaxError("Not a number: " + token);
    return value;
  };
  const value: unknown = trimmed.startsWith("[")
    ? JSON.parse(trimmed)
    : (() => {
        const rows = trimmed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
          .map((line) => line.split(/[\s,]+/).filter(Boolean).map(number));
        return rows.length === 1 ? rows[0] : rows;
      })();
  const numbers = (item: unknown): boolean => Array.isArray(item) && item.every((entry) => typeof entry === "number");
  if (numbers(value)) return value;
  if (Array.isArray(value) && value.length > 0 && value.every(numbers) &&
      value.every((row: unknown[]) => row.length === (value[0] as unknown[]).length && row.length > 0)) return value;
  throw new SyntaxError("A vector or a matrix (rows of the same length) of numbers is expected.");
}

/** Numbers separated by commas or white space; NaN and NA are missing values, any other text throws. */
function parseNumberList(source: string): number[] {
  return source.split(/[\s,]+/).filter(Boolean).map((token) => {
    const value = Number(token);
    if (Number.isNaN(value) && token !== "NaN" && token !== "NA") throw new SyntaxError("Not a number: " + token);
    return value;
  });
}

function parseTextareaValue(control: UiControlMetadata, source: string): unknown {
  const { widget } = control;
  if (widget === "vector-or-matrix-input") return parseVectorOrMatrix(source);
  if (widget === "numeric-vector-input") {
    const trimmed = source.trim();
    if (trimmed.startsWith("[")) return JSON.parse(trimmed) as unknown;
    // an optional list that is cleared is not given
    if (trimmed === "") return control.required ? [] : undefined;
    return parseNumberList(trimmed);
  }
  if (widget === "union-input" && control.valueKind === "number-or-numbers") {
    // one number is the number, several are the list ("5" and "0, 5, 10" of cut's breaks)
    const trimmed = source.trim();
    if (trimmed === "") return undefined;
    if (trimmed.startsWith("[")) return JSON.parse(trimmed) as unknown;
    const numbers = parseNumberList(trimmed);
    return numbers.length === 1 ? numbers[0] : numbers;
  }
  if (widget === "array-input" || widget === "tuple-input") {
    return JSON.parse(source) as unknown;
  }
  if (widget === "union-input") {
    // JSON for a number, an array or an object; text that is not JSON is a string (a union such as
    // `string | readonly string[]` takes "g" as typed)
    const trimmed = source.trim();
    if (trimmed === "") return undefined;
    try {
      return JSON.parse(trimmed) as unknown;
    } catch {
      return trimmed;
    }
  }
  if (widget === "object-editor" || widget === "advanced-object" ||
      widget === "composite-input" || widget === "unknown") {
    return JSON.parse(source) as unknown;
  }
  return source;
}

function parentGroup(path: string, groups: ReadonlyMap<string, HTMLFieldSetElement>): HTMLFieldSetElement | null {
  const parts = path.split(".");
  while (parts.length > 1) {
    parts.pop();
    const group = groups.get(parts.join("."));
    if (group) return group;
  }
  return null;
}

function readValuePath(values: Readonly<Record<string, unknown>>, path: string): unknown {
  if (Object.hasOwn(values, path)) return values[path];
  let current: unknown = values;
  for (const part of path.split(".")) {
    if (current === null || typeof current !== "object" || !Object.hasOwn(current, part)) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}
function createLevelListEditor(document: Document, control: UiControlMetadata, value: unknown, disabled: boolean,
  onChange: (value: unknown) => void, formValues: Readonly<Record<string, unknown>>, translator?: UiTranslator): HTMLElement {
  const root = document.createElement("div"); root.className = "rstats-ui-level-list";
  const configs: readonly UiLevelListMetadata[] = control.levelLists ?? [];
  let latestValue: unknown = value;
  const update = (key: string | undefined, next: readonly UiScalar[] | undefined): void => {
    if (key === undefined) { latestValue = next; onChange(next); return; }
    const record: Record<string, unknown> = latestValue !== null && typeof latestValue === "object" && !Array.isArray(latestValue)
      ? { ...(latestValue as Record<string, unknown>) } : {};
    if (next === undefined) delete record[key]; else record[key] = [...next];
    latestValue = record;
    onChange(record);
  };
  for (const config of configs) {
    const candidates = config.valuesFrom ? distinctLevelValues(readValuePath(formValues, config.valuesFrom)) : [];
    const current = config.key === undefined ? latestValue :
      latestValue !== null && typeof latestValue === "object" && !Array.isArray(latestValue)
        ? (latestValue as Record<string, unknown>)[config.key] : undefined;
    const section = document.createElement("fieldset"), legend = document.createElement("legend");
    legend.textContent = config.key ?? control.label; section.append(legend);
    if (config.meaning === "binary") {
      const defaults = Array.isArray(current) ? current : defaultBinaryLevels(candidates);
      const selected = [defaults?.[0], defaults?.[1]], selects: HTMLSelectElement[] = [];
      for (let slot = 0; slot < 2; slot++) {
        const label = document.createElement("label"), select = document.createElement("select");
        label.textContent = levelPickerText(translator, slot === 0 ? UI_RENDERER_MESSAGES.levelFirst : UI_RENDERER_MESSAGES.levelSecond);
        select.disabled = disabled;
        const empty = document.createElement("option"); empty.value = ""; empty.textContent = levelPickerText(translator, UI_RENDERER_MESSAGES.levelChoose); select.append(empty);
        candidates.forEach((candidate, index) => {
          const option = document.createElement("option"); option.value = String(index); option.textContent = String(candidate);
          option.selected = levelValueKey(candidate) === levelValueKey(selected[slot]); select.append(option);
        });
        selects.push(select); label.append(select); section.append(label);
      }
      if (!Array.isArray(current) && defaults) update(config.key, defaults);
      const changed = (): void => {
        if (selects.some((select) => select.value === "")) { update(config.key, undefined); return; }
        const first = candidates[Number(selects[0]!.value)]!, second = candidates[Number(selects[1]!.value)]!;
        update(config.key, levelValueKey(first) === levelValueKey(second) ? undefined : [first, second]);
      };
      selects.forEach((select) => select.addEventListener("change", changed));
    } else {
      const ordered: UiScalar[] = Array.isArray(current) ? [...current] as UiScalar[] : [...candidates];
      const list = document.createElement("ol");
      const render = (): void => {
        list.replaceChildren();
        ordered.forEach((item, index) => {
          const li = document.createElement("li"), label = document.createElement("span");
          label.textContent = String(item); li.append(label);
          for (const [messageId, delta] of [[UI_RENDERER_MESSAGES.levelMoveUp, -1], [UI_RENDERER_MESSAGES.levelMoveDown, 1]] as const) {
            const button = document.createElement("button"); button.type = "button"; button.textContent = levelPickerText(translator, messageId);
            button.disabled = disabled || index + delta < 0 || index + delta >= ordered.length;
            button.addEventListener("click", () => {
              const target = index + delta, moved = ordered.splice(index, 1)[0]!;
              ordered.splice(target, 0, moved); update(config.key, ordered); render();
            });
            li.append(button);
          }
          list.append(li);
        });
      };
      render(); section.append(list);
      if (!Array.isArray(current) && candidates.length) update(config.key, ordered);
    }
    root.append(section);
  }
  return root;
}

function createWidget(
  document: Document,
  control: UiControlMetadata,
  value: unknown,
  disabled: boolean,
  adapters: Readonly<Record<string, UiWidgetAdapter>>,
  onChange: (value: unknown) => void,
  translator?: UiTranslator,
  formValues: Readonly<Record<string, unknown>> = {},
): HTMLElement {
  const adapter = adapters[control.widget];
  if (adapter) return adapter({ document, control, value, formValues, disabled, onChange });
  if (control.levelLists?.length && control.levelLists.every((config) => Boolean(config.valuesFrom))) {
    return createLevelListEditor(document, control, value, disabled, onChange, formValues, translator);
  }

  if (control.requiresAdapter) {
    const placeholder = document.createElement("textarea");
    placeholder.value = displayValue(value);
    placeholder.disabled = true;
    placeholder.rows = 3;
    placeholder.placeholder = rendererText(translator, UI_RENDERER_MESSAGES.adapterRequired, { widget: control.widget });
    return placeholder;
  }

  if (control.widget === "checkbox") {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = value === true;
    input.disabled = disabled;
    input.addEventListener("change", () => onChange(input.checked));
    return input;
  }

  if (control.widget === "number-input" || control.widget === "integer-input") {
    const input = document.createElement("input");
    input.type = "number";
    input.step = control.widget === "integer-input" || control.integer ? "1" : "any";
    // the contract's range as a hint of the browser (enforced by buildFunctionArguments when verified)
    if (control.min !== undefined && !control.exclusiveMin) input.min = String(control.min);
    if (control.max !== undefined && !control.exclusiveMax) input.max = String(control.max);
    input.value = value === undefined || value === null ? "" : String(value);
    input.disabled = disabled;
    input.addEventListener("input", () => onChange(input.value === "" ? undefined : input.valueAsNumber));
    return input;
  }

  // named values and others: a text input that suggests the names (its datalist is added with the field)
  if (offersChoices(control)) {
    const input = document.createElement("input");
    input.type = "text";
    input.value = displayValue(value, control.widget);
    input.disabled = disabled;
    input.setAttribute("list", "");
    input.addEventListener("change", () => {
      onChange(control.widget === "text-input" ? (input.value === "" ? undefined : input.value)
        : parseTextareaValue(control, input.value));
    });
    return input;
  }

  if (control.widget === "text-input") {
    const input = document.createElement("input");
    input.type = "text";
    input.value = displayValue(value);
    input.disabled = disabled;
    input.addEventListener("input", () => onChange(input.value));
    return input;
  }

  if (control.widget === "select") {
    const select = document.createElement("select");
    select.disabled = disabled;
    const choices = control.choices?.map((choice) => choice.value) ?? control.acceptedValues ?? control.options ?? [];
    const choiceByValue = new Map((control.choices ?? []).map((choice) => [JSON.stringify(choice.value), choice]));
    const empty = document.createElement("option");
    empty.value = "";
    empty.textContent = rendererText(translator, UI_RENDERER_MESSAGES.selectPlaceholder);
    select.append(empty);
    for (const choice of choices) {
      const option = document.createElement("option");
      option.value = JSON.stringify(choice) ?? "";
      const descriptor = choiceByValue.get(JSON.stringify(choice));
      option.textContent = descriptor?.label ?? String(choice);
      if (descriptor?.help) option.title = uiPlainText(descriptor.help);
      option.selected = Object.is(choice, value);
      select.append(option);
    }
    select.addEventListener("change", () => {
      if (select.value === "") onChange(undefined);
      else onChange(JSON.parse(select.value) as unknown);
    });
    return select;
  }

  if (control.widget === "data-frame-picker" || control.widget === "matrix-picker" ||
      control.widget === "vector-or-matrix-input" || control.widget === "vector-or-matrix-picker" ||
      control.widget === "formula-editor" || control.widget === "formula-input" ||
      control.widget === "numeric-vector-input" || control.widget === "array-input" ||
      control.widget === "tuple-input" || control.widget === "object-editor" ||
      control.widget === "advanced-object" || control.widget === "union-input" ||
      control.widget === "composite-input" || control.widget === "unknown") {
    const textarea = document.createElement("textarea");
    textarea.value = displayValue(value, control.widget);
    textarea.disabled = disabled;
    textarea.rows = control.widget.includes("object") || control.widget === "vector-or-matrix-input" ? 5 : 3;
    textarea.addEventListener("change", () => {
      try {
        onChange(parseTextareaValue(control, textarea.value));
        textarea.setCustomValidity("");
      } catch {
        textarea.setCustomValidity(rendererText(translator, UI_RENDERER_MESSAGES.invalidInput));
        textarea.reportValidity();
      }
    });
    return textarea;
  }

  const fallback = document.createElement("input");
  fallback.type = "text";
  fallback.value = displayValue(value);
  fallback.disabled = true;
  fallback.placeholder = rendererText(translator, UI_RENDERER_MESSAGES.unsupportedWidget, { widget: control.widget });
  return fallback;
}

/** A control whose choices are suggestions: the function takes other values too. */
const offersChoices = (control: UiControlMetadata): boolean => control.choicesOpen === true &&
  (control.choices?.length ?? 0) > 0 && (control.widget === "union-input" || control.widget === "text-input");

export function renderUiForm(
  definition: ResolvedUiDefinition,
  options: UiDomRendererOptions,
): HTMLFormElement {
  const document = options.document ?? globalThis.document;
  if (!document) throw new Error("renderUiForm requires a browser Document.");
  const idPrefix = options.idPrefix ?? "rstats-ui-" + ++renderedForms + "-";
  const values = options.values ?? definition.initialValues;
  const context = options.context ?? {};
  const visible = new Set(getVisibleUiControls(definition, values, context).map((control) => control.path));
  const form = document.createElement("form");
  form.className = options.className ?? "rstats-ui-form";
  form.addEventListener("submit", (event) => event.preventDefault());
  const groups = new Map<string, HTMLFieldSetElement>();
  const errors = options.errors ?? [];
  const shownErrors = new Set<UiInputError>();
  const groupPaths = new Set(definition.controls
    .filter((control) => control.widget === "group")
    .map((control) => control.path));

  // Create every group before appending controls. Metadata order is a display
  // order, not a parent-before-child guarantee; nested controls may sort before
  // their group when their property order is derived independently.
  for (const control of definition.controls) {
    if (control.widget !== "group") continue;
    let isVisible = visible.has(control.path);
    const pathParts = control.path.split(".");
    while (isVisible && pathParts.length > 1) {
      pathParts.pop();
      const parentPath = pathParts.join(".");
      if (groupPaths.has(parentPath) && !visible.has(parentPath)) isVisible = false;
    }
    const fieldset = document.createElement("fieldset");
    fieldset.hidden = !isVisible;
    fieldset.disabled = !isVisible || !isUiControlEnabled(definition, control, values, context);
    const legend = document.createElement("legend");
    legend.textContent = control.label;
    fieldset.append(legend);
    groups.set(control.path, fieldset);
  }

  for (const control of definition.controls) {
    let isVisible = visible.has(control.path);
    const pathParts = control.path.split(".");
    while (isVisible && pathParts.length > 1) {
      pathParts.pop();
      const parentPath = pathParts.join(".");
      if (groupPaths.has(parentPath) && !visible.has(parentPath)) isVisible = false;
    }
    const disabled = !isVisible || !isUiControlEnabled(definition, control, values, context);
    if (control.widget === "group") {
      const fieldset = groups.get(control.path)!;
      const parent = parentGroup(control.path, groups);
      (parent ?? form).append(fieldset);
      continue;
    }

    const field = document.createElement("div");
    field.className = "rstats-ui-field";
    field.hidden = !isVisible;
    field.dataset.path = control.path;
    const id = idPrefix + encodeURIComponent(control.path);
    const label = document.createElement("label");
    label.id = id + "-label";
    label.htmlFor = id;
    label.textContent = control.label;
    if (control.help) label.title = uiPlainText(control.help);
    const value = getPath(values, control.path);
    const widget = createWidget(
      document,
      control,
      value,
      disabled,
      options.adapters ?? {},
      (nextValue) => options.onChange(control.path, nextValue),
      options.translator,
      values,
    );
    widget.id = id;
    const nestedControls = widget.querySelectorAll("input, select, textarea, button");
    if (nestedControls.length > 0) {
      label.removeAttribute("for");
      widget.setAttribute("role", "group");
      widget.setAttribute("aria-labelledby", label.id);
    }
    const booleanControl = widget.tagName === "INPUT" && (widget as HTMLInputElement).type === "checkbox";
    const nativeRequired = control.required && isVisible && !booleanControl;
    widget.setAttribute("aria-required", String(nativeRequired));
    if ("required" in widget) {
      (widget as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).required = nativeRequired;
    }
    field.append(label, widget);
    if (offersChoices(control) && widget.getAttribute("list") === "") {
      const list = document.createElement("datalist");
      list.id = id + "-choices";
      for (const choice of control.choices!) {
        const option = document.createElement("option");
        option.value = String(choice.value);
        if (choice.label) option.label = choice.label;
        list.append(option);
      }
      widget.setAttribute("list", list.id);
      field.append(list);
    }
    const describedBy: string[] = [];
    if (control.help) {
      const help = document.createElement("small");
      help.id = id + "-help";
      appendInlineText(document, help, control.help);
      describedBy.push(help.id);
      field.append(help);
    }
    const selectedChoice = control.choices?.find((choice) => Object.is(choice.value, value));
    if (selectedChoice?.help) {
      const choiceHelp = document.createElement("small");
      choiceHelp.id = id + "-choice-help";
      choiceHelp.className = "rstats-ui-choice-help";
      appendInlineText(document, choiceHelp, selectedChoice.help);
      describedBy.push(choiceHelp.id);
      field.append(choiceHelp);
    }
    const fieldErrors = isVisible ? errors.filter((error) => error.path === control.path) : [];
    for (const [index, error] of fieldErrors.entries()) {
      const message = document.createElement("small");
      message.id = id + "-error-" + index;
      message.className = "rstats-ui-error";
      appendInlineText(document, message, formatUiInputError(error, options.translator));
      describedBy.push(message.id);
      field.append(message);
      shownErrors.add(error);
    }
    if (fieldErrors.length > 0) widget.setAttribute("aria-invalid", "true");
    if (describedBy.length > 0) widget.setAttribute("aria-describedby", describedBy.join(" "));
    nestedControls.forEach((nested) => {
      if (fieldErrors.length > 0) nested.setAttribute("aria-invalid", "true");
      if (describedBy.length > 0) nested.setAttribute("aria-describedby", describedBy.join(" "));
      if (nativeRequired && nested.tagName !== "BUTTON") nested.setAttribute("aria-required", "true");
    });
    const parent = parentGroup(control.path, groups);
    (parent ?? form).append(field);
  }
  const otherErrors = errors.filter((error) => !shownErrors.has(error));
  if (otherErrors.length > 0) {
    const list = document.createElement("div");
    list.className = "rstats-ui-errors";
    for (const error of otherErrors) {
      const item = document.createElement("p");
      appendInlineText(document, item, formatUiInputError(error, options.translator));
      list.append(item);
    }
    form.prepend(list);
  }
  return form;
}
