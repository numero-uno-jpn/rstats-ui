export type UiScalar = string | number | boolean | null;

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
  readonly acceptedValues?: readonly unknown[];
  readonly choices?: readonly UiChoiceMetadata[];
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
}

/**
 * An error of the form values: `required` (a required value is not given; a cleared control counts as not given),
 * `type` (the value does not match the TypeScript input shape), `choice` (a value that is not one of the accepted
 * values), `range` (outside a verified range), `unknown-control` (a key of the values that matches no control of the
 * overload; the names `__proto__`, `constructor` and `prototype` are always rejected). `shape` is reserved (not
 * emitted). Show it to a person with formatUiInputError (the text in the translator's language, with the control's
 * label).
 */
export interface UiInputError {
  readonly path: string;
  readonly code: "required" | "type" | "choice" | "shape" | "range" | "unknown-control";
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
