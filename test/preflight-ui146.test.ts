import { describe, expect, it } from "vitest";
import { preflightUiFunction, formatPreflightFinding } from "../src/preflight.js";
import type { ResolvedUiDefinition, PreflightFinding } from "../src/types.js";
const definition = (overrides: Partial<ResolvedUiDefinition> = {}): ResolvedUiDefinition => ({
  functionId: "f", name: "f", description: "", areas: [], uiRole: "analysis", overloadId: "o", overloadIds: ["o"],
  signature: "f(x)", parameters: [{ name: "x", position: 1, required: true, rest: false, typeText: "number",
    shape: { kind: "number" } }],
  controls: [{ path: "x", widget: "number-input", source: "test", label: "X", help: "", required: true, order: 0 }],
  initialValues: {}, ...overrides,
});
describe("preflight UI-146", () => {
  it("reuses argument validation without invoking the target function", () => {
    const result = preflightUiFunction(definition(), {});
    expect(result.ok).toBe(false);
    expect(result.findings[0]?.code).toBe("preflight.required");
    expect(result.complete).toBe(true);
  });
  it("checks direct selected columns and estimates missing rows", () => {
    const def = definition({
      parameters: [{ name: "x", position: 1, required: true, rest: false, typeText: "string", shape: { kind: "string" } }],
      controls: [{ path: "x", widget: "data-frame-picker", source: "test", label: "X", help: "", required: true, order: 0,
        semanticRole: "response", acceptedScales: ["continuous"] }],
    });
    const adapter = { rowCount: () => 4, columnNames: () => ["x"], readColumn: () => [1, 2.5, null, 4] };
    const result = preflightUiFunction(def, { x: "x" }, { adapter, includeRows: true });
    expect(result.dataUsageEstimate?.nExpectedUsed).toBe(3);
    expect(result.dataUsageEstimate?.dropped[0]?.rows).toEqual([2]);
    expect(result.findings.some((finding) => finding.code === "preflight.scale.mismatch")).toBe(false);
  });
  it("reports unknown formula rules as limitations without evaluating expressions", () => {
    const result = preflightUiFunction(definition({ columnRoles: [{
      selector: { kind: "formula-side", side: "left" }, role: "response", acceptedScales: ["continuous"],
    }] }), { x: 2 });
    expect(result.complete).toBe(false);
    expect(result.limitations.some((item) => item.code === "preflight.formula-column-resolution")).toBe(true);
  });
  it("formats fallback messages in the selected locale", () => {
    const finding: PreflightFinding = { code: "preflight.scale.mismatch", severity: "warning", path: "x",
      messageId: "preflight.scale.mismatch", params: { column: "group", role: "response" },
      source: "scale", provenance: "human" };
    expect(formatPreflightFinding(finding, { locale: "ja", translate: () => undefined } as never).message)
      .toContain("列 group");
  });
});
