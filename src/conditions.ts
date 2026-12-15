/**
 * The values a UI condition can name: `overload` (the overload ID), `fitClass` (the rStats.js function that produced
 * the fitted model, from the application), control paths (from `values`; a dotted path is looked up in nested objects
 * too), declared `identifiers` (known paths without a value) and `literals` (bare names that stand for themselves).
 */
export interface UiConditionContext {
  readonly overload?: string;
  readonly fitClass?: string;
  /**
   * Identifiers whose value is not known: a control not given that has no documented default (compared with null, it is
   * null: not given; any other comparison is undecided), or fitClass when the application does not supply it (every
   * comparison is undecided, also with null). Undecided parts follow three-valued logic, and a condition left undecided
   * is true, so the control is kept. A missing operand of an ordered comparison (a control cleared to undefined, null or
   * an empty text, also one with a default) is undecided as well.
   */
  readonly unknown?: readonly string[];
  readonly values?: Readonly<Record<string, unknown>>;
  readonly literals?: readonly string[];
  readonly identifiers?: readonly string[];
}

/** A fact that is not known (fitClass without the application's answer): every comparison with it is undecided. */
const UNKNOWN = Symbol("unknown");
/** A control not given that has no documented default: equal to null (not given), any other comparison undecided. */
const NOT_GIVEN = Symbol("not given");
const isUndecided = (value: unknown): boolean => value === UNKNOWN || value === NOT_GIVEN;
/** An operand an ordered comparison cannot use: not given (a cleared control), null or an empty text. */
const isMissing = (value: unknown): boolean => value === undefined || value === null || value === "";
/** Equality of the condition language: undefined equals null (not given), -0 equals 0 and NaN equals NaN. */
function equalValues(left: unknown, right: unknown): boolean {
  const a = left ?? null;
  const b = right ?? null;
  return a === b || (Number.isNaN(a) && Number.isNaN(b));
}

/** The escapes of a quoted literal, the same for single and double quotes: JSON's escapes and \', \v, \0. */
const STRING_ESCAPES: Readonly<Record<string, string>> = {
  n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", "0": "\0", "\\": "\\", "'": "'", '"': '"', "/": "/",
};
function decodeStringLiteral(raw: string): string {
  return raw.slice(1, -1).replace(/\\(u[0-9A-Fa-f]{4}|[^])/g, (token, escape: string) => {
    if (escape.length === 5) return String.fromCharCode(Number.parseInt(escape.slice(1), 16));
    if (!Object.hasOwn(STRING_ESCAPES, escape)) throw new SyntaxError("Invalid escape " + token + " in a UI condition string.");
    return STRING_ESCAPES[escape]!;
  });
}

/** The functions a condition may call: exists(path), length(path) and the value predicates of rStats-CS. */
const CONDITION_FUNCTIONS = new Set(["exists", "length", "isFinite", "allFinite", "allNonNegativeFinite", "isInteger", "allInteger"]);

function valuePredicate(name: string, value: unknown): boolean {
  const items = Array.isArray(value) || ArrayBuffer.isView(value)
    ? Array.from(value as ArrayLike<unknown>)
    : [value];
  const each = (test: (item: unknown) => boolean): boolean => items.every(test);
  switch (name) {
    case "isFinite": return typeof value === "number" && Number.isFinite(value);
    case "allFinite": return each((item) => typeof item === "number" && Number.isFinite(item));
    case "allNonNegativeFinite": return each((item) => typeof item === "number" && Number.isFinite(item) && item >= 0);
    case "isInteger": return Number.isInteger(value);
    case "allInteger": return each((item) => Number.isInteger(item));
    default: throw new SyntaxError("Unknown UI condition function: " + name);
  }
}

