export type UiScalar = string | number | boolean | null;

export type UiSemanticRole =
  | "response" | "predictor" | "covariate" | "group" | "time" | "event" | "strata"
  | "subject" | "cluster" | "weight" | "offset" | "exposure" | "frequency"
  | "success-count" | "failure-count";
export type UiDataScale =
  | "continuous" | "ordinal" | "binary" | "count" | "nominal" | "survival-time";
export type UiColumnScaleCertainty = "high" | "medium" | "low";

export type UiLevelListMeaning = "binary" | "ordered" | "reference-first";
export type UiLevelListCount = number | { readonly min: number };
export interface UiLevelListMetadata {
  readonly key?: string; readonly count: UiLevelListCount; readonly meaning: UiLevelListMeaning;
  readonly valuesFrom?: string; readonly keysFrom?: string; readonly role?: UiSemanticRole;
}
export interface UiContractLevelKeyMetadata {
  readonly key?: string; readonly keysFrom?: string; readonly appliesTo?: string; readonly role?: UiSemanticRole; readonly type: string;
  readonly typeParameters?: Readonly<Record<string, unknown>>; readonly description?: string;
  readonly provenance?: string;
  readonly [key: string]: unknown;
}
export interface UiContractOptionMetadata {
  readonly id: string; readonly type: string; readonly typeParameters?: Readonly<Record<string, unknown>>;
  readonly keys?: readonly UiContractLevelKeyMetadata[];
  readonly dataRole?: UiSemanticRole; readonly acceptedScales?: readonly UiDataScale[];
  readonly description?: string;
  readonly [key: string]: unknown;
}
export interface UiColumnInput {
  readonly name: string;
  readonly values: ArrayLike<unknown>;
}
export interface UiColumnScaleOptions {
  readonly overrides?: Readonly<Record<string, UiDataScale | readonly UiDataScale[]>>;
  readonly maxDistinctValues?: number;
}
export interface UiColumnScaleInference {
  readonly column: string;
  readonly scales: readonly UiDataScale[];
  readonly certainty: UiColumnScaleCertainty;
  readonly status: "inferred" | "unknown" | "overridden";
  readonly nObserved: number;
  readonly nDistinct: number;
  readonly evidence: readonly string[];
}
export type UiColumnCompatibility = "compatible" | "incompatible" | "unknown";
export interface UiColumnCandidate {
  readonly name: string;
  readonly compatibility: UiColumnCompatibility;
  readonly observedScales: readonly UiDataScale[];
  readonly acceptedScales?: readonly UiDataScale[];
  readonly reason: string;
}
export type UiColumnRoleSelector =
  | { readonly kind: "formula-side"; readonly side: "left" | "right" }
  | { readonly kind: "formula-term-column"; readonly side: "right" }
  | { readonly kind: "formula-call-argument"; readonly call: "Surv" | "strata" | "cluster" | "offset" | "I" | "log" | "sqrt" | "factor" | "poly" | "ns" | "bs" | "cbind"; readonly position: number };
export interface UiColumnRoleRule {
  readonly selector: UiColumnRoleSelector;
  readonly role: UiSemanticRole;
  readonly acceptedScales: readonly UiDataScale[];
  readonly evidence?: string;
  readonly provenance?: "llm" | "human" | "verified";
}
export interface UiPreflightConditionMetadata {
  readonly when: string;
  readonly overloads: readonly string[];
  readonly expression?: string;
  readonly requires?: readonly string[];
  readonly status?: "pending" | "reviewed" | "verified";
  readonly certainty?: "deterministic" | "estimated";
  readonly unsupported?: Readonly<Record<string, unknown>>;
}
export interface UiContractArgumentMetadata {
  readonly id: string;
  readonly dataRole?: UiSemanticRole;
  readonly acceptedScales?: readonly UiDataScale[];
  readonly typeParameters?: Readonly<Record<string, unknown>>;
  readonly options?: readonly UiContractOptionMetadata[];
  readonly type?: string;
  readonly keys?: readonly UiContractLevelKeyMetadata[];
  readonly [key: string]: unknown;
}

