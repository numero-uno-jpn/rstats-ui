import { localeJa, resolveText, type Block, type FormatLocale, type Text } from "@numero-uno-jpn/rstats/format";
import { localeDe, localeEs, localeFr, localeKo, localePt, localeZh } from "@numero-uno-jpn/rstats/locales";
import { formatUiInputError, splitUiInlineCode, type UiInputError, type UiTranslator } from "@numero-uno-jpn/rstats-ui";
import { sampleText } from "./sample-texts.js";

/**
 * How the sample shows a result: its main numbers as small tables, from rStats.js's toBlocks (the blocks that format
 * prints: headings, lines, label-value fields, tables, lists) with the words of the chosen language (resolveText),
 * and the whole result as JSON in a collapsible <details>. Everything is built from text (textContent), never innerHTML.
 */

const formatLocales: Partial<Record<"ja" | "zh" | "ko" | "es" | "de" | "fr" | "pt", FormatLocale>> = {};
const formatLocaleFactories = {
  ja: localeJa,
  zh: localeZh,
  ko: localeKo,
  es: localeEs,
  de: localeDe,
  fr: localeFr,
  pt: localePt,
};

/** The words of the tables for a language: its rStats.js locale, created once; English (undefined) otherwise. */
export function formatLocaleFor(locale: string): FormatLocale | undefined {
  // BCP 47 language tags are case-insensitive (for example, zh-Hans and zh-hans).
  const tag = locale.toLowerCase();
  const language = tag === "ja" || tag.startsWith("ja-") ? "ja"
    : tag === "zh" || tag.startsWith("zh-") ? "zh"
    : tag === "ko" || tag.startsWith("ko-") ? "ko"
    : tag === "es" || tag.startsWith("es-") ? "es"
    : tag === "de" || tag.startsWith("de-") ? "de"
    : tag === "fr" || tag.startsWith("fr-") ? "fr"
    : tag === "pt" || tag.startsWith("pt-") ? "pt"
    : undefined;
  if (!language) return undefined;
  return formatLocales[language] ??= formatLocaleFactories[language]();
}

// a cell that is a number (right-aligned): 1.234, -5e-08, < 0.0001, NaN, NA, Inf
const NUMBER = /^(?:[<>≤≥]\s?)?[-−+]?(?:\d[\d,]*(?:\.\d+)?|\.\d+)(?:e[-+]?\d+)?%?$|^(?:NaN|NA|-?Inf)$/i;

function cell(tag: "td" | "th", text: string): HTMLTableCellElement {
  const element = document.createElement(tag);
  element.textContent = text;
  if (tag === "th") element.scope = "row";
  else if (NUMBER.test(text.trim())) element.className = "num";
  return element;
}

/** A table (with an optional caption, column heads and row names) in a wrapper that scrolls sideways when wide. */
function tableElement(
  title: string | undefined,
  columns: readonly string[] | undefined,
  rowNames: readonly string[] | undefined,
  rows: readonly (readonly string[])[],
): HTMLElement {
  const table = document.createElement("table");
  if (title) table.createCaption().textContent = title;
  if (columns) {
    const head = table.createTHead().insertRow();
    for (const column of [...(rowNames ? [""] : []), ...columns]) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = column;
      head.append(th);
    }
  }
  const body = table.createTBody();
  rows.forEach((row, index) => {
    const tr = body.insertRow();
    if (rowNames) tr.append(cell("th", rowNames[index] ?? ""));
    for (const value of row) tr.append(cell("td", value));
  });
  const wrapper = document.createElement("div");
  wrapper.className = "table-scroll";
  wrapper.append(table);
  return wrapper;
}

/** The elements of toBlocks' blocks: fields as a two-column table, tables as tables; notes for programmers left out. */
export function renderBlocks(blocks: readonly Block[], locale?: FormatLocale): HTMLElement[] {
  const text = (value: Text): string => resolveText(value, locale);
  const out: HTMLElement[] = [];
  for (const block of blocks) {
    if (block.type === "title" || block.type === "line") {
      const paragraph = document.createElement("p");
      if (block.type === "title") paragraph.className = "result-title";
      paragraph.textContent = text(block.text);
      out.push(paragraph);
    } else if (block.type === "fields") {
      out.push(tableElement(block.title ? text(block.title) : undefined, undefined,
        block.rows.map((row) => text(row.label)), block.rows.map((row) => [text(row.value)])));
    } else if (block.type === "table") {
      out.push(tableElement(block.title ? text(block.title) : undefined, block.columns.map(text),
        block.rowNames?.map(text), block.cells.map((row) => row.map(text))));
    } else if (block.type === "list") {
      const title = document.createElement("p");
      title.textContent = text(block.title);
      const list = document.createElement("ul");
      const warningTitle = typeof block.title === "string" ? block.title === "warnings"
        : "label" in block.title && block.title.label === "warnings";
      if (warningTitle) list.className = "result-warnings";
      for (const item of block.items) list.append(Object.assign(document.createElement("li"), { textContent: item }));
      out.push(title, list);
    } else if (block.type === "note" && !block.developer) {
      const note = document.createElement("p");
      note.className = "result-note";
      note.textContent = text(block.text);
      out.push(note);
    }
  }
  return out;
}

const jsonReplacer = (_key: string, value: unknown): unknown =>
  ArrayBuffer.isView(value) && !(value instanceof DataView) ? Array.from(value as unknown as ArrayLike<number>) : value;

/** A result in an output: the tables of its blocks, then the whole value as JSON in a collapsed <details>. */
export function showResult(output: HTMLElement, blocks: readonly Block[], value: unknown, locale?: FormatLocale): void {
  delete output.dataset.text; // the output now shows a result, not a message of the page
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = sampleText("result.json");
  const pre = document.createElement("pre");
  try {
    pre.textContent = JSON.stringify(value, jsonReplacer, 2) ?? String(value);
  } catch (error) {
    pre.textContent = String(error);
  }
  details.append(summary, pre);
  output.replaceChildren(...renderBlocks(blocks, locale), details);
}

function errorParagraph(text: string): HTMLElement {
  const paragraph = document.createElement("p");
  paragraph.className = "result-error";
  for (const segment of splitUiInlineCode(text)) {
    paragraph.append(segment.code ? Object.assign(document.createElement("code"), { textContent: segment.text })
      : document.createTextNode(segment.text));
  }
  return paragraph;
}

/** The input errors of a run, each in the chosen language with the control's label (formatUiInputError). */
export function showInputErrors(output: HTMLElement, errors: readonly UiInputError[], translator: UiTranslator): void {
  delete output.dataset.text;
  output.replaceChildren(...errors.map((error) => errorParagraph(formatUiInputError(error, translator))));
}

/** A message of an error thrown by a function of rStats.js. */
export function showRunError(output: HTMLElement, error: unknown): void {
  delete output.dataset.text;
  output.replaceChildren(errorParagraph(sampleText("runError", {
    message: error instanceof Error ? error.message : String(error),
  })));
}
