import type { UiWidgetAdapter } from "../../src/domRenderer.js";
import { sampleText } from "./sample-texts.js";

function parseNumericMatrixInput(source: string, allowVector: boolean): number[][] | number[] {
  const value: unknown = JSON.parse(source);
  if (allowVector && Array.isArray(value) && value.length > 0 &&
      value.every((cell: unknown) => typeof cell === "number" && Number.isFinite(cell))) {
    return value as number[];
  }
  if (!Array.isArray(value) || value.length === 0 ||
      !value.every((row) => Array.isArray(row) && row.length > 0)) {
    throw new TypeError(allowVector
      ? sampleText("matrix.vectorOrMatrix")
      : sampleText("matrix.arrays"));
  }
  const width = value[0].length;
  if (!value.every((row) => row.length === width &&
      row.every((cell: unknown) => typeof cell === "number" && Number.isFinite(cell)))) {
    throw new TypeError(sampleText("matrix.rectangular"));
  }
  return value as number[][];
}

function validateDefaultMatrix(value: number[][], functionName: string, path: string): void {
  try {
    parseNumericMatrixInput(JSON.stringify(value), false);
  } catch (error) {
    throw new TypeError("Invalid default matrix for " + functionName + "." + path + ": " +
      (error instanceof Error ? error.message : String(error)));
  }
}

/** Shared JSON editor for finite rectangular matrices, optionally accepting a numeric vector. */
export function matrixInputAdapter(
  defaultValue?: number[][],
  allowVector = false,
): UiWidgetAdapter {
  if (defaultValue !== undefined) validateDefaultMatrix(defaultValue, "matrixInputAdapter", "defaultValue");
  return ({ document, control, value, disabled, onChange }) => {
    const initialValue = Array.isArray(value) ? value : defaultValue;
    if (initialValue !== undefined) parseNumericMatrixInput(JSON.stringify(initialValue), allowVector);
    const textarea = document.createElement("textarea");
    textarea.rows = 7;
    textarea.disabled = disabled;
    textarea.value = initialValue === undefined ? "" : JSON.stringify(initialValue, null, 2);
    textarea.setAttribute("aria-label", control.label + (allowVector
      ? sampleText("matrix.suffixVector")
      : sampleText("matrix.suffix")));
    textarea.addEventListener("change", () => {
      if (defaultValue === undefined && textarea.value.trim() === "") {
        textarea.setCustomValidity("");
        onChange(undefined);
        return;
      }
      try {
        const parsed = parseNumericMatrixInput(textarea.value, allowVector);
        textarea.setCustomValidity("");
        onChange(parsed);
      } catch (error) {
        textarea.setCustomValidity(error instanceof Error ? error.message : sampleText("matrix.invalid"));
        textarea.reportValidity();
      }
    });
    return textarea;
  };
}

/**
 * Matrix-valued controls in analysis APIs. The path names are declaration-derived
 * and intentionally exclude function-specific mathematical constraints.
 */
export const ANALYSIS_MATRIX_CONTROL_PATHS = {
  cov2cor: ["V"],
  covWt: ["x"],
  glm: ["x"],
  mahalanobis: ["cov"],
  mauchlyTest: ["y"],
  mvrnorm: ["Sigma"],
  promax: ["x"],
  rWishart: ["sigma"],
  princomp: ["x", "covmat"],
  varimax: ["x"],
} as const;


export type AnalysisMatrixFunction = keyof typeof ANALYSIS_MATRIX_CONTROL_PATHS;

/** Matrix controls that are optional and must remain omitted until the user enters a value. */
export const ANALYSIS_OPTIONAL_MATRIX_CONTROL_PATHS: Partial<Record<AnalysisMatrixFunction, readonly string[]>> = {
  princomp: ["covmat"],
};

/**
 * Build the widget adapter map for one analysis function. The same renderer
 * adapter is selected by widget name; the control path chooses its matrix default.
 */
export function createAnalysisMatrixAdapters(
  functionName: AnalysisMatrixFunction,
  defaults: Readonly<Record<string, number[][]>>,
): Readonly<Record<string, UiWidgetAdapter>> {
  const paths: readonly string[] | undefined = ANALYSIS_MATRIX_CONTROL_PATHS[functionName];
  if (!paths) throw new RangeError("Unknown analysis matrix function: " + String(functionName));
  if (!defaults || Object.keys(defaults).length === 0) {
    throw new TypeError("A default matrix is required for " + functionName + ".");
  }
  const optionalPaths: readonly string[] = ANALYSIS_OPTIONAL_MATRIX_CONTROL_PATHS[functionName] ?? [];
  for (const path of paths) {
    if (!optionalPaths.includes(path) && !Object.hasOwn(defaults, path)) {
      throw new Error("No default matrix was supplied for " + functionName + "." + path);
    }
  }
  for (const [path, matrix] of Object.entries(defaults)) {
    if (!paths.includes(path)) {
      throw new Error("No matrix adapter path is registered for " + functionName + "." + path);
    }
    validateDefaultMatrix(matrix, functionName, path);
  }
  return {
    "matrix-picker": (context) => {
      const path = context.control.path.startsWith("options.")
        ? context.control.path.slice("options.".length)
        : context.control.path;
      if (!paths.includes(path)) {
        throw new Error("No matrix adapter path is registered for " + functionName + "." + context.control.path);
      }
      const defaultValue = defaults[path];
      if (!defaultValue && !optionalPaths.includes(path)) {
        throw new Error("No default matrix was supplied for " + functionName + "." + path);
      }
      return matrixInputAdapter(defaultValue)(context);
    },
  };
}
