import type { UiWidgetAdapter } from "../../src/domRenderer.js";
import { sampleText, type SampleTextId } from "./sample-texts.js";

type JsonRecord = Record<string, unknown>;
type PivotValue = string | number | boolean | null;

function parseJsonRecord(source: string): JsonRecord {
  const value: unknown = JSON.parse(source);
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(sampleText("record.object"));
  }
  return value as JsonRecord;
}

function createRecordAdapter(
  parse: (source: string) => unknown,
  emptyValue: unknown = {},
  ariaSuffix: SampleTextId | (() => string) = "record.suffixJson",
  format: (value: unknown) => string = (value) => JSON.stringify(value ?? emptyValue, null, 2) ?? "{}",
): UiWidgetAdapter {
  return ({ document, control, value, disabled, onChange }) => {
    const textarea = document.createElement("textarea");
    textarea.rows = 7;
    textarea.disabled = disabled;
    textarea.value = format(value);
    textarea.setAttribute("aria-label", control.label +
      (typeof ariaSuffix === "function" ? ariaSuffix() : sampleText(ariaSuffix)));
    textarea.addEventListener("change", () => {
      try {
        const parsed = parse(textarea.value);
        textarea.setCustomValidity("");
        onChange(parsed);
      } catch (error) {
        textarea.setCustomValidity(error instanceof Error ? error.message : sampleText("record.invalid"));
        textarea.reportValidity();
      }
    });
    return textarea;
  };
}

/** Generic JSON-compatible record; the normal argument builder remains authoritative for the declared shape. */
export const jsonRecordAdapter: UiWidgetAdapter = createRecordAdapter(parseJsonRecord);

/** aggregate.by: preserve the named grouping map without guessing its domain-specific semantics. */
export const groupingLabelsAdapter: UiWidgetAdapter = createRecordAdapter(parseJsonRecord, {}, "record.suffixGrouping");

/** distSummary.params, mediate.options.covariates, and nls.options.start. */
export function numericRecordAdapter(label?: string): UiWidgetAdapter {
  return createRecordAdapter((source) => {
    const record = parseJsonRecord(source);
    for (const [key, value] of Object.entries(record)) {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new TypeError(sampleText("record.finite", { key }));
      }
    }
    return record;
  }, {}, () => label ?? sampleText("record.suffixNumeric"));
}

/** btm.options.contestCovariates: each named entry is a pair of strings. */
export const stringPairRecordAdapter: UiWidgetAdapter = createRecordAdapter((source) => {
  const record = parseJsonRecord(source);
  for (const [key, value] of Object.entries(record)) {
    if (!Array.isArray(value) || value.length !== 2 ||
        !value.every((part) => typeof part === "string")) {
      throw new TypeError(sampleText("record.pair", { key }));
    }
  }
  return record;
}, {}, "record.suffixPairs");

/**
 * pivotLonger.namesTransform: JSON stores callback registry keys, not functions.
 * The adapter resolves each key to the original application-owned callback.
 */
export function namesTransformAdapter(
  callbacks: Readonly<Record<string, (part: string) => PivotValue>>,
): UiWidgetAdapter {
  const callbackIds = new Map<(part: string) => PivotValue, string>();
  for (const [id, callback] of Object.entries(callbacks)) {
    if (!id.trim()) throw new TypeError("Callback registry IDs must not be empty.");
    if (typeof callback !== "function") throw new TypeError("Callback registry values must be functions.");
    if (callbackIds.has(callback)) {
      throw new Error("A callback must have exactly one registry ID: " + id);
    }
    callbackIds.set(callback, id);
  }
  return createRecordAdapter((source) => {
    const record = parseJsonRecord(source);
    const resolved = Object.create(null) as Record<string, (part: string) => PivotValue>;
    for (const [name, callbackId] of Object.entries(record)) {
      if (typeof callbackId !== "string" || !Object.hasOwn(callbacks, callbackId)) {
        throw new TypeError(sampleText("record.callbackId", { name }));
      }
      resolved[name] = callbacks[callbackId]!;
    }
    return resolved;
  }, {}, "record.suffixCallbacks", (value) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return "{}";
    const ids = Object.create(null) as Record<string, string>;
    for (const [name, callback] of Object.entries(value)) {
      if (typeof callback !== "function" || !callbackIds.has(callback as (part: string) => PivotValue)) {
        throw new TypeError(sampleText("record.callbackUnknown"));
      }
      ids[name] = callbackIds.get(callback as (part: string) => PivotValue)!;
    }
    return JSON.stringify(ids, null, 2);
  });
}