/** Whether a condition names fitClass (a fact the application supplies). */
export function usesFitClass(source: string): boolean {
  return /(^|[^A-Za-z0-9_."'])fitClass(?![A-Za-z0-9_.])/.test(source.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""'));
}

type Token =
  | { readonly kind: "identifier"; readonly value: string }
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "string"; readonly value: string }
  | { readonly kind: "operator"; readonly value: string }
  | { readonly kind: "punctuation"; readonly value: "(" | ")" };

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let offset = 0;
  while (offset < source.length) {
    if (/\s/.test(source[offset]!)) {
      offset++;
      continue;
    }
    const rest = source.slice(offset);
    const operator = /^(?:>=|<=|==|!=|>|<|and\b|or\b|not\b)/.exec(rest);
    if (operator) {
      tokens.push({ kind: "operator", value: operator[0] });
      offset += operator[0].length;
      continue;
    }
    const string = /^(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/.exec(rest);
    if (string) {
      const raw = string[0];
      tokens.push({ kind: "string", value: decodeStringLiteral(raw) });
      offset += raw.length;
      continue;
    }
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest);
    if (number) {
      tokens.push({ kind: "number", value: Number(number[0]) });
      offset += number[0].length;
      continue;
    }
    const identifier = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(rest);
    if (identifier) {
      tokens.push({ kind: "identifier", value: identifier[0] });
      offset += identifier[0].length;
      continue;
    }
    if (rest[0] === "(" || rest[0] === ")") {
      tokens.push({ kind: "punctuation", value: rest[0] });
      offset++;
      continue;
    }
    if (rest[0] === "+" || rest[0] === "-") {
      tokens.push({ kind: "operator", value: rest[0] });
      offset++;
      continue;
    }
    throw new SyntaxError("Unexpected token at offset " + offset + ".");
  }
  if (tokens.length === 0) throw new SyntaxError("UI condition is empty.");
  return tokens;
}

function lookupContextValue(
  name: string,
  context: UiConditionContext,
): { readonly found: boolean; readonly value: unknown } {
  if (name === "overload") {
    return { found: context.overload !== undefined, value: context.overload };
  }
  if (name === "fitClass") {
    if (context.fitClass === undefined && context.unknown?.includes(name)) return { found: true, value: UNKNOWN };
    return { found: context.fitClass !== undefined, value: context.fitClass };
  }
  if (context.values) {
    if (Object.hasOwn(context.values, name)) {
      return { found: true, value: context.values[name] };
    }
    let current: unknown = context.values;
    let found = true;
    for (const part of name.split(".")) {
      if (current === null || typeof current !== "object" || !Object.hasOwn(current, part)) {
        found = false;
        break;
      }
      current = (current as Record<string, unknown>)[part];
    }
    if (found) return { found: true, value: current };
  }
  if (context.unknown?.includes(name)) return { found: true, value: NOT_GIVEN };
  if (context.identifiers?.includes(name)) return { found: true, value: undefined };
  if (context.literals?.includes(name)) return { found: true, value: name };
  return { found: false, value: undefined };
}

function readContextValue(name: string, context: UiConditionContext): unknown {
  const result = lookupContextValue(name, context);
  if (!result.found) throw new ReferenceError("Unknown UI condition identifier: " + name);
  return result.value;
}

function compareOrderedValues(
  left: unknown,
  right: unknown,
  operator: ">" | ">=" | "<" | "<=",
): boolean {
  if (typeof left === "number" && typeof right === "number") {
    switch (operator) {
      case ">": return left > right;
      case ">=": return left >= right;
      case "<": return left < right;
      case "<=": return left <= right;
    }
  }
  if (typeof left === "string" && typeof right === "string") {
    switch (operator) {
      case ">": return left > right;
      case ">=": return left >= right;
      case "<": return left < right;
      case "<=": return left <= right;
    }
  }
  throw new TypeError("Ordered UI condition comparisons require two values of the same number or string type.");
}

