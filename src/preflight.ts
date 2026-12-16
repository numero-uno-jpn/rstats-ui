import { buildFunctionArguments } from "./arguments.js";
import { inferColumnScales } from "./columnScales.js";
import { formatUiInputError, UI_INPUT_ERROR_MESSAGES } from "./errors.js";
import type { UiTranslator } from "./i18n.js";
import type {
  DataUsageEstimate, PreflightDataAdapter, PreflightFinding,
  PreflightLimitation, PreflightOptions, PreflightResult, ResolvedUiDefinition,
  UiInputError, UiScalar,
} from "./types.js";

function getPath(values: Readonly<Record<string, unknown>>, path: string): unknown {
  if (Object.hasOwn(values, path)) return values[path];
  let current: unknown = values;
  for (const part of path.split(".")) {
    if (current === null || typeof current !== "object" || !Object.hasOwn(current, part)) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}
function inputErrorFinding(error: UiInputError): PreflightFinding {
  const source: PreflightFinding["source"] = error.code === "required" ? "required" :
    error.code === "choice" ? "choice" : error.code === "range" ? "range" :
    error.code === "levels" ? "levels" : "type";
  const suffix = error.code === "levels" ? "levels" : error.code;
  return {
    code: "preflight." + suffix,
    severity: "error",
    path: error.path,
    messageId: error.messageId ?? UI_INPUT_ERROR_MESSAGES.type,
    ...(error.labelMessageId ? { labelMessageId: error.labelMessageId } : {}),
    params: error.params ?? { label: error.path, path: error.path },
    ...(typeof error.params?.expected === "string" ? { expected: error.params.expected } : {}),
    source,
    provenance: "built-in",
  };
}
function missing(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === "number" && Number.isNaN(value));
}
function nonFinite(value: unknown): boolean {
  return typeof value === "number" && !Number.isFinite(value) && !Number.isNaN(value);
}
function rowCount(adapter: PreflightDataAdapter, lengths: readonly number[]): number | undefined {
  const reported = adapter.rowCount();
  if (reported !== undefined) return Number.isInteger(reported) && reported >= 0 ? reported : undefined;
  if (lengths.length === 0 || !lengths.every((length) => length === lengths[0])) return undefined;
  return lengths[0];
}
function estimateUsage(
  adapter: PreflightDataAdapter,
  columnNames: readonly string[],
  includeRows: boolean,
): { estimate?: DataUsageEstimate; limitations: readonly PreflightLimitation[] } {
  const names = [...new Set(columnNames)];
  if (names.length === 0) return { limitations: [] };
  const available = new Set(adapter.columnNames());
  const read = new Map<string, ArrayLike<unknown>>();
  const unreadable: string[] = [];
  for (const name of names) {
    if (!available.has(name)) { unreadable.push(name); continue; }
    const values = adapter.readColumn(name);
    if (values === undefined) { unreadable.push(name); continue; }
    read.set(name, values);
  }
  const n = rowCount(adapter, [...read.values()].map((values) => values.length));
  if (n === undefined) return { limitations: [{
    code: "preflight.data.row-count-unknown", messageId: "preflight.unknown", params: { path: "data" },
  }] };
  for (const [name, values] of read) if (values.length !== n && !unreadable.includes(name)) unreadable.push(name);
  if (unreadable.length) return { limitations: [{
    code: "preflight.data.columns-unreadable", messageId: "preflight.unknown",
    params: { path: unreadable.join(", ") },
  }] };

  const rowsByReason = new Map<"missing" | "nonFinite", Set<number>>([
    ["missing", new Set<number>()], ["nonFinite", new Set<number>()],
  ]);
  const variablesByReason = new Map<"missing" | "nonFinite", Set<string>>([
    ["missing", new Set<string>()], ["nonFinite", new Set<string>()],
  ]);
  for (const [name, values] of read) {
    for (let i = 0; i < n; i++) {
      const value = values[i];
      if (missing(value)) {
        rowsByReason.get("missing")!.add(i);
        variablesByReason.get("missing")!.add(name);
      } else if (nonFinite(value)) {
        rowsByReason.get("nonFinite")!.add(i);
        variablesByReason.get("nonFinite")!.add(name);
      }
    }
  }
  const drops: DataUsageEstimateDrop[] = [];
  for (const reason of ["missing", "nonFinite"] as const) {
    const rows = [...rowsByReason.get(reason)!].sort((a, b) => a - b);
    if (rows.length === 0) continue;
    drops.push({
      reason,
      variables: [...variablesByReason.get(reason)!],
      count: rows.length,
      ...(includeRows ? { rows } : {}),
      // The observed pattern is exact, but whether the selected function excludes it is not known here.
      certainty: "estimated",
    });
  }
  return {
    estimate: { unit: "row", nInput: n, dropped: drops },
    limitations: [{
      code: "preflight.data.usage-policy-unknown", messageId: "preflight.unknown", params: { path: "dataUsage" },
    }],
  };
}