export interface UiTypeProperty {
  readonly name: string;
  readonly optional: boolean;
  readonly type: UiTypeShape;
  readonly defaultValue?: unknown;
  readonly documentedDefaultValue?: unknown;
  readonly defaultExpression?: string;
}

export interface UiTypeShape {
  readonly kind: string;
  /** The TypeScript type text (kept at the top level and for object types in the generated metadata). */
  readonly text?: string;
  readonly alias?: string;
  readonly allowsUndefined?: boolean;
  readonly typedArray?: boolean;
  readonly arrayLike?: boolean;
  readonly typeParameter?: boolean;
  readonly keyType?: string;
  readonly value?: UiTypeShape;
  readonly acceptedValues?: readonly unknown[];
  readonly variants?: readonly UiTypeShape[];
  readonly members?: readonly UiTypeShape[];
  readonly elements?: readonly UiTypeShape[];
  readonly element?: UiTypeShape;
  readonly properties?: readonly UiTypeProperty[];
}

export interface UiParameterMetadata {
  readonly name: string;
  readonly position: number;
  readonly required: boolean;
  readonly rest: boolean;
  readonly typeText: string;
  readonly shape: UiTypeShape;
  readonly defaultValue?: unknown;
  readonly documentedDefaultValue?: unknown;
  readonly defaultExpression?: string;
  readonly description?: string;
}

export interface UiChoiceMetadata {
  /** Exact value passed to the rStats.js API. Never localize this value. */
  readonly value: UiScalar;
  readonly label?: string;
  readonly help?: string;
  readonly labelMessageId?: string;
  readonly helpMessageId?: string;
}

/** The numbers of a control are positions in another argument of the same overload. */
export interface UiIndexMetadata {
  /** The argument (a control path) whose rows or columns are numbered. */
  readonly argument: string;
  readonly axis: "row" | "column";
  /** The number of the first row or column. */
  readonly base: 0 | 1;
}

/** One entry of a group of which exactly one is left empty and computed (`solvedFor`). */
export interface UiSolvedEntryMetadata {
  /** The control, or the controls that are left empty together (powerRocTest's two sizes). */
  readonly paths: readonly string[];
  /** How an empty entry is passed: left out, or as null (left out, the function would use its default). */
  readonly emptyAs: "omit" | "null";
}

export interface UiControlMetadata {
  readonly path: string;
  readonly widget: string;
  readonly requiresAdapter?: boolean;
  readonly source: string;
  readonly label: string;
  readonly labelSource?: "explicit" | "generated";
  readonly help: string;
  readonly labelMessageId?: string;
  readonly helpMessageId?: string;
  readonly required: boolean;
  readonly defaultValue?: unknown;
  readonly defaultSource?: string;
  readonly documentedDefaultValue?: unknown;
  readonly defaultExpression?: string;
  readonly defaultConflict?: boolean;
  readonly semanticType?: string;
  readonly semanticRole?: UiSemanticRole;
  readonly acceptedScales?: readonly UiDataScale[];
  readonly acceptedValues?: readonly unknown[];
  readonly choices?: readonly UiChoiceMetadata[];
  /**
   * The function also takes values that are not in `choices` (an unambiguous abbreviation, a number, a list or an
   * object: see the parameter's shape). Such a value is not an error of the form.
   */
  readonly choicesOpen?: boolean;
  /**
   * The control holds a list of numbers ("numbers"), or one number or a list ("number-or-numbers": the two may differ in
   * meaning, as `breaks` of cut, the number of intervals or the break points).
   */
  readonly valueKind?: "numbers" | "number-or-numbers";
  readonly indexOf?: UiIndexMetadata;
  /** Of a group: a string given in place of the object is the value of this control (pAdjust's method name). */
  readonly shorthand?: string;
  /** Level-list editors associated with this control (for example binary coding or explicit ordering). */
  readonly levelLists?: readonly UiLevelListMetadata[];
  readonly group?: string;
  readonly order: number;
  readonly visibleWhen?: string;
  /** Who wrote the condition: "verified" (checked by running the library), "llm", "contract-control" ... */
  readonly visibleWhenSource?: string;
  readonly enabledWhen?: string;
  readonly advanced?: boolean;
  readonly options?: readonly unknown[];
  /** Value range from the contract constraints (for an array: of each element). */
  readonly min?: number;
  readonly max?: number;
  readonly exclusiveMin?: boolean;
  readonly exclusiveMax?: boolean;
  readonly integer?: boolean;
  /** Who wrote the range: "verified" (checked by running the library, enforced) or "llm" (a hint only). */
  readonly constraintSource?: string;
}