export function evaluateUiCondition(
  source: string,
  context: UiConditionContext = {},
): boolean {
  const tokens = tokenize(source);
  let index = 0;
  const peek = (): Token | undefined => tokens[index];
  const take = (): Token => {
    const token = tokens[index];
    if (!token) throw new SyntaxError("Unexpected end of UI condition.");
    index++;
    return token;
  };
  const matchOperator = (operator: string): boolean => {
    const token = peek();
    if (token?.kind !== "operator" || token.value !== operator) return false;
    index++;
    return true;
  };
  const expectPunctuation = (value: "(" | ")"): void => {
    const token = take();
    if (token.kind !== "punctuation" || token.value !== value) {
      throw new SyntaxError("Expected " + value + " in UI condition.");
    }
  };
  function primary(): unknown {
    const token = take();
    if (token.kind === "punctuation" && token.value === "(") {
      const value = disjunction();
      expectPunctuation(")");
      return value;
    }
    if (token.kind === "number" || token.kind === "string") return token.value;
    if (token.kind === "operator" && (token.value === "+" || token.value === "-")) {
      const next = take();
      if (next.kind !== "number") throw new SyntaxError("A unary sign must precede a numeric literal.");
      return token.value === "-" ? -next.value : next.value;
    }
    if (token.kind !== "identifier") throw new SyntaxError("Expected a value in UI condition.");
    if (peek()?.kind === "punctuation" && peek()?.value === "(") {
      if (!CONDITION_FUNCTIONS.has(token.value)) {
        throw new SyntaxError("Unknown UI condition function: " + token.value);
      }
      expectPunctuation("(");
      const argument = take();
      if (argument.kind !== "identifier") {
        throw new SyntaxError(token.value + "() requires one identifier or dotted path.");
      }
      expectPunctuation(")");
      if (token.value === "exists") {
        const result = lookupContextValue(argument.value, context);
        if (result.value === UNKNOWN) return UNKNOWN;
        return result.found && result.value !== undefined && result.value !== NOT_GIVEN;
      }
      const value = readContextValue(argument.value, context);
      if (isUndecided(value)) return UNKNOWN;
      if (token.value !== "length") return valuePredicate(token.value, value);
      if (value === undefined || value === null) return UNKNOWN;
      if (typeof value === "string" || Array.isArray(value)) return value.length;
      if (ArrayBuffer.isView(value) && !(value instanceof DataView)) return (value as unknown as ArrayLike<unknown>).length;
      throw new TypeError("length() requires a string, array or typed array value.");
    }
    if (token.value === "true") return true;
    if (token.value === "false") return false;
    if (token.value === "null") return null;
    return readContextValue(token.value, context);
  }
  function comparison(): unknown {
    const left = primary();
    const token = peek();
    if (token?.kind !== "operator" || !["==", "!=", ">", ">=", "<", "<="].includes(token.value)) {
      return left;
    }
    take();
    const right = primary();
    // fitClass not supplied: undecided, also compared with null (the documented "does not hide")
    if (left === UNKNOWN || right === UNKNOWN) return UNKNOWN;
    if (left === NOT_GIVEN || right === NOT_GIVEN) {
      // a control not given compared with null is a value not given; any other comparison is undecided
      const other = left === NOT_GIVEN ? right : left;
      if ((token.value === "==" || token.value === "!=") && (other === null || other === undefined)) {
        return token.value === "==";
      }
      return UNKNOWN;
    }
    switch (token.value) {
      // a value that is not given (undefined) equals null: "x != null" asks whether x is given
      case "==": return equalValues(left, right);
      case "!=": return !equalValues(left, right);
      case ">":
      case ">=":
      case "<":
      case "<=":
        // a cleared control (undefined, null, "") has no value to order: undecided; two present values of different
        // types are an error of the metadata (compareOrderedValues throws)
        if (isMissing(left) || isMissing(right)) return UNKNOWN;
        return compareOrderedValues(left, right, token.value);
      default: return false;
    }
  }
  function negation(): unknown {
    if (matchOperator("not")) {
      const value = negation();
      return isUndecided(value) ? UNKNOWN : !Boolean(value);
    }
    return comparison();
  }
  function conjunction(): unknown {
    let value = negation();
    while (matchOperator("and")) {
      const right = negation();
      // three-valued: false wins, then undecided
      value = (!isUndecided(value) && !value) || (!isUndecided(right) && !right) ? false
        : isUndecided(value) || isUndecided(right) ? UNKNOWN : true;
    }
    return value;
  }
  function disjunction(): unknown {
    let value = conjunction();
    while (matchOperator("or")) {
      const right = conjunction();
      // three-valued: true wins, then undecided
      value = (!isUndecided(value) && Boolean(value)) || (!isUndecided(right) && Boolean(right)) ? true
        : isUndecided(value) || isUndecided(right) ? UNKNOWN : false;
    }
    return value;
  }
  const result = disjunction();
  if (index !== tokens.length) throw new SyntaxError("Unexpected trailing token in UI condition.");
  // a condition that cannot be decided keeps the control
  return isUndecided(result) ? true : Boolean(result);
}