const DEFAULT_MESSAGES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "preflight.scale.mismatch": {
    en: "Column {column} has an inferred scale that is not accepted for {role}.",
    ja: "列 {column} の推定尺度は、役割 {role} で受け入れられません。",
    "zh-Hans": "列 {column} 的推断尺度不适用于角色 {role}。",
    ko: "{column} 열의 추정 척도는 {role} 역할에 허용되지 않습니다.",
    es: "La escala inferida de la columna {column} no se acepta para {role}.",
    de: "Die geschätzte Skala der Spalte {column} ist für {role} nicht zulässig.",
    fr: "L’échelle estimée de la colonne {column} n’est pas acceptée pour {role}.",
    "pt-BR": "A escala inferida da coluna {column} não é aceita para {role}.",
  },
  "preflight.unknown": {
    en: "This condition cannot be checked with the available input data.",
    ja: "利用できる入力データでは、この条件を確認できません。",
    "zh-Hans": "使用现有输入数据无法检查此条件。",
    ko: "사용 가능한 입력 데이터로는 이 조건을 확인할 수 없습니다.",
    es: "Esta condición no se puede comprobar con los datos disponibles.",
    de: "Diese Bedingung kann mit den verfügbaren Eingabedaten nicht geprüft werden.",
    fr: "Cette condition ne peut pas être vérifiée avec les données disponibles.",
    "pt-BR": "Esta condição não pode ser verificada com os dados disponíveis.",
  },
};
function fill(message: string, params: Readonly<Record<string, string | number | boolean>>): string {
  return message.replace(/\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g, (token, key: string) =>
    Object.hasOwn(params, key) ? String(params[key]) : token);
}

/** Formats a stable finding through the supplied translator, with source-localized fallback messages. */
export function formatPreflightFinding(
  finding: PreflightFinding,
  translator?: UiTranslator,
): { message: string; remedy?: string } {
  if (finding.messageId.startsWith("ui.error.")) {
    const code: UiInputError["code"] = finding.source === "levels" ? "levels" :
      finding.source === "required" ? "required" : finding.source === "choice" ? "choice" :
      finding.source === "range" ? "range" : "type";
    return { message: formatUiInputError({ path: finding.path, code, message: finding.messageId,
      messageId: finding.messageId, params: finding.params, labelMessageId: finding.labelMessageId }, translator) };
  }
  const translated = translator?.translate(finding.messageId, finding.params);
  const fallback = DEFAULT_MESSAGES[finding.messageId]?.[translator?.locale ?? "en"] ??
    DEFAULT_MESSAGES[finding.messageId]?.en;
  const locale = translator?.locale ?? "en";
  const language = locale === "zh" || locale.startsWith("zh-") ? "zh-Hans"
    : locale === "pt" || locale.startsWith("pt-") ? "pt-BR" : locale.split("-")[0]!;
  const localizedFallback = DEFAULT_MESSAGES[finding.messageId]?.[locale] ?? DEFAULT_MESSAGES[finding.messageId]?.[language] ?? fallback;
  const message = translated ?? (localizedFallback ? fill(localizedFallback, finding.params) : finding.messageId);
  const remedy = finding.remedyMessageId
    ? translator?.translate(finding.remedyMessageId, finding.params)
    : undefined;
  return { message, ...(remedy ? { remedy } : {}) };
}

