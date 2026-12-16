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
    expect(result.dataUsageEstimate?.nExpectedUsed).toBeUndefined();
    expect(result.dataUsageEstimate?.dropped[0]?.rows).toEqual([2]);
    expect(result.dataUsageEstimate?.dropped[0]?.certainty).toBe("estimated");
    expect(result.limitations.some((item) => item.code === "preflight.data.usage-policy-unknown")).toBe(true);
    expect(result.findings.some((finding) => finding.code === "ui.preflight.scale.mismatch")).toBe(false);
  });
  it("uses scale overrides and keeps unconfirmed scales non-blocking", () => {
    const def = definition({
      parameters: [{ name: "x", position: 1, required: true, rest: false, typeText: "string", shape: { kind: "string" } }],
      controls: [{ path: "x", widget: "data-frame-picker", source: "test", label: "X", help: "", required: true, order: 0,
        semanticRole: "time", acceptedScales: ["survival-time"] }],
    });
    const adapter = { rowCount: () => 3, columnNames: () => ["x"], readColumn: () => [1, 2, 3] };
    const inferred = preflightUiFunction(def, { x: "x" }, { adapter });
    expect(inferred.findings.some((finding) => finding.code === "ui.preflight.scale.mismatch")).toBe(false);
    expect(inferred.findings.some((finding) => finding.code === "preflight.scale.unknown")).toBe(true);
    const unknownFinding = inferred.findings.find((finding) => finding.code === "preflight.scale.unknown");
    expect(unknownFinding?.remedyMessageId).toBe("ui.preflight.scale.unknown.remedy");
    const overridden = preflightUiFunction(def, { x: "x" }, { adapter, scaleOverrides: { x: "survival-time" } });
    expect(overridden.findings.some((finding) => finding.source === "scale")).toBe(false);
  });
  it("separates missing and infinite values and does not claim an exact used-row count", () => {
    const def = definition({
      parameters: [{ name: "x", position: 1, required: true, rest: false, typeText: "string", shape: { kind: "string" } }],
      controls: [{ path: "x", widget: "data-frame-picker", source: "test", label: "X", help: "", required: true, order: 0,
        semanticRole: "response" }],
    });
    const adapter = { rowCount: () => 4, columnNames: () => ["x"], readColumn: () => ["", Number.NaN, Number.POSITIVE_INFINITY, null] };
    const result = preflightUiFunction(def, { x: "x" }, { adapter, includeRows: true });
    expect(result.dataUsageEstimate?.dropped).toEqual([
      { reason: "missing", variables: ["x"], count: 2, rows: [1, 3], certainty: "estimated" },
      { reason: "nonFinite", variables: ["x"], count: 1, rows: [2], certainty: "estimated" },
    ]);
    expect(result.dataUsageEstimate?.nExpectedUsed).toBeUndefined();
    expect(result.limitations.some((item) => item.code === "preflight.data.usage-policy-unknown")).toBe(true);
  });
  it("preserves the translated control-label reference in input findings", () => {
    const def = definition({ controls: [{ path: "x", widget: "number-input", source: "test", label: "X",
      labelMessageId: "x.label", help: "", required: true, order: 0 }] });
    const result = preflightUiFunction(def, {});
    expect(result.findings[0]?.labelMessageId).toBe("x.label");
    const message = formatPreflightFinding(result.findings[0]!, {
      locale: "ja-JP", translate: (id, params) => id === "x.label" ? "値" :
        id === "ui.error.required" ? String(params?.label) + " は必須です。" : undefined,
    });
    expect(message.message).toContain("値 は必須です。");
    const finding: PreflightFinding = { code: "preflight.scale.unknown", severity: "unknown", path: "x",
      messageId: "ui.preflight.unknown", remedyMessageId: "ui.preflight.scale.unknown.remedy", params: { path: "x" },
      source: "scale", provenance: "human" };
    const withRemedy = formatPreflightFinding(finding,
      { locale: "ja-JP", translate: () => undefined });
    expect(withRemedy.remedy).toContain("列の意味を確かめ");
  });
  it("reports unknown formula rules as limitations without evaluating expressions", () => {
    const result = preflightUiFunction(definition({ columnRoles: [{
      selector: { kind: "formula-side", side: "left" }, role: "response", acceptedScales: ["continuous"],
    }] }), { x: 2 });
    expect(result.complete).toBe(false);
    expect(result.limitations.some((item) => item.code === "preflight.formula-column-resolution")).toBe(true);
  });
  it("formats fallback messages in the selected locale", () => {
    const finding: PreflightFinding = { code: "ui.preflight.scale.mismatch", severity: "warning", path: "x",
      messageId: "ui.preflight.scale.mismatch", params: { column: "group", role: "response" },
      source: "scale", provenance: "human" };
    expect(formatPreflightFinding(finding, { locale: "ja", translate: () => undefined } as never).message)
      .toContain("列「group」");
  });
});
