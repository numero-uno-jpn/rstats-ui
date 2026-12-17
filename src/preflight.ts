import { buildFunctionArguments } from "./arguments.js";
import { inferColumnScales } from "./columnScales.js";
import { evaluatePreflightExpression } from "./preflightExpr.js";
import { levelValueKey } from "./levels.js";
import { formatUiInputError, UI_INPUT_ERROR_MESSAGES } from "./errors.js";
import type { UiTranslator } from "./i18n.js";
import type {
  DataUsageEstimate, DataUsageEstimateDrop, PreflightDataAdapter, PreflightFinding,
  PreflightLimitation, PreflightOptions, PreflightResult, ResolvedUiDefinition,
  UiInputError,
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
interface LevelDrop { readonly column: string; readonly rows: readonly number[] }
/**
 * The rows of each formula column whose value is not among the levels chosen for it (`levels: { column: [...] }` of a
 * level-list-map whose keys come from the data): the formula forms of rStats.js leave those rows out as missing.
 */
function levelDropsOf(
  definition: ResolvedUiDefinition,
  values: Readonly<Record<string, unknown>>,
  available: ReadonlySet<string>,
  readColumn: (name: string) => ArrayLike<unknown> | undefined,
): LevelDrop[] {
  const drops: LevelDrop[] = [];
  for (const argument of definition.contractArguments ?? []) {
    const lists = [
      ...(argument.type === "level-list-map" && (argument.keys ?? []).some((key) => key.keysFrom === "data") ? [argument.id] : []),
      ...(argument.options ?? []).filter((option) => option.type === "level-list-map" &&
        (option.keys ?? []).some((key) => key.keysFrom === "data")).map((option) => argument.id + "." + option.id),
    ];
    for (const path of lists) {
      const map = getPath(values, path);
      if (map === null || typeof map !== "object" || Array.isArray(map)) continue;
      for (const [column, levels] of Object.entries(map as Record<string, unknown>)) {
        if (!Array.isArray(levels) || !available.has(column)) continue;
        const data = readColumn(column);
        if (!data) continue;
        const listed = new Set(levels.map(levelValueKey).filter((key): key is string => key !== undefined));
        const rows: number[] = [];
        for (let i = 0; i < data.length; i++) {
          const key = levelValueKey(data[i]);
          if (key !== undefined && !listed.has(key)) rows.push(i);
        }
        drops.push({ column, rows });
      }
    }
  }
  return drops;
}
function rowCount(adapter: PreflightDataAdapter, lengths: readonly number[]): number | undefined {
  const reported = adapter.rowCount();
  if (reported !== undefined) return Number.isInteger(reported) && reported >= 0 ? reported : undefined;
  if (lengths.length === 0 || !lengths.every((length) => length === lengths[0])) return undefined;
  return lengths[0];
}
function estimateUsage(
  adapter: PreflightDataAdapter,
  readColumn: (name: string) => ArrayLike<unknown> | undefined,
  columnNames: readonly string[],
  includeRows: boolean,
  levelDrops: readonly LevelDrop[],
): { estimate?: DataUsageEstimate; limitations: readonly PreflightLimitation[] } {
  const names = [...new Set(columnNames)];
  if (names.length === 0) return { limitations: [] };
  const available = new Set(adapter.columnNames());
  const read = new Map<string, ArrayLike<unknown>>();
  const unreadable: string[] = [];
  for (const name of names) {
    if (!available.has(name)) { unreadable.push(name); continue; }
    const values = readColumn(name);
    if (values === undefined) { unreadable.push(name); continue; }
    read.set(name, values);
  }
  const n = rowCount(adapter, [...read.values()].map((values) => values.length));
  if (n === undefined) return { limitations: [{
    code: "preflight.data.row-count-unknown", messageId: "ui.preflight.unknown", params: { path: "data" },
  }] };
  for (const [name, values] of read) if (values.length !== n && !unreadable.includes(name)) unreadable.push(name);
  if (unreadable.length) return { limitations: [{
    code: "preflight.data.columns-unreadable", messageId: "ui.preflight.unknown",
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
  // values not among the levels chosen for a formula column: the formula forms of rStats.js leave those rows out
  // (dataUsage's notInLevels; the array forms reject them, which the form's own check reports)
  for (const drop of levelDrops) {
    if (drop.rows.length === 0) continue;
    drops.push({ reason: "notInLevels", variable: drop.column, count: drop.rows.length,
      ...(includeRows ? { rows: drop.rows } : {}), certainty: "exact" });
  }
  return {
    estimate: { unit: "row", nInput: n, dropped: drops },
    limitations: [{
      code: "preflight.data.usage-policy-unknown", messageId: "ui.preflight.unknown", params: { path: "dataUsage" },
    }],
  };
}

const DEFAULT_MESSAGES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "ui.preflight.scale.mismatch": {
    en: "Column {column} has an inferred scale that is not accepted for {role}.",
    ja: "列「{column}」の推定した尺度は、役割「{role}」では使えません。",
    "zh-Hans": "列 {column} 的推断尺度不适用于角色 {role}。",
    ko: "{column} 열의 추정 척도는 {role} 역할에 허용되지 않습니다.",
    es: "La escala inferida de la columna {column} no se acepta para {role}.",
    de: "Die geschätzte Skala der Spalte {column} ist für {role} nicht zulässig.",
    fr: "L’échelle estimée de la colonne {column} n’est pas acceptée pour {role}.",
    "pt-BR": "A escala inferida da coluna {column} não é aceita para {role}.",
  },
  "ui.preflight.scale.mismatch.remedy": {
    en: "Choose a column with an accepted scale, or confirm and set an explicit scale override.",
    ja: "使える尺度の列を選ぶか、列の中身を確かめて尺度を指定し直してください。",
    "zh-Hans": "请选择符合尺度要求的列，或确认含义后显式设置尺度覆盖。",
    ko: "허용되는 척도의 열을 선택하거나 의미를 확인한 뒤 척도 재정의를 지정하세요.",
    es: "Elija una columna con una escala aceptada o confirme y establezca una sobrescritura explícita.",
    de: "Wählen Sie eine Spalte mit zulässiger Skala oder bestätigen Sie sie und legen Sie eine explizite Überschreibung fest.",
    fr: "Choisissez une colonne avec une échelle acceptée ou confirmez et définissez une substitution explicite.",
    "pt-BR": "Escolha uma coluna com escala aceita ou confirme e defina uma substituição explícita.",
  },
  "ui.preflight.scale.unknown.remedy": {
    en: "Check the column's meaning manually; if known, provide a scale override.",
    ja: "列の意味を確かめ、分かる場合は尺度を指定してください。",
    "zh-Hans": "请手动确认列的含义；如果已知，请提供尺度覆盖。",
    ko: "열의 의미를 직접 확인하고, 알고 있다면 척도 재정의를 제공하세요.",
    es: "Compruebe manualmente el significado de la columna; si lo conoce, indique una sobrescritura.",
    de: "Prüfen Sie die Bedeutung der Spalte manuell und geben Sie bei Bedarf eine Skalenüberschreibung an.",
    fr: "Vérifiez manuellement le sens de la colonne ; si vous le connaissez, indiquez une substitution d’échelle.",
    "pt-BR": "Verifique manualmente o significado da coluna; se souber, informe uma substituição de escala.",
  },
  "ui.preflight.condition": {
    en: "A metadata-defined condition may indicate an invalid input: {condition}.",
    ja: "仕様の条件から、この入力は受け付けられない可能性があります: {condition}",
    "zh-Hans": "元数据定义的条件可能表明输入无效：{condition}。",
    ko: "메타데이터에 정의된 조건이 입력 오류를 나타낼 수 있습니다: {condition}.",
    es: "Una condición definida en los metadatos puede indicar una entrada no válida: {condition}.",
    de: "Eine in den Metadaten definierte Bedingung kann auf eine ungültige Eingabe hinweisen: {condition}.",
    fr: "Une condition définie dans les métadonnées peut indiquer une entrée invalide : {condition}.",
    "pt-BR": "Uma condição definida nos metadados pode indicar uma entrada inválida: {condition}.",
  },
  "ui.preflight.levels.notListed": {
    en: "{count} rows of the column {column} have a value that is not among the chosen levels; they will be left out.",
    ja: "列「{column}」の {count} 行は、選んだ水準にない値なので除かれます。",
    "zh-Hans": "列 {column} 中有 {count} 行的值不在所选水平中，这些行将被排除。",
    ko: "{column} 열의 {count}개 행은 선택한 수준에 없는 값이므로 제외됩니다.",
    es: "{count} filas de la columna {column} tienen un valor que no está entre los niveles elegidos; se excluirán.",
    de: "{count} Zeilen der Spalte {column} haben einen Wert, der nicht zu den gewählten Stufen gehört; sie werden ausgeschlossen.",
    fr: "{count} lignes de la colonne {column} ont une valeur qui ne figure pas parmi les niveaux choisis ; elles seront exclues.",
    "pt-BR": "{count} linhas da coluna {column} têm um valor que não está entre os níveis escolhidos; elas serão excluídas.",
  },
  "ui.preflight.unknown": {
    en: "This condition cannot be checked with the available input data.",
    ja: "手元のデータでは、この条件を事前に確かめられません。",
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
      messageId: finding.messageId, params: finding.params,
      ...(finding.labelMessageId ? { labelMessageId: finding.labelMessageId } : {}) }, translator) };
  }
  const translated = translator?.translate(finding.messageId, finding.params);
  const fallback = DEFAULT_MESSAGES[finding.messageId]?.[translator?.locale ?? "en"] ??
    DEFAULT_MESSAGES[finding.messageId]?.en;
  const locale = translator?.locale ?? "en";
  const language = locale === "zh" || locale.startsWith("zh-") ? "zh-Hans"
    : locale === "pt" || locale.startsWith("pt-") ? "pt-BR" : locale.split("-")[0]!;
  const localizedFallback = DEFAULT_MESSAGES[finding.messageId]?.[locale] ?? DEFAULT_MESSAGES[finding.messageId]?.[language] ?? fallback;
  const message = translated ?? (localizedFallback ? fill(localizedFallback, finding.params) : finding.messageId);
  const remedyFallback = finding.remedyMessageId
    ? DEFAULT_MESSAGES[finding.remedyMessageId]?.[locale] ?? DEFAULT_MESSAGES[finding.remedyMessageId]?.[language]
      ?? DEFAULT_MESSAGES[finding.remedyMessageId]?.en
    : undefined;
  const translatedRemedy = finding.remedyMessageId
    ? translator?.translate(finding.remedyMessageId, finding.params)
    : undefined;
  const remedy = translatedRemedy ?? (remedyFallback ? fill(remedyFallback, finding.params) : undefined);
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
  // each column is read once per call (the adapter may read from a file or a worker)
  const columnCache = new Map<string, ArrayLike<unknown> | undefined>();
  const readColumn = (name: string): ArrayLike<unknown> | undefined => {
    if (!adapter) return undefined;
    if (!columnCache.has(name)) columnCache.set(name, adapter.readColumn(name));
    return columnCache.get(name);
  };
  let levelDrops: LevelDrop[] = [];

  if (adapter) {
    const available = new Set(adapter.columnNames());
    for (const control of definition.controls) {
      if (!control.semanticRole && !control.acceptedScales?.length) continue;
      const selected = getPath(values, control.path);
      if (typeof selected !== "string") continue;
      selectedColumns.add(selected);
      if (!available.has(selected)) {
        findings.push({ code: "preflight.role.column-not-found", severity: "unknown", path: control.path,
          messageId: "ui.preflight.unknown", params: { path: control.path }, source: "role", provenance: "human" });
        continue;
      }
      const column = readColumn(selected);
      if (!column) {
        findings.push({ code: "preflight.role.column-unreadable", severity: "unknown", path: control.path,
          messageId: "ui.preflight.unknown", params: { path: control.path }, source: "role", provenance: "human" });
        continue;
      }
      const inferred = inferColumnScales([{ name: selected, values: column }], {
        ...(options.scaleOverrides ? { overrides: options.scaleOverrides } : {}),
      })[0]!;
      if (control.acceptedScales?.length) {
        const compatible = inferred.scales.some((scale) => control.acceptedScales!.includes(scale));
        if (inferred.status === "unknown" || inferred.certainty !== "high") {
          findings.push({ code: "preflight.scale.unknown", severity: "unknown", path: control.path,
            messageId: "ui.preflight.unknown", remedyMessageId: "ui.preflight.scale.unknown.remedy",
          params: { path: control.path }, source: "scale", provenance: "human" });
        } else if (!compatible) {
          findings.push({ code: "ui.preflight.scale.mismatch", severity: "warning", path: control.path,
            messageId: "ui.preflight.scale.mismatch", remedyMessageId: "ui.preflight.scale.mismatch.remedy",
            params: { column: selected, role: control.semanticRole ?? "input" },
            observed: inferred.scales.join(", "), expected: control.acceptedScales.join(", "),
            source: "scale", provenance: "human" });
        }
      }
    }
    levelDrops = levelDropsOf(definition, values, available, readColumn);
    for (const drop of levelDrops) {
      if (drop.rows.length === 0) continue;
      findings.push({ code: "preflight.levels.not-listed", severity: "warning", path: drop.column,
        messageId: "ui.preflight.levels.notListed", params: { column: drop.column, count: drop.rows.length },
        count: drop.rows.length, ...(options.includeRows === true ? { rows: drop.rows } : {}),
        source: "levels", provenance: "built-in" });
    }
  } else if (definition.columnRoles?.length || definition.controls.some((control) => control.semanticRole || control.acceptedScales?.length)) {
    limitations.push({ code: "preflight.data.adapter-required", messageId: "ui.preflight.unknown", params: { path: "data" } });
  }

  const hasFormulaLevelKeys = (definition.contractArguments ?? []).some((argument) =>
    (argument.keys ?? []).some((key) => Boolean(key.keysFrom)) ||
    (argument.options ?? []).some((option) => (option.keys ?? []).some((key) => Boolean(key.keysFrom))));
  if (definition.columnRoles?.length || hasFormulaLevelKeys) {
    limitations.push({ code: "preflight.formula-column-resolution", messageId: "ui.preflight.unknown", params: { path: "formula" } });
  }
  if (definition.preflightConditions?.length) {
    const conditionData: Record<string, unknown> = {
      ...values,
      values,
      ...(options.context?.fitClass !== undefined ? { fitClass: options.context.fitClass } : {}),
    };
    if (adapter) {
      // only the columns a condition reads (data.<column> among its requires), each read once
      const wanted = new Set<string>();
      for (const condition of definition.preflightConditions) {
        for (const path of condition.requires ?? []) if (path.startsWith("data.")) wanted.add(path.slice(5).split(".")[0]!);
      }
      if (wanted.size) {
        const data = Object.create(null) as Record<string, unknown>;
        for (const name of wanted) {
          const column = readColumn(name);
          if (column !== undefined) data[name] = Array.isArray(column) ? column : Array.from(column);
        }
        conditionData.data = data;
      }
    }
    for (const condition of definition.preflightConditions) {
      if (condition.overloads.length && !condition.overloads.includes(definition.overloadId)) continue;
      let result: unknown;
      try {
        result = condition.expression
          ? evaluatePreflightExpression(condition.expression, conditionData, condition.requires ? { requires: condition.requires } : {})
          : undefined;
      } catch {
        result = undefined;
      }
      if (result === false) continue;
      const severity: PreflightFinding["severity"] = result === true
        ? condition.status === "verified" && (condition.certainty ?? "deterministic") === "deterministic" ? "error" : "warning"
        : "unknown";
      findings.push({
        code: "preflight.condition." + (condition.when || "unspecified"),
        severity,
        path: condition.requires?.[0] ?? "conditions",
        messageId: "ui.preflight.condition",
        params: { condition: condition.when || "unspecified", expression: condition.expression ?? "" },
        source: "error-condition",
        provenance: condition.status === "verified" ? "verified" : condition.status === "reviewed" ? "human" : "llm",
      });
    }
  }

  let dataUsageEstimate: DataUsageEstimate | undefined;
  if (adapter && options.estimateDataUsage !== false) {
    const estimated = estimateUsage(adapter, readColumn, [...selectedColumns, ...levelDrops.map((drop) => drop.column)], options.includeRows === true, levelDrops);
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
