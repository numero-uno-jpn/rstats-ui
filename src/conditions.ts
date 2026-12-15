/**
 * The values a UI condition can name: `overload` (the overload ID), `fitClass` (the rStats.js function that produced
 * the fitted model, from the application), control paths (from `values`; a dotted path is looked up in nested objects
 * too), declared `identifiers` (known paths without a value) and `literals` (bare names that stand for themselves).
 */
export interface UiConditionContext {
  readonly overload?: string;
  readonly fitClass?: string;
  /**
   * Identifiers whose value is not known (a control not given that has no documented default, or fitClass when the
   * application does not supply it). A comparison with such a value is undecided (compared with null, it is null: not
   * given); undecided parts follow three-valued logic, and a condition left undecided is true, so the control is kept.
   */
  readonly unknown?: readonly string[];
  readonly values?: Readonly<Record<string, unknown>>;
  readonly literals?: readonly string[];
  readonly identifiers?: readonly string[];
}

const UNKNOWN = Symbol("unknown");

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
      const value = raw.startsWith('"')
        ? JSON.parse(raw) as string
        : raw.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, "\\");
      tokens.push({ kind: "string", value });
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
  if (context.unknown?.includes(name)) return { found: true, value: UNKNOWN };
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
        return result.found && result.value !== undefined && result.value !== UNKNOWN;
      }
      const value = readContextValue(argument.value, context);
      if (value === UNKNOWN) return UNKNOWN;
      if (token.value !== "length") return valuePredicate(token.value, value);
      if (typeof value === "string" || Array.isArray(value)) return value.length;
      throw new TypeError("length() requires a string or array value.");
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
    if (left === UNKNOWN || right === UNKNOWN) {
      // a value not known compared with null is a value not given; any other comparison is undecided
      const other = left === UNKNOWN ? right : left;
      if ((token.value === "==" || token.value === "!=") && (other === null || other === undefined)) {
        return token.value === "==";
      }
      return UNKNOWN;
    }
    switch (token.value) {
      // a value that is not given (undefined) equals null: "x != null" asks whether x is given
      case "==": return Object.is(left ?? null, right ?? null);
      case "!=": return !Object.is(left ?? null, right ?? null);
      case ">":
      case ">=":
      case "<":
      case "<=":
        return compareOrderedValues(left, right, token.value);
      default: return false;
    }
  }
  function negation(): unknown {
    if (matchOperator("not")) {
      const value = negation();
      return value === UNKNOWN ? UNKNOWN : !Boolean(value);
    }
    return comparison();
  }
  function conjunction(): unknown {
    let value = negation();
    while (matchOperator("and")) {
      const right = negation();
      // three-valued: false wins, then undecided
      value = (value !== UNKNOWN && !value) || (right !== UNKNOWN && !right) ? false
        : value === UNKNOWN || right === UNKNOWN ? UNKNOWN : true;
    }
    return value;
  }
  function disjunction(): unknown {
    let value = conjunction();
    while (matchOperator("or")) {
      const right = conjunction();
      // three-valued: true wins, then undecided
      value = (value !== UNKNOWN && Boolean(value)) || (right !== UNKNOWN && Boolean(right)) ? true
        : value === UNKNOWN || right === UNKNOWN ? UNKNOWN : false;
    }
    return value;
  }
  const result = disjunction();
  if (index !== tokens.length) throw new SyntaxError("Unexpected trailing token in UI condition.");
  // a condition that cannot be decided keeps the control
  return result === UNKNOWN ? true : Boolean(result);
}
