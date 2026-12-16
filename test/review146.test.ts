// rstats-ui 0.2.0: the confirmed findings of the independent review (experiments/ui-146/review-chatgpt.md), fixed by
// Claude: R2 (only verified deterministic conditions block), R4 (values of a formula column that are not among the
// chosen levels: a warning and dataUsage's notInLevels, as the formula forms of rStats.js leave those rows out) and R5
// (each column is read once per call, and only the columns a condition reads are given to it).
import { describe, expect, it } from "vitest";
import { preflightUiFunction } from "../src/index.js";
import type { PreflightDataAdapter, ResolvedUiDefinition, UiPreflightConditionMetadata } from "../src/index.js";

const base = (extra: Partial<ResolvedUiDefinition> = {}): ResolvedUiDefinition => ({
  functionId: "test", name: "test", description: "", areas: [], uiRole: "analysis",
  overloadId: "sig-01", overloadIds: ["sig-01"], signature: "", parameters: [],
  controls: [
    { path: "x", widget: "array", source: "test", label: "x", help: "", required: false, order: 0 },
  ], initialValues: {}, ...extra,
});

/** An adapter over plain columns that counts the reads of each column */
function adapter(columns: Readonly<Record<string, readonly unknown[]>>): PreflightDataAdapter & { reads: Map<string, number> } {
  const reads = new Map<string, number>();
  return {
    reads,
    rowCount: () => Object.values(columns)[0]?.length,
    columnNames: () => Object.keys(columns),
    readColumn: (name) => {
      reads.set(name, (reads.get(name) ?? 0) + 1);
      return columns[name];
    },
  };
}

describe("rstats-ui 0.2.0 review fixes", () => {
  it("R2: a verified condition whose certainty is estimated is a warning, not an error", () => {
    const condition = (extra: Partial<UiPreflightConditionMetadata>): UiPreflightConditionMetadata => ({
      when: "rule", overloads: ["sig-01"], expression: "length(values.x) < 2", status: "verified", ...extra,
    });
    const result = preflightUiFunction(base({ preflightConditions: [
      condition({ when: "deterministic", certainty: "deterministic" }),
      condition({ when: "estimated", certainty: "estimated" }),
      condition({ when: "no certainty" }),
    ] }), { x: [1] }, { estimateDataUsage: false });
    expect(result.findings.map((finding) => [finding.params.condition, finding.severity])).toEqual([
      ["deterministic", "error"], ["estimated", "warning"], ["no certainty", "error"],
    ]);
  });

  it("R4: values of a formula column not among the chosen levels give a warning and notInLevels", () => {
    const definition = base({
      controls: [
        { path: "formula", widget: "text", source: "test", label: "formula", help: "", required: false, order: 0 },
        { path: "options", widget: "group", source: "test", label: "options", help: "", required: false, order: 1 },
        { path: "options.levels", widget: "record-input", source: "test", label: "levels", help: "", required: false, order: 2 },
      ],
      contractArguments: [{ id: "options", type: "typescript-type", options: [{ id: "levels", type: "level-list-map", keys: [
        { keysFrom: "data", role: "event", type: "level-list", typeParameters: { count: 2, meaning: "binary" } },
      ] }] }] as unknown as NonNullable<ResolvedUiDefinition["contractArguments"]>,
    });
    const data = adapter({ status: ["dead", "alive", "lost", "dead", null, "lost"], time: [1, 2, 3, 4, 5, 6] });
    const result = preflightUiFunction(definition, { formula: "Surv(time, status) ~ 1", options: { levels: { status: ["alive", "dead"] } } },
      { adapter: data, includeRows: true });
    const warning = result.findings.find((finding) => finding.code === "preflight.levels.not-listed");
    expect(warning).toMatchObject({ severity: "warning", params: { column: "status", count: 2 }, rows: [2, 5] });
    expect(result.ok).toBe(true);
    const drop = result.dataUsageEstimate?.dropped.find((item) => item.reason === "notInLevels");
    expect(drop).toEqual({ reason: "notInLevels", variable: "status", count: 2, rows: [2, 5], certainty: "exact" });
    // the missing value is counted as missing, not as a value outside the levels
    expect(result.dataUsageEstimate?.dropped.find((item) => item.reason === "missing")?.count).toBe(1);
  });

  it("R5: reads each column once and gives a condition only the columns it reads", () => {
    const data = adapter({ a: [1, 2, 3], b: [4, 5, 6], c: [7, 8, 9] });
    const result = preflightUiFunction(base({
      controls: [{ path: "x", widget: "column", source: "test", label: "x", help: "", required: false, order: 0,
        semanticRole: "response", acceptedScales: ["continuous"] }],
      preflightConditions: [{ when: "short", overloads: ["sig-01"], expression: "length(data.a) < 2", requires: ["data.a"],
        status: "verified", certainty: "deterministic" }],
    }), { x: "a" }, { adapter: data });
    expect(result.findings.some((finding) => finding.source === "error-condition")).toBe(false);
    expect(data.reads.get("a")).toBe(1);
    expect(data.reads.has("b")).toBe(false);
    expect(data.reads.has("c")).toBe(false);
  });
});