export interface UiOverloadMetadata {
  readonly id: string;
  readonly parameters: readonly UiParameterMetadata[];
  readonly returnType?: string;
  readonly signature: string;
  readonly controls: readonly UiControlMetadata[];
  readonly controlExclusions?: readonly string[];
  readonly contractArguments?: readonly UiContractArgumentMetadata[];
  readonly columnRoles?: readonly UiColumnRoleRule[];
  readonly preflightConditions?: readonly UiPreflightConditionMetadata[];
  /** Groups of which exactly one entry is left empty and computed (powerTTest's n, delta, sd, power or sigLevel). */
  readonly solvedFor?: readonly (readonly UiSolvedEntryMetadata[])[];
}

export type UiFunctionRole = "analysis" | "support" | "developer" | "unclassified";

export interface UiFunctionMetadata {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly areas: readonly string[];
  /** The package subpaths that export the function ("." and "./emmeans" ...). */
  readonly subpaths?: readonly string[];
  readonly contractId?: string;
  readonly uiRole: UiFunctionRole;
  readonly overloads: readonly UiOverloadMetadata[];
}

export interface UiMetadataManifest {
  readonly package?: {
    readonly name: string;
    readonly version: string;
  };
  readonly formatVersion?: string;
  /** The rStats.js release and commit the metadata was generated from (metadata/*.json). */
  readonly rstats?: UiMetadataSource;
  readonly functions: readonly UiFunctionMetadata[];
}

export interface UiMetadataSource {
  readonly name: string;
  readonly version: string;
  readonly ref?: string;
  readonly commit?: string;
  readonly tag?: string;
  readonly srcEqualsTag?: boolean;
}

/** metadata/index.json: every function with the area file that describes it. */
export interface UiMetadataIndex {
  readonly formatVersion: string;
  readonly rstats?: UiMetadataSource;
  readonly areas: Readonly<Record<string, { readonly file: string; readonly functions: number; readonly bytes: number }>>;
  readonly functions: readonly {
    readonly id: string;
    readonly name: string;
    readonly file: string;
    readonly areas: readonly string[];
    readonly uiRole: UiFunctionRole;
    readonly overloads: readonly string[];
  }[];
}

/**
 * Facts the form cannot know from its own values, used by the conditions (visibleWhen) of the generated metadata.
 * fitClass: the name of the rStats.js function that produced the fitted model given to the function ("lmer", "clm" ...),
 * supplied by the application's model-result adapter. When it is not given, a condition that uses it does not hide
 * the control.
 */
export interface UiEvaluationContext {
  readonly fitClass?: string;
}

export interface ResolvedUiDefinition {
  readonly functionId: string;
  readonly name: string;
  readonly description: string;
  readonly areas: readonly string[];
  readonly uiRole: UiFunctionRole;
  readonly overloadId: string;
  readonly overloadIds: readonly string[];
  readonly signature: string;
  readonly returnType?: string;
  readonly parameters: readonly UiParameterMetadata[];
  readonly controls: readonly UiControlMetadata[];
  readonly initialValues: Readonly<Record<string, unknown>>;
  readonly locale?: string;
  readonly contractArguments?: readonly UiContractArgumentMetadata[];
  readonly columnRoles?: readonly UiColumnRoleRule[];
  readonly preflightConditions?: readonly UiPreflightConditionMetadata[];
  readonly solvedFor?: readonly (readonly UiSolvedEntryMetadata[])[];
}

