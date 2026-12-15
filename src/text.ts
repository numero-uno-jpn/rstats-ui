/** A piece of a label or help text: plain text, or inline code (the text between a pair of backticks, without them). */
export interface UiTextSegment {
  readonly text: string;
  readonly code: boolean;
}

// a pair of single backticks around at least one other character; a run of two or more backticks is plain text
const INLINE_CODE = /``+|`([^`]+)`/g;

/**
 * Splits a text of the metadata or the locale files into plain text and inline code, for a renderer that shows code
 * as code. The help texts mark names and values of code with backticks (`` `lm` ``, `` `"weibull"` ``, `` `NaN` ``; the
 * build turns rStats.js's TSDoc `{@link lm}` into `` `lm` `` and `{@link lm | the fit}` into its text). A backtick
 * without its pair, and a run of two or more backticks, stay plain text; adjacent plain pieces are joined.
 *
 * Build the elements from the segments with text only (a text node, or a `<code>` element's textContent), never with
 * innerHTML: the texts come from metadata and translations. The DOM renderer (renderUiForm) does so for the help texts.
 *
 * @example
 * splitUiInlineCode("Result returned by `lm`.")
 * // [{ text: "Result returned by ", code: false }, { text: "lm", code: true }, { text: ".", code: false }]
 */
export function splitUiInlineCode(text: string): UiTextSegment[] {
  const segments: UiTextSegment[] = [];
  const plain = (piece: string): void => {
    if (piece === "") return;
    const last = segments[segments.length - 1];
    if (last && !last.code) segments[segments.length - 1] = { text: last.text + piece, code: false };
    else segments.push({ text: piece, code: false });
  };
  let at = 0;
  for (const match of text.matchAll(INLINE_CODE)) {
    plain(text.slice(at, match.index));
    if (match[1] === undefined) plain(match[0]);
    else segments.push({ text: match[1], code: true });
    at = match.index + match[0].length;
  }
  plain(text.slice(at));
  return segments;
}

/** A text without its inline-code marks (the backticks of each pair removed), for an attribute such as title. */
export function uiPlainText(text: string): string {
  return splitUiInlineCode(text).map((segment) => segment.text).join("");
}
