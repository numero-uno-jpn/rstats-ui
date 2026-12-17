import { describe, expect, it } from "vitest";
import { columnCandidates, inferColumnScales } from "../src/columnScales.js";
import type { ResolvedUiDefinition } from "../src/types.js";

describe("column scale inference for UI-146", () => {
  it("infers boolean and 0/1 values without guessing event direction", () => {
    const result = inferColumnScales([
      { name: "flag", values: [true, false, true] },
      { name: "coded", values: [0, 1, 0] },
      { name: "event", values: ["alive", "dead", "alive"] },
    ]);
    expect(result[0]?.scales).toEqual(["binary"]);
    expect(result[1]?.scales).toEqual(["binary", "count", "nominal"]);
    expect(result[2]?.scales).toContain("nominal");
    expect(result[2]?.certainty).toBe("low");
  });
  it("does not infer ordinal and leaves empty or mixed columns unknown", () => {
    const result = inferColumnScales([
      { name: "ordered", values: ["low", "medium", "high"] },
      { name: "empty", values: [null, undefined, ""] },
      { name: "mixed", values: [1, "1", 2] },
    ]);
    expect(result[0]?.scales).toEqual(["nominal"]);
    expect(result[1]?.status).toBe("unknown");
    expect(result[2]?.status).toBe("unknown");
  });
  it("allows explicit per-column overrides", () => {
    const result = inferColumnScales([{ name: "time", values: [1, 2, 3] }], {
      overrides: { time: "survival-time" },
    });
    expect(result[0]?.scales).toEqual(["survival-time"]);
    expect(result[0]?.status).toBe("overridden");
  });
  it("keeps unknown columns selectable and marks incompatible scales", () => {
    const definition = { controls: [{ path: "data", acceptedScales: ["binary"] }] } as unknown as ResolvedUiDefinition;
    const columns = [
      { name: "x", values: [0, 1, 0] }, { name: "group", values: ["a", "b"] }, { name: "empty", values: [null] },
    ];
    const candidates = columnCandidates(definition, "data", columns, inferColumnScales(columns));
    expect(candidates.map((item) => item.compatibility)).toEqual(["unknown", "unknown", "unknown"]);
  });
  it("keeps medium-certainty matching scales as unconfirmed", () => {
    const definition = { controls: [{ path: "data", acceptedScales: ["count"] }] } as unknown as ResolvedUiDefinition;
    const columns = [{ name: "n", values: [1, 2, 3] }];
    expect(columnCandidates(definition, "data", columns, inferColumnScales(columns))[0]?.compatibility).toBe("unknown");
  });
  it("marks a high-certainty explicit override as incompatible when disjoint", () => {
    const definition = { controls: [{ path: "data", acceptedScales: ["binary"] }] } as unknown as ResolvedUiDefinition;
    const columns = [{ name: "x", values: [1, 2, 3] }];
    const inferred = inferColumnScales(columns, { overrides: { x: "continuous" } });
    expect(columnCandidates(definition, "data", columns, inferred)[0]?.compatibility).toBe("incompatible");
  });
  it("keeps low-certainty scale matches selectable as unknown", () => {
    const definition = { controls: [{ path: "data", acceptedScales: ["binary"] }] } as unknown as ResolvedUiDefinition;
    const columns = [{ name: "status", values: ["dead", "alive", "dead"] }];
    const inferred = inferColumnScales(columns);
    expect(columnCandidates(definition, "data", columns, inferred)[0]?.compatibility).toBe("unknown");
  });
  it("does not read inherited object properties as scale overrides", () => {
    expect(inferColumnScales([{ name: "toString", values: [1, 2, 3] }])[0]?.status).toBe("inferred");
  });
  it("rejects duplicate names and invalid overrides", () => {
    expect(() => inferColumnScales([{ name: "x", values: [1] }, { name: "x", values: [2] }])).toThrow(/unique/);
    expect(() => inferColumnScales([{ name: "x", values: [1] }], { overrides: { x: [] } })).toThrow(/override/);
  });
});

  it("does not rule out 0/1 numeric codes for nominal-only controls", () => {
    const definition = { controls: [{ path: "group", acceptedScales: ["nominal"] }] } as unknown as ResolvedUiDefinition;
    const columns = [{ name: "codedGroup", values: [0, 1, 0, 1] }];
    const inferred = inferColumnScales(columns);
    expect(inferred[0]?.scales).toContain("nominal");
    expect(inferred[0]?.certainty).toBe("low");
    expect(columnCandidates(definition, "group", columns, inferred)[0]?.compatibility).toBe("unknown");
  });