/**
 * An error of the form values: `required` (a required value is not given; a cleared control counts as not given),
 * `type` (the value does not match the TypeScript input shape), `choice` (a value that is not one of the accepted
 * values), `range` (outside a verified range), `unknown-control` (a key of the values that matches no control of the
 * overload; the names `__proto__`, `constructor` and `prototype` are always rejected). `shape` is reserved (not
 * emitted). Show it to a person with formatUiInputError (the text in the translator's language, with the control's
 * label).
 */
export interface PreflightDataAdapter {
  rowCount(): number | undefined;
  columnNames(): readonly string[];
  readColumn(name: string): ArrayLike<unknown> | undefined;
}
export interface PreflightOptions {
  readonly adapter?: PreflightDataAdapter;
  readonly context?: UiEvaluationContext;
  readonly includeWarnings?: boolean;
  readonly estimateDataUsage?: boolean;
  readonly includeRows?: boolean;
  readonly scaleOverrides?: Readonly<Record<string, UiDataScale | readonly UiDataScale[]>>;
}
export interface PreflightFinding {
  readonly code: string;
  readonly severity: "error" | "warning" | "info" | "unknown";
  readonly path: string;
  readonly messageId: string;
  readonly labelMessageId?: string;
  readonly remedyMessageId?: string;
  readonly params: Readonly<Record<string, string | number | boolean>>;
  readonly observed?: string | number | boolean | null;
  readonly expected?: string | number | boolean | null;
  readonly rows?: readonly number[];
  readonly count?: number;
  readonly source: "required" | "type" | "choice" | "range" | "constraint" | "levels" | "role" | "scale" | "error-condition" | "data-usage";
  readonly provenance: "built-in" | "verified" | "human" | "llm";
}
export interface PreflightLimitation {
  readonly code: string;
  readonly messageId: string;
  readonly params: Readonly<Record<string, string | number | boolean>>;
}
export type DataUsageEstimateUnit = "row" | "pair" | "block" | "study" | "subject" | "series" | "cell" | "group";
export interface DataUsageEstimateDrop {
  readonly reason: "missing" | "missingWeight" | "zeroWeight" | "nonFinite" | "missingLabel" | "notInLevels"
    | "incompletePair" | "incompleteBlock" | "emptyGroup" | "invalidValue" | "unmatched";
  readonly variable?: string;
  readonly variables?: readonly string[];
  readonly count?: number;
  readonly rows?: readonly number[];
  readonly certainty: "exact" | "estimated" | "unknown";
}
export interface DataUsageEstimate {
  readonly unit: DataUsageEstimateUnit;
  readonly nInput: number;
  readonly nExpectedUsed?: number;
  readonly dropped: readonly DataUsageEstimateDrop[];
}
export interface PreflightResult {
  readonly ok: boolean;
  readonly findings: readonly PreflightFinding[];
  readonly dataUsageEstimate?: DataUsageEstimate;
  readonly complete: boolean;
  readonly limitations: readonly PreflightLimitation[];
}

export interface UiInputError {
  readonly path: string;
  readonly code: "required" | "type" | "choice" | "shape" | "range" | "levels" | "unknown-control";
  /** The English text, with the control's path and details such as the TypeScript type (for logs and developers). */
  readonly message: string;
  /** The message ID of the text for a person (UI_INPUT_ERROR_MESSAGES; locales/<locale>/renderer.json). */
  readonly messageId?: string;
  /** The values of the message's placeholders: `label` (the control's label, or the path), `path`, `interval`. */
  readonly params?: Readonly<Record<string, string | number | boolean>>;
  /** The message ID of the control's label, for its translation (absent when the path is no control). */
  readonly labelMessageId?: string;
}

export type BuildArgumentsResult =
  | { readonly ok: true; readonly args: readonly unknown[] }
  | { readonly ok: false; readonly errors: readonly UiInputError[] };
