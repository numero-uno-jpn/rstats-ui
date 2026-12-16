/** A deliberately small interpreter for metadata-authored preflight expressions. */
export const PREFLIGHT_UNKNOWN: unique symbol = Symbol("PREFLIGHT_UNKNOWN");
type Ast =
  | { kind: "literal"; value: unknown }
  | { kind: "path"; path: string }
  | { kind: "call"; name: string; arguments: Ast[] }
  | { kind: "not" | "negate"; value: Ast }
  | { kind: "arithmetic" | "compare"; operator: string; left: Ast; right: Ast }
  | { kind: "and" | "or"; left: Ast; right: Ast };

const FUNCTIONS = new Set(["length", "isFinite", "allFinite", "allNonNegativeFinite", "isInteger",
  "allInteger", "sameLength", "countDistinct", "allMissing", "anyMissing", "anyDuplicated",
  "countNonZero", "countFinite", "anyGreater", "isGiven"]);
const TOKEN = /\s*(?:(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(<=|>=|==|!=|<|>|[+*/-])|([A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*)|(\()|(\))|(,))/gy;

export function parsePreflightExpression(source: string): Ast {
  if (typeof source !== "string" || !source.trim()) throw new SyntaxError("Expression must be a non-empty string");
  const input = source.trim();
  const tokens: { type: string; value?: string | number }[] = [];
  let offset = 0;
  while (offset < input.length) {
    TOKEN.lastIndex = offset;
    const match = TOKEN.exec(input);
    if (!match) throw new SyntaxError("Unexpected token at " + offset);
    offset = TOKEN.lastIndex;
    const [, number, quoted, operator, identifier, left, right, comma] = match;
    if (number) tokens.push({ type: "literal", value: Number(number) });
    else if (quoted) tokens.push({ type: "literal", value: quoted[0] === '"' ? JSON.parse(quoted) as string : quoted.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, "\\") });
    else if (operator) tokens.push({ type: "operator", value: operator });
    else if (identifier) tokens.push({ type: "identifier", value: identifier });
    else if (left) tokens.push({ type: "left" });
    else if (right) tokens.push({ type: "right" });
    else if (comma) tokens.push({ type: "comma" });
  }
  let cursor = 0;
  const peek = () => tokens[cursor];
  const take = () => tokens[cursor++];
  const accept = (type: string, value?: string) => peek()?.type === type && (value === undefined || peek()?.value === value) ? (take(), true) : false;
  const expect = (type: string, value?: string) => { if (!accept(type, value)) throw new SyntaxError("Expected " + (value ?? type)); };
  function primary(): Ast {
    if (accept("left")) { const node = disjunction(); expect("right"); return node; }
    const token = take();
    if (!token) throw new SyntaxError("Unexpected end of expression");
    if (token.type === "literal") return { kind: "literal", value: token.value };
    if (token.type !== "identifier") throw new SyntaxError("Expected a value");
    const name = String(token.value);
    if (name === "true") return { kind: "literal", value: true };
    if (name === "false") return { kind: "literal", value: false };
    if (name === "null") return { kind: "literal", value: null };
    if (["and", "or", "not"].includes(name)) throw new SyntaxError("Unexpected boolean operator");
    if (accept("left")) {
      if (!FUNCTIONS.has(name)) throw new SyntaxError("Unsupported predicate: " + name);
      const args: Ast[] = [];
      if (!accept("right")) { args.push(disjunction()); while (accept("comma")) args.push(disjunction()); expect("right"); }
      const expected = name === "sameLength" || name === "anyGreater" ? 2 : 1;
      if (args.length !== expected) throw new SyntaxError(name + " expects " + expected + " argument(s)");
      return { kind: "call", name, arguments: args };
    }
    if (name.split(".").some((part) => ["__proto__", "prototype", "constructor"].includes(part))) throw new SyntaxError("Unsafe input path");
    return { kind: "path", path: name };
  }
  function unary(): Ast {
    if (accept("identifier", "not")) return { kind: "not", value: unary() };
    if (accept("operator", "-")) return { kind: "negate", value: unary() };
    return primary();
  }
  function multiplicative(): Ast { let node = unary(); while (peek()?.type === "operator" && ["*", "/"].includes(String(peek()?.value))) node = { kind: "arithmetic", operator: String(take()!.value), left: node, right: unary() }; return node; }
  function additive(): Ast { let node = multiplicative(); while (peek()?.type === "operator" && ["+", "-"].includes(String(peek()?.value))) node = { kind: "arithmetic", operator: String(take()!.value), left: node, right: multiplicative() }; return node; }
  function comparison(): Ast { let node = additive(); if (peek()?.type === "operator" && ["<", "<=", ">", ">=", "==", "!="].includes(String(peek()?.value))) node = { kind: "compare", operator: String(take()!.value), left: node, right: additive() }; return node; }
  function conjunction(): Ast { let node = comparison(); while (accept("identifier", "and")) node = { kind: "and", left: node, right: comparison() }; return node; }
  function disjunction(): Ast { let node = conjunction(); while (accept("identifier", "or")) node = { kind: "or", left: node, right: conjunction() }; return node; }
  const ast = disjunction();
  if (cursor !== tokens.length) throw new SyntaxError("Unexpected trailing token");
  return ast;
}

function hasPath(context: unknown, path: string): boolean {
  let value = context;
  for (const segment of path.split(".")) {
    if (!value || typeof value !== "object" || !Object.hasOwn(value, segment)) return false;
    value = (value as Record<string, unknown>)[segment];
  }
  return true;
}
function readPath(context: unknown, path: string): unknown {
  let value = context;
  for (const segment of path.split(".")) {
    if (!value || typeof value !== "object" || !Object.hasOwn(value, segment)) return undefined;
    value = (value as Record<string, unknown>)[segment];
  }
  return value;
}
function triNot(value: unknown): unknown { return value === undefined ? undefined : !value; }
function triAnd(a: unknown, b: unknown): unknown { if (a === false || b === false) return false; if (a === undefined || b === undefined) return undefined; return Boolean(a && b); }
function triOr(a: unknown, b: unknown): unknown { if (a === true || b === true) return true; if (a === undefined || b === undefined) return undefined; return Boolean(a || b); }
function listOf(value: unknown): unknown[] | null { return Array.isArray(value) || ArrayBuffer.isView(value) ? Array.from(value as unknown as ArrayLike<unknown>) : null; }
function anyMissingValue(value: unknown): boolean | undefined {
  if (value === null || value === undefined || (typeof value === "number" && Number.isNaN(value))) return true;
  const list = listOf(value);
  if (list) { let unknown = false; for (const item of list) { const result = anyMissingValue(item); if (result === true) return true; if (result === undefined) unknown = true; } return unknown ? undefined : false; }
  return typeof value === "number" ? false : undefined;
}
function evaluateNode(node: Ast, context: unknown): unknown {
  if (node.kind === "literal") return node.value;
  if (node.kind === "path") { const value = readPath(context, node.path); return value === PREFLIGHT_UNKNOWN ? undefined : value; }
  if (node.kind === "not") return triNot(evaluateNode(node.value, context));
  if (node.kind === "negate") { const value = evaluateNode(node.value, context); return typeof value === "number" && Number.isFinite(value) ? -value : undefined; }
  if (node.kind === "arithmetic") {
    const a = evaluateNode(node.left, context), b = evaluateNode(node.right, context);
    if (typeof a !== "number" || typeof b !== "number" || !Number.isFinite(a) || !Number.isFinite(b) || (node.operator === "/" && b === 0)) return undefined;
    const result = node.operator === "+" ? a + b : node.operator === "-" ? a - b : node.operator === "*" ? a * b : a / b;
    return Number.isFinite(result) ? result : undefined;
  }
  if (node.kind === "and") return triAnd(evaluateNode(node.left, context), evaluateNode(node.right, context));
  if (node.kind === "or") return triOr(evaluateNode(node.left, context), evaluateNode(node.right, context));
  if (node.kind === "compare") {
    const a = evaluateNode(node.left, context), b = evaluateNode(node.right, context);
    if (a === undefined || b === undefined) {
      const nullComparison = (a === undefined && node.right.kind === "literal" && node.right.value === null) || (b === undefined && node.left.kind === "literal" && node.left.value === null);
      if (nullComparison && (node.operator === "==" || node.operator === "!=")) return node.operator === "==";
      return undefined;
    }
    if (a === null || b === null) { if (node.operator === "==") return a === b; if (node.operator === "!=") return a !== b; return undefined; }
    switch (node.operator) {
      case "<": return (a as number | string) < (b as number | string);
      case "<=": return (a as number | string) <= (b as number | string);
      case ">": return (a as number | string) > (b as number | string);
      case ">=": return (a as number | string) >= (b as number | string);
      case "==": return Object.is(a, b);
      case "!=": return !Object.is(a, b);
    }
  }
  if (node.kind === "call") {
    if (node.name === "isGiven") { const arg = node.arguments[0]!; if (arg.kind !== "path") return undefined; return hasPath(context, arg.path) && readPath(context, arg.path) !== undefined; }
    const args = node.arguments.map((arg) => evaluateNode(arg, context));
    const value = args[0], list = listOf(value), secondList = listOf(args[1]);
    if (value === undefined) return undefined;
    switch (node.name) {
      case "length": return value === null ? undefined : typeof value === "string" || list ? (value as string | unknown[]).length : typeof value === "number" || typeof value === "boolean" ? 1 : undefined;
      case "isFinite": return typeof value === "number" && Number.isFinite(value);
      case "allFinite": return list ? list.every((x) => Array.isArray(x) || ArrayBuffer.isView(x) ? evaluateNode({ kind: "call", name: "allFinite", arguments: [{ kind: "literal", value: x }] }, context) === true : typeof x === "number" && Number.isFinite(x)) : undefined;
      case "allNonNegativeFinite": return typeof value === "number" ? Number.isFinite(value) && value >= 0 : list ? list.every((x) => typeof x === "number" && Number.isFinite(x) && x >= 0) : undefined;
      case "isInteger": return typeof value === "number" ? Number.isInteger(value) : undefined;
      case "allInteger": return list ? list.every((x) => typeof x === "number" && Number.isInteger(x)) : undefined;
      case "sameLength": return list && secondList ? list.length === secondList.length : undefined;
      case "countDistinct": return list ? new Set(list).size : undefined;
      case "allMissing": return list ? list.every((x) => x === null || x === undefined || (typeof x === "number" && Number.isNaN(x))) : undefined;
      case "anyMissing": return anyMissingValue(value);
      case "anyDuplicated": {
        if (!list) return undefined; const seen = new Set<unknown>(); let plusZero = false, minusZero = false;
        for (const x of list) { if (typeof x === "number" && x === 0) { if (Object.is(x, -0)) { if (minusZero) return true; minusZero = true; } else { if (plusZero) return true; plusZero = true; } } else { if (seen.has(x)) return true; seen.add(x); } } return false;
      }
      case "countNonZero": return typeof value === "number" ? (!Number.isNaN(value) && value !== 0 ? 1 : 0) : list && list.every((x) => x === null || x === undefined || typeof x === "number") ? list.filter((x) => typeof x === "number" && !Number.isNaN(x) && x !== 0).length : undefined;
      case "countFinite": {
        let count = 0, unknown = false;
        const visit = (x: unknown): void => { const nested = listOf(x); if (nested) { nested.forEach(visit); return; } if (typeof x === "number") { if (Number.isFinite(x)) count++; return; } if (x !== null && x !== undefined) unknown = true; };
        visit(value); return unknown ? undefined : count;
      }
      case "anyGreater": {
        if (!list || !secondList || list.length !== secondList.length) return undefined; let unknown = false;
        for (let i = 0; i < list.length; i++) { const a = list[i], b = secondList[i]; if (typeof a !== "number" || typeof b !== "number" || !Number.isFinite(a) || !Number.isFinite(b)) { unknown = true; continue; } if (a > b) return true; }
        return unknown ? undefined : false;
      }
    }
  }
  return undefined;
}

/** Evaluate a metadata expression. Undefined means that the available inputs do not decide it. */
export function evaluatePreflightExpression(
  expression: string | Ast,
  context: Readonly<Record<string, unknown>> = {},
  options: { readonly requires?: readonly string[] } = {},
): unknown {
  const ast = typeof expression === "string" ? parsePreflightExpression(expression) : expression;
  for (const path of options.requires ?? []) {
    if (!hasPath(context, path)) return false;
    const value = readPath(context, path);
    if (value === PREFLIGHT_UNKNOWN) return undefined;
    if (value === undefined) return false;
  }
  return evaluateNode(ast, context);
}
