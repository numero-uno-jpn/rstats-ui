import { describe, expect, it } from "vitest";
import { rstats as T } from "./helpers/rstats.js";
import type { UiWidgetAdapterContext } from "../src/domRenderer.js";
import {
  createAnalysisMatrixAdapters,
  type AnalysisMatrixFunction,
} from "../examples/ui-generated-app/matrix-adapters.js";

function matrixThroughAdapter(
  functionName: AnalysisMatrixFunction,
  path: string,
  matrix: number[][],
  defaults: Readonly<Record<string, number[][]>> = {
    [path.startsWith("options.") ? path.slice("options.".length) : path]: matrix,
  },
): number[][] {
  let changeListener: ((event: Event) => void) | undefined;
  let parsed: unknown;
  const textarea = {
    rows: 0,
    disabled: false,
    value: "",
    setAttribute: (_name: string, _value: string) => undefined,
    addEventListener: (type: string, listener: EventListenerOrEventListenerObject) => {
      if (type === "change" && typeof listener === "function") {
        changeListener = listener as (event: Event) => void;
      }
    },
    setCustomValidity: (_message: string) => undefined,
    reportValidity: () => true,
  } as unknown as HTMLTextAreaElement;
  const document = {
    createElement: (_tag: string) => textarea,
  } as unknown as Document;
  const context = {
    document,
    control: { path, label: path, widget: "matrix-picker", required: false },
    value: matrix,
    disabled: false,
    onChange: (value: unknown) => { parsed = value; },
  } as UiWidgetAdapterContext;
  const adapter = createAnalysisMatrixAdapters(functionName, defaults)["matrix-picker"];
  if (!adapter) throw new Error("matrix-picker adapter was not registered for " + functionName);
  const widget = adapter(context) as HTMLTextAreaElement;
  widget.value = JSON.stringify(matrix);
  if (!changeListener) throw new Error("matrix adapter did not register a change listener");
  changeListener(new Event("change"));
  if (!Array.isArray(parsed)) throw new Error("matrix adapter did not return a parsed matrix");
  return parsed as number[][];
}

function allFinite(values: readonly number[]): boolean {
  return values.every(Number.isFinite);
}

describe("analysis matrix adapters invoke their declared numerical APIs", () => {
  it("cov2cor consumes V from the matrix adapter", () => {
    const V = matrixThroughAdapter("cov2cor", "V", [[4, 2], [2, 9]]);
    const result = T.cov2cor(V);
    expect(result[0]![0]).toBe(1);
    expect(result[0]![1]).toBeCloseTo(1 / 3, 12);
    expect(result[1]![0]).toBeCloseTo(1 / 3, 12);
  });

  it("covWt consumes x from the matrix adapter", () => {
    const x = matrixThroughAdapter("covWt", "x", [[1, 2], [2, 3], [4, 3]]);
    const result = T.covWt(x, { method: "ML" });
    expect(result.cov).toHaveLength(2);
    expect(allFinite(result.cov.flat())).toBe(true);
  });

  it("glm consumes the matrix design x from the matrix adapter", () => {
    const x = matrixThroughAdapter("glm", "x", [
      [1, 0], [2, 1], [3, 0], [4, 1], [5, 0], [6, 1],
    ]);
    const result = T.glm(x, [1, 2, 2, 4, 4, 5], { family: "gaussian" });
    expect(allFinite(result.coefficients)).toBe(true);
  });

  it("mahalanobis consumes cov from the matrix adapter", () => {
    const cov = matrixThroughAdapter("mahalanobis", "cov", [[1, 0.2], [0.2, 0.5]]);
    const result = T.mahalanobis([[1, 2], [3, 1]], [2, 1.5], cov);
    expect(result).toHaveLength(2);
    expect(allFinite(result)).toBe(true);
  });

  it("mauchlyTest consumes y from the matrix adapter", () => {
    const y = matrixThroughAdapter("mauchlyTest", "y", [
      [10.5, 9.8, 8.8], [11.2, 10.1, 9.9], [9.7, 9.5, 9.0],
      [10.9, 10.6, 9.1], [10.1, 9.2, 9.4],
    ]);
    const result = T.mauchlyTest(y, { X: "~1" });
    expect(Number.isFinite(result.statistic)).toBe(true);
    expect(Number.isFinite(result.pValue)).toBe(true);
  });

  it("mvrnorm consumes Sigma from the matrix adapter", () => {
    const Sigma = matrixThroughAdapter("mvrnorm", "Sigma", [[2, 0.6], [0.6, 1]]);
    const result = T.mvrnorm(3, [0, 0], Sigma);
    expect(result).toHaveLength(3);
    expect(result.every((row) => row.length === 2 && allFinite(row))).toBe(true);
  });

  it("promax consumes its loadings matrix x from the matrix adapter", () => {
    const x = matrixThroughAdapter("promax", "x", [
      [0.8, 0.2], [0.7, 0.3], [0.6, 0.1], [0.2, 0.7], [0.1, 0.8], [0.3, 0.6],
    ]);
    const result = T.promax(x);
    expect(result.loadings).toHaveLength(6);
    expect(allFinite(result.loadings.flat())).toBe(true);
  });

  it("rWishart consumes sigma from the matrix adapter", () => {
    const sigma = matrixThroughAdapter("rWishart", "sigma", [[1, 0], [0, 1]]);
    const result = T.rWishart(2, 3, sigma);
    expect(result).toHaveLength(2);
    expect(result.every((sample) => sample.length === 2 && allFinite(sample.flat()))).toBe(true);
  });

  it("princomp consumes x from the matrix adapter", () => {
    const x = matrixThroughAdapter("princomp", "x", [
      [2.1, 1.0], [3.4, 0.7], [1.9, 1.5], [5.2, 2.2], [4.4, 1.9],
    ]);
    const result = T.princomp(x);
    expect(result.loadings).toHaveLength(2);
    expect(allFinite(result.loadings.flat())).toBe(true);
  });

  it("princomp consumes the optional options.covmat matrix path", () => {
    const covmat = [[2, 0.6], [0.6, 1]];
    const parsed = matrixThroughAdapter("princomp", "options.covmat", covmat, {
      x: [[1, 2], [2, 1], [3, 4]],
      covmat,
    });
    const result = T.princomp(null, { covmat: parsed });
    expect(result.loadings).toHaveLength(2);
    expect(allFinite(result.loadings.flat())).toBe(true);
  });

  it("varimax consumes its loadings matrix x from the matrix adapter", () => {
    const x = matrixThroughAdapter("varimax", "x", [
      [0.8, 0.2], [0.7, 0.3], [0.6, 0.1], [0.2, 0.7], [0.1, 0.8], [0.3, 0.6],
    ]);
    const result = T.varimax(x);
    expect(result.loadings).toHaveLength(6);
    expect(allFinite(result.loadings.flat())).toBe(true);
  });
});