/**
 * Checks form values and available column metadata without invoking a statistical function.
 * Data-dependent checks remain unknown when the adapter cannot provide the relevant columns.
 */
export function preflightUiFunction(
  definition: ResolvedUiDefinition,
  values: Readonly<Record<string, unknown>>,
  options: PreflightOptions = {},
): PreflightResult {
  const built = buildFunctionArguments(definition, values, options.context);
  const findings: PreflightFinding[] = built.ok ? [] : built.errors.map(inputErrorFinding);
  const limitations: PreflightLimitation[] = [];
  const adapter = options.adapter;
  const selectedColumns = new Set<string>();

  if (adapter) {
    const available = new Set(adapter.columnNames());
    for (const control of definition.controls) {
      if (!control.semanticRole && !control.acceptedScales?.length) continue;
      const selected = getPath(values, control.path);
      if (typeof selected !== "string") continue;
      selectedColumns.add(selected);
      if (!available.has(selected)) {
        findings.push({ code: "preflight.role.column-not-found", severity: "unknown", path: control.path,
          messageId: "preflight.unknown", params: { path: control.path }, source: "role", provenance: "human" });
        continue;
      }
      const column = adapter.readColumn(selected);
      if (!column) {
        findings.push({ code: "preflight.role.column-unreadable", severity: "unknown", path: control.path,
          messageId: "preflight.unknown", params: { path: control.path }, source: "role", provenance: "human" });
        continue;
      }
      const inferred = inferColumnScales([{ name: selected, values: column }], {
        ...(options.scaleOverrides ? { overrides: options.scaleOverrides } : {}),
      })[0]!;
      if (control.acceptedScales?.length) {
        const compatible = inferred.scales.some((scale) => control.acceptedScales!.includes(scale));
        if (inferred.status === "unknown" || inferred.certainty === "low" || (!compatible && inferred.certainty !== "high")) {
          findings.push({ code: "preflight.scale.unknown", severity: "unknown", path: control.path,
            messageId: "preflight.unknown", params: { path: control.path }, source: "scale", provenance: "human" });
        } else if (!compatible) {
          findings.push({ code: "preflight.scale.mismatch", severity: "warning", path: control.path,
            messageId: "preflight.scale.mismatch",
            params: { column: selected, role: control.semanticRole ?? "input" },
            observed: inferred.scales.join(", "), expected: control.acceptedScales.join(", "),
            source: "scale", provenance: "human" });
        }
      }
    }
  } else if (definition.columnRoles?.length || definition.controls.some((control) => control.semanticRole || control.acceptedScales?.length)) {
    limitations.push({ code: "preflight.data.adapter-required", messageId: "preflight.unknown", params: { path: "data" } });
  }

  const hasFormulaLevelKeys = (definition.contractArguments ?? []).some((argument) =>
    (argument.keys ?? []).some((key) => Boolean(key.keysFrom)) ||
    (argument.options ?? []).some((option) => (option.keys ?? []).some((key) => Boolean(key.keysFrom))));
  if (definition.columnRoles?.length || hasFormulaLevelKeys) {
    limitations.push({ code: "preflight.formula-column-resolution", messageId: "preflight.unknown", params: { path: "formula" } });
  }
  if (definition.preflightConditions?.length) {
    limitations.push({ code: "preflight.conditions-not-evaluated", messageId: "preflight.unknown", params: { path: "conditions" } });
  }

  let dataUsageEstimate: DataUsageEstimate | undefined;
  if (adapter && options.estimateDataUsage !== false) {
    const estimated = estimateUsage(adapter, [...selectedColumns], options.includeRows === true);
    dataUsageEstimate = estimated.estimate;
    limitations.push(...estimated.limitations);
  }
  const visibleFindings = options.includeWarnings === false
    ? findings.filter((finding) => finding.severity !== "warning")
    : findings;
  return {
    ok: !findings.some((finding) => finding.severity === "error"),
    findings: visibleFindings,
    ...(dataUsageEstimate ? { dataUsageEstimate } : {}),
    complete: limitations.length === 0 && !findings.some((finding) => finding.severity === "unknown"),
    limitations,
  };
}