/** rmaMv.options.R: each value is a named, square numeric matrix. */
export const namedMatrixRecordAdapter: UiWidgetAdapter = createRecordAdapter((source) => {
  const record = parseJsonRecord(source);
  for (const [key, raw] of Object.entries(record)) {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      throw new TypeError(sampleText("record.matrixObject", { key }));
    }
    const matrix = raw as { names?: unknown; values?: unknown };
    if (!Array.isArray(matrix.names) || !matrix.names.every((name) =>
      typeof name === "string" || typeof name === "number") ||
      !Array.isArray(matrix.values) || matrix.values.length !== matrix.names.length) {
      throw new TypeError(sampleText("record.matrixRows", { key }));
    }
    const size = matrix.names.length;
    if (size === 0) throw new TypeError(sampleText("record.matrixEmpty", { key }));
    if (new Set(matrix.names).size !== size) {
      throw new TypeError(sampleText("record.matrixNames", { key }));
    }
    if (!matrix.values.every((row) => Array.isArray(row) && row.length === size &&
        row.every((cell) => typeof cell === "number" && Number.isFinite(cell)))) {
      throw new TypeError(sampleText("record.matrixSquare", { key }));
    }
  }
  return record;
}, {}, "record.suffixNamedMatrix");

/**
 * tmerge.options.ops: map UI operation names to application-owned operation values.
 * Operation values are not serialized; their shape is owned by the application adapter registry.
 */
export function timeOperationRegistryAdapter(
  operations: Readonly<Record<string, unknown>>,
): UiWidgetAdapter {
  const operationIds = new Map<unknown, string>();
  for (const [id, operation] of Object.entries(operations)) {
    if (!id.trim()) throw new TypeError("Time-operation registry IDs must not be empty.");
    if (operationIds.has(operation)) {
      throw new Error("A time operation must have exactly one registry ID: " + id);
    }
    operationIds.set(operation, id);
  }
  return createRecordAdapter((source) => {
    const record = parseJsonRecord(source);
    const resolved = Object.create(null) as Record<string, unknown>;
    for (const [name, operationId] of Object.entries(record)) {
      if (typeof operationId !== "string" || !Object.hasOwn(operations, operationId)) {
        throw new TypeError(sampleText("record.operationId", { name }));
      }
      resolved[name] = operations[operationId];
    }
    return resolved;
  }, {}, "record.suffixOperations", (value) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return "{}";
    const ids = Object.create(null) as Record<string, string>;
    for (const [name, operation] of Object.entries(value)) {
      if (!operationIds.has(operation)) {
        throw new TypeError(sampleText("record.operationUnknown"));
      }
      ids[name] = operationIds.get(operation)!;
    }
    return JSON.stringify(ids, null, 2);
  });
}


export type RecordAdapterFunction =
  | "aggregate"
  | "distSummary"
  | "btm"
  | "mediate"
  | "nls"
  | "pivotLonger"
  | "rmaMv"
  | "tmerge";

export interface RecordAdapterRegistries {
  readonly namesTransformCallbacks?: Readonly<Record<string, (part: string) => PivotValue>>;
  readonly timeOperations?: Readonly<Record<string, unknown>>;
}

/** Return the record-input adapter map for one known API function. */
export function createRecordInputAdapters(
  functionName: RecordAdapterFunction,
  registries: RecordAdapterRegistries = {},
): Readonly<Record<string, UiWidgetAdapter>> {
  let adapter: UiWidgetAdapter | undefined;
  switch (functionName) {
    case "aggregate":
      adapter = groupingLabelsAdapter;
      break;
    case "distSummary":
    case "mediate":
    case "nls":
      adapter = numericRecordAdapter();
      break;
    case "btm":
      adapter = stringPairRecordAdapter;
      break;
    case "pivotLonger":
      if (!registries.namesTransformCallbacks) {
        throw new Error("pivotLonger requires an application callback registry.");
      }
      adapter = namesTransformAdapter(registries.namesTransformCallbacks);
      break;
    case "rmaMv":
      adapter = namedMatrixRecordAdapter;
      break;
    case "tmerge":
      if (!registries.timeOperations) {
        throw new Error("tmerge requires an application time-operation registry.");
      }
      adapter = timeOperationRegistryAdapter(registries.timeOperations);
      break;
  }
  if (!adapter) throw new Error("No record adapter is registered for " + functionName + ".");
  return { "record-input": adapter };
}
