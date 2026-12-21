import type {
  ResolvedUiDefinition, UiColumnCandidate, UiColumnInput, UiColumnScaleInference,
  UiColumnScaleOptions, UiDataScale,
} from "./types.js";

const SCALES: readonly UiDataScale[] = [
  "continuous", "ordinal", "binary", "count", "nominal", "survival-time",
];
function isMissing(value: unknown): boolean {
  return value === null || value === undefined ||
    (typeof value === "number" && Number.isNaN(value)) || value === "";
}
function uniqueValues(values: readonly unknown[]): unknown[] {
  // Set uses SameValueZero (so -0 and 0 are one numeric level) and keeps this scan linear.
  return [...new Set(values.filter((value) => !isMissing(value)))];
}

/** Conservatively suggests measurement scales from observed values; this is a UI hint, not validation. */
export function inferColumnScales(
  columns: readonly UiColumnInput[],
  options: UiColumnScaleOptions = {},
): readonly UiColumnScaleInference[] {
  const maxDistinct = options.maxDistinctValues ?? 20;
  if (!Number.isInteger(maxDistinct) || maxDistinct < 2) {
    throw new RangeError("maxDistinctValues must be an integer greater than or equal to 2.");
  }
  const names = new Set<string>();
  return columns.map((column) => {
    if (!column.name || names.has(column.name)) throw new TypeError("Column names must be non-empty and unique: " + column.name);
    names.add(column.name);
    const raw = Array.from(column.values);
    const observed = raw.filter((value) => !isMissing(value));
    const distinct = uniqueValues(observed);
    const overrides = options.overrides;
    const override = overrides && Object.hasOwn(overrides, column.name) ? overrides[column.name] : undefined;
    if (override !== undefined) {
      const scales: UiDataScale[] = typeof override === "string" ? [override] : [...override];
      if (scales.length === 0 || scales.some((scale) => !SCALES.includes(scale)) ||
          scales.some((scale, index) => scales.indexOf(scale) !== index)) {
        throw new TypeError("Invalid scale override for column " + column.name);
      }
      return { column: column.name, scales, certainty: "high", status: "overridden",
        nObserved: observed.length, nDistinct: distinct.length, evidence: ["Explicit application override."] };
    }
    const evidence: string[] = [];
    if (observed.length === 0) {
      return { column: column.name, scales: [], certainty: "low", status: "unknown",
        nObserved: 0, nDistinct: 0, evidence: ["No non-missing values were available."] };
    }
    const allBoolean = observed.every((value) => typeof value === "boolean");
    const allNumber = observed.every((value) => typeof value === "number" && Number.isFinite(value));
    const allString = observed.every((value) => typeof value === "string");
    let scales: UiDataScale[] = [];
    let certainty: UiColumnScaleInference["certainty"] = "low";
    if (allBoolean) {
      scales = ["binary"]; certainty = "high"; evidence.push("All observed values are boolean.");
    } else if (allString) {
      scales = ["nominal"]; certainty = "medium";
      evidence.push("All observed values are strings; ordering is not inferred.");
      if (distinct.length === 2) {
        scales.push("binary"); certainty = "low";
        evidence.push("Exactly two categories were observed; binary is only a suggestion.");
      }
      if (distinct.length > maxDistinct) evidence.push("Distinct count exceeds the low-cardinality hint threshold.");
    } else if (allNumber) {
      const numbers = observed as number[];
      const integers = numbers.every(Number.isInteger);
      const nonNegative = numbers.every((value) => value >= 0);
      if (distinct.length === 2 && distinct.every((value) => value === 0 || value === 1)) {
        scales = ["binary", "count", "nominal"]; certainty = "low";
        evidence.push("Observed numeric values are exactly 0 and 1; they may be binary, counts, or nominal category codes.");
      } else if (integers && nonNegative) {
        scales = ["count"]; certainty = "medium";
        evidence.push("All observed values are non-negative integers.");
        if (distinct.length === 2) {
          scales.push("binary"); certainty = "low";
          evidence.push("Two integer values do not establish binary meaning.");
        }
      } else {
        scales = ["continuous"]; certainty = integers ? "low" : "medium";
        evidence.push(integers ? "Integer values include negatives; count is not suggested." : "Observed values are finite numeric values.");
        if (nonNegative) {
          scales.push("survival-time"); certainty = "low";
          evidence.push("Non-negative numeric values may represent durations; confirm their meaning.");
        }
      }
    } else {
      evidence.push("Observed values have mixed or unsupported types.");
    }
    return { column: column.name, scales, certainty, status: scales.length ? "inferred" : "unknown",
      nObserved: observed.length, nDistinct: distinct.length, evidence };
  });
}

/** Returns all columns and marks compatibility; unknown-scale columns remain selectable. */
export function columnCandidates(
  definition: ResolvedUiDefinition,
  controlPath: string,
  columns: readonly UiColumnInput[],
  scales: readonly UiColumnScaleInference[],
): readonly UiColumnCandidate[] {
  const control = definition.controls.find((item) => item.path === controlPath);
  if (!control) throw new RangeError("Unknown control path: " + controlPath);
  const accepted = control.acceptedScales;
  const byName = new Map(scales.map((item) => [item.column, item]));
  return columns.map((column) => {
    const inferred = byName.get(column.name);
    if (!accepted?.length) return { name: column.name, compatibility: "compatible",
      observedScales: inferred?.scales ?? [], reason: "No accepted-scale constraint is declared." };
    if (!inferred || !inferred.scales.length || inferred.status === "unknown") {
      return { name: column.name, compatibility: "unknown", observedScales: inferred?.scales ?? [],
        acceptedScales: accepted, reason: "Scale is unknown; this column remains selectable." };
    }
    const compatible = inferred.scales.some((scale) => accepted.includes(scale));
    // Only high-certainty evidence can rule a column out. Hints from observed values must not hide a valid column.
    const uncertain = inferred.certainty !== "high";
    const compatibility: UiColumnCandidate["compatibility"] = compatible
      ? (uncertain ? "unknown" : "compatible")
      : (uncertain ? "unknown" : "incompatible");
    return { name: column.name, compatibility,
      observedScales: inferred.scales, acceptedScales: accepted,
      reason: compatibility === "compatible" ? "A high-certainty inferred scale is accepted."
        : compatibility === "incompatible" ? "High-certainty inferred scales do not match the accepted scales."
        : "The scale evidence is not decisive; this column remains selectable." };
  });
}
