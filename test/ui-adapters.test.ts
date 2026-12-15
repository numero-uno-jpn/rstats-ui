import { describe, expect, it } from "vitest";
import {
  createModelResultMultiPickerAdapter,
  createModelResultPickerAdapter,
} from "../examples/ui-generated-app/model-multi-adapter.js";
import {
  createModelResultRegistry,
  modelResultKindsFromTypeText,
  APP_MODEL_RESULT_KINDS,
  MODEL_RESULT_KIND_BY_TYPE,
  EMMEANS_MODEL_RESULT_KINDS,
  EMMEANS_CONSUMER_MODEL_KINDS,
  LM_CONSUMER_MODEL_KINDS,
  GLM_CONSUMER_MODEL_KINDS,
  LMER_CONSUMER_MODEL_KINDS,
  GLMER_CONSUMER_MODEL_KINDS,
  GLMER_COMPARISON_MODEL_KINDS,
  LMER_COMPARISON_MODEL_KINDS,
  CLM_CONSUMER_MODEL_KINDS,
  CLMM_CONSUMER_MODEL_KINDS,
  POLR_CONSUMER_MODEL_KINDS,
  COXPH_CONSUMER_MODEL_KINDS,
  COXME_CONSUMER_MODEL_KINDS,
  ANOVA_CONSUMER_MODEL_KINDS,
  MANOVA_CONSUMER_MODEL_KINDS,
  BETAREG_CONSUMER_MODEL_KINDS,
  NLS_CONSUMER_MODEL_KINDS,
  NLS_COMPARISON_MODEL_KINDS,
  MULTINOM_CONSUMER_MODEL_KINDS,
  MULTINOM_COMPARISON_MODEL_KINDS,
  RLM_CONSUMER_MODEL_KINDS,
  RQ_CONSUMER_MODEL_KINDS,
  GLMNET_CONSUMER_MODEL_KINDS,
  META_MODEL_CONSUMER_MODEL_KINDS,
  TIME_SERIES_CONSUMER_MODEL_KINDS,
  CLUSTERING_CONSUMER_MODEL_KINDS,
  DISTANCE_CONSUMER_MODEL_KINDS,
  MSTL_CONSUMER_MODEL_KINDS,
  EMTRENDS_FIT_KINDS,
  REF_GRID_FIT_KINDS,
  JOINT_TESTS_OBJECT_KINDS,
} from "../examples/ui-generated-app/model-registry.js";
import {
  createRecordInputAdapters,
  namesTransformAdapter,
  timeOperationRegistryAdapter,
} from "../examples/ui-generated-app/record-adapters.js";
import {
  createAnalysisMatrixAdapters,
  matrixInputAdapter,
} from "../examples/ui-generated-app/matrix-adapters.js";
import { SAMPLE_LOCALE_RESOURCES, sampleText, setSampleTranslator } from "../examples/ui-generated-app/sample-texts.js";
import { createUiLocalizationCatalog, createUiTranslator, validateUiLocalizationCatalog } from "../src/index.js";



describe("sample texts", () => {
  it("have English and Japanese with the same IDs and placeholders, English for the other languages", () => {
    const catalog = createUiLocalizationCatalog(...SAMPLE_LOCALE_RESOURCES);
    expect(validateUiLocalizationCatalog(catalog)).toEqual([]);
    const [en, ja] = SAMPLE_LOCALE_RESOURCES;
    expect(Object.keys(ja!.messages).sort()).toEqual(Object.keys(en!.messages).sort());
    try {
      setSampleTranslator(createUiTranslator(catalog, "ja"));
      expect(sampleText("record.finite", { key: "a" })).toBe("値「a」は有限な数値にしてください。");
      expect(() => matrixInputAdapter([[Number.NaN]])).toThrow(/同じ列数/);
      setSampleTranslator(createUiTranslator(catalog, "ko"));
      expect(sampleText("chooseTwo")).toBe("Choose two or more models to compare.");
    } finally {
      setSampleTranslator(undefined);
    }
    expect(sampleText("model.nls", { n: 2, formula: "y ~ a * x" })).toBe("NLS fit 2 — y ~ a * x");
  });
});

describe("sample UI matrix adapter factory", () => {
  it("requires exactly the registered function paths and valid defaults", () => {
    expect(() => createAnalysisMatrixAdapters("princomp", {})).toThrow(/default matrix is required/);
    expect(() => createAnalysisMatrixAdapters("princomp", { x: [[1]], extra: [[2]] })).toThrow(/No matrix adapter path/);
    expect(() => createAnalysisMatrixAdapters("princomp", { x: [[1], [2, 3]] })).toThrow(/same number of columns/);
    expect(() => createAnalysisMatrixAdapters("princomp", { x: [[1, Number.POSITIVE_INFINITY]] })).toThrow(/finite numbers/);
    expect(() => createAnalysisMatrixAdapters("unknown" as never, { x: [[1]] })).toThrow(/Unknown analysis matrix function/);
    expect(() => matrixInputAdapter([[Number.NaN]])).toThrow(/finite numbers/);
    expect(() => createAnalysisMatrixAdapters("mvrnorm", { Sigma: [[1]] })).not.toThrow();
    expect(() => createAnalysisMatrixAdapters("princomp", { x: [[1]] })).not.toThrow();
  });

  it("provides a factory path for every analysis-role matrix function", () => {
    const cases = [
      ["cov2cor", "V"],
      ["covWt", "x"],
      ["glm", "x"],
      ["mahalanobis", "cov"],
      ["mauchlyTest", "y"],
      ["mvrnorm", "Sigma"],
      ["promax", "x"],
      ["rWishart", "sigma"],
      ["princomp", "x"],
      ["varimax", "x"],
    ] as const;
    for (const [functionName, path] of cases) {
      const defaults = { [path]: [[1]] };
      expect(createAnalysisMatrixAdapters(functionName, defaults)).toHaveProperty("matrix-picker");
    }
  });
});
describe("sample UI record registry adapters", () => {
  it("rejects ambiguous callback identities and invalid callback entries", () => {
    const callback = (value: string) => value;
    expect(() => namesTransformAdapter({ first: callback, second: callback })).toThrow(/exactly one registry ID/);
    expect(() => namesTransformAdapter({ invalid: 1 as never })).toThrow(/must be functions/);
    expect(() => namesTransformAdapter({ " ": callback })).toThrow(/must not be empty/);
  });

  it("rejects ambiguous operation identities and empty IDs", () => {
    const operation = {};
    expect(() => timeOperationRegistryAdapter({ first: operation, second: operation })).toThrow(/exactly one registry ID/);
    expect(() => timeOperationRegistryAdapter({ " ": {} })).toThrow(/must not be empty/);
  });

  it("registers all eight function-scoped record-input adapters", () => {
    const functions = ["aggregate", "distSummary", "btm", "mediate", "nls", "rmaMv"] as const;
    for (const functionName of functions) {
      expect(createRecordInputAdapters(functionName)).toHaveProperty("record-input");
    }
    const callback = (part: string) => part;
    const operation = {};
    expect(() => createRecordInputAdapters("pivotLonger")).toThrow(/callback registry/);
    expect(() => createRecordInputAdapters("tmerge")).toThrow(/time-operation registry/);
    expect(createRecordInputAdapters("pivotLonger", {
      namesTransformCallbacks: { identity: callback },
    })).toHaveProperty("record-input");
    expect(createRecordInputAdapters("tmerge", {
      timeOperations: { operation },
    })).toHaveProperty("record-input");
  });
});

describe("sample UI model-result registry", () => {
  it("retains the exact fit object while protecting registry descriptors", () => {
    const registry = createModelResultRegistry();
    const fit = { coefficients: [1, 2] };
    const descriptor = {
      id: "fit-1",
      label: "Linear model",
      kind: "lm" as const,
      value: fit,
    };

    registry.register(descriptor);
    descriptor.label = "Changed outside the registry";

    const [stored] = registry.list();
    expect(stored?.label).toBe("Linear model");
    expect(stored?.value).toBe(fit);
    expect(Object.isFrozen(stored)).toBe(true);
  });

  it("filters candidates by consumer-allowed model kinds", () => {
    const registry = createModelResultRegistry();
    const linear = { coefficients: [1] };
    const mixed = { coefficients: [2] };
    registry.register({ id: "lm-1", label: "Linear", kind: "lm", value: linear });
    registry.register({ id: "lmer-1", label: "Mixed", kind: "lmer", value: mixed });

    expect(registry.list(["lmer"]).map((entry) => entry.value)).toEqual([mixed]);
    expect(registry.list(["lm"]).map((entry) => entry.value)).toEqual([linear]);
  });

  it("rejects invalid descriptors and duplicate IDs", () => {
    const registry = createModelResultRegistry();
    expect(() => registry.register(null as never)).toThrow(/registration must be an object/);
    expect(() => registry.register({
      id: " ",
      label: "Model",
      kind: "lm",
      value: {},
    })).toThrow(/id must not be empty/);
    expect(() => registry.register({
      id: "bad-kind",
      label: "Model",
      kind: "unknown" as never,
      value: {},
    })).toThrow(/Unsupported model result kind/);
    expect(() => registry.register({
      id: "primitive",
      label: "Model",
      kind: "lm",
      value: 1 as never,
    })).toThrow(/original object reference/);

    const valid = { id: "same", label: "Model", kind: "lm" as const, value: {} };
    registry.register(valid);
    expect(() => registry.register(valid)).toThrow(/Duplicate model result id/);
  });

  it("accepts every declared emmeans fit and result kind", () => {
    const registry = createModelResultRegistry();
    for (const [index, kind] of EMMEANS_MODEL_RESULT_KINDS.entries()) {
      registry.register({
        id: "kind-" + index,
        label: kind,
        kind,
        value: { kind },
      });
    }
    expect(registry.list().map((entry) => entry.kind)).toEqual([...EMMEANS_MODEL_RESULT_KINDS]);
  });
});


describe("sample UI record adapter value contracts", () => {
  function runAdapter(
    adapter: import("../src/domRenderer.js").UiWidgetAdapter,
    source: string,
    initialValue: unknown = {},
  ): { value: unknown; validity: string; displayed: string } {
    let changed: unknown;
    let validity = "";
    let listener: (() => void) | undefined;
    const textarea = {
      rows: 0,
      disabled: false,
      value: "",
      setAttribute() {},
      addEventListener(_type: string, callback: () => void) { listener = callback; },
      setCustomValidity(message: string) { validity = message; },
      reportValidity() {},
    };
    const document = {
      createElement(tag: string) {
        if (tag !== "textarea") throw new Error("Unexpected element: " + tag);
        return textarea;
      },
    };
    adapter({
      document: document as unknown as Document,
      control: { path: "options.value", widget: "record-input", source: "test",
        label: "Record", help: "", required: false, order: 0 } as never,
      value: initialValue,
      disabled: false,
      onChange(value) { changed = value; },
    });
    textarea.value = source;
    listener?.();
    return {
      value: changed,
      validity,
      displayed: textarea.value,
    };
  }

  it("preserves grouping maps and validates numeric, pair, and matrix record shapes", () => {
    const grouping = runAdapter(
      createRecordInputAdapters("aggregate")["record-input"]!,
      '{"site":"hospital","arm":"treatment"}',
    );
    expect(grouping.value).toEqual({ site: "hospital", arm: "treatment" });
    expect(grouping.validity).toBe("");

    const numeric = runAdapter(
      createRecordInputAdapters("distSummary")["record-input"]!,
      '{"mean":2.5,"sd":1}',
    );
    expect(numeric.value).toEqual({ mean: 2.5, sd: 1 });
    expect(runAdapter(
      createRecordInputAdapters("nls")["record-input"]!,
      '{"start":null}',
    ).validity).toMatch(/finite number/);

    const pairs = runAdapter(
      createRecordInputAdapters("btm")["record-input"]!,
      '{"contest":["control","active"]}',
    );
    expect(pairs.value).toEqual({ contest: ["control", "active"] });
    expect(runAdapter(
      createRecordInputAdapters("btm")["record-input"]!,
      '{"contest":["only-one"]}',
    ).validity).toMatch(/two strings/);

    const matrices = runAdapter(
      createRecordInputAdapters("rmaMv")["record-input"]!,
      '{"study":{"names":["a","b"],"values":[[1,0.2],[0.2,1]]}}',
    );
    expect(matrices.value).toEqual({
      study: { names: ["a", "b"], values: [[1, 0.2], [0.2, 1]] },
    });
    expect(runAdapter(
      createRecordInputAdapters("rmaMv")["record-input"]!,
      '{"study":{"names":["a","a"],"values":[[1,0],[0,1]]}}',
    ).validity).toMatch(/must not repeat/);
  });

  it("resolves callback and time-operation registry IDs to original values", () => {
    const callback = (part: string) => part.toUpperCase();
    const callbackAdapter = createRecordInputAdapters("pivotLonger", {
      namesTransformCallbacks: { upper: callback },
    })["record-input"]!;
    const callbackResult = runAdapter(callbackAdapter, '{"name":"upper"}', { name: callback });
    expect(callbackResult.displayed).toContain('"upper"');
    expect(callbackResult.value).toEqual({ name: callback });
    expect((callbackResult.value as Record<string, (part: string) => string>).name!("x")).toBe("X");

    const operation = Object.freeze({ type: "tdc", value: "dose" });
    const operationAdapter = createRecordInputAdapters("tmerge", {
      timeOperations: { dose: operation },
    })["record-input"]!;
    const operationResult = runAdapter(operationAdapter, '{"dose":"dose"}', { dose: operation });
    expect(operationResult.value).toEqual({ dose: operation });
    expect((operationResult.value as Record<string, unknown>).dose).toBe(operation);
  });

  it("rejects unregistered callback / operation IDs without changing the value", () => {
    const callback = (part: string) => part;
    const callbackAdapter = createRecordInputAdapters("pivotLonger", {
      namesTransformCallbacks: { identity: callback },
    })["record-input"]!;
    expect(runAdapter(callbackAdapter, '{"name":"missing"}').validity).toMatch(/registered callback/);

    const operationAdapter = createRecordInputAdapters("tmerge", {
      timeOperations: { valid: {} },
    })["record-input"]!;
    expect(runAdapter(operationAdapter, '{"name":"missing"}').validity).toMatch(/registered operation/);
  });

  it("rejects non-object JSON and malformed JSON without emitting a replacement value", () => {
    const adapter = createRecordInputAdapters("aggregate")["record-input"]!;
    for (const source of ["null", "[]", '"text"', "{"]) {
      const result = runAdapter(adapter, source, { previous: true });
      expect(result.value).toBeUndefined();
      expect(result.validity.length).toBeGreaterThan(0);
    }
  });
});


describe("sample UI registry adapter serialization keys", () => {
  function renderInitialValue(
    adapter: import("../src/domRenderer.js").UiWidgetAdapter,
    value: unknown,
  ): string {
    const textarea = {
      rows: 0,
      disabled: false,
      value: "",
      setAttribute() {},
      addEventListener() {},
      setCustomValidity() {},
      reportValidity() {},
    };
    const document = {
      createElement(tag: string) {
        if (tag !== "textarea") throw new Error("Unexpected element: " + tag);
        return textarea;
      },
    };
    adapter({
      document: document as unknown as Document,
      control: { path: "options.value", widget: "record-input", source: "test",
        label: "Record", help: "", required: false, order: 0 } as never,
      value,
      disabled: false,
      onChange() {},
    });
    return textarea.value;
  }

  it("serializes __proto__ as an ordinary callback-map key", () => {
    const callback = (part: string) => part;
    const callbacks = Object.create(null) as Record<string, typeof callback>;
    callbacks.identity = callback;
    const adapter = createRecordInputAdapters("pivotLonger", {
      namesTransformCallbacks: callbacks,
    })["record-input"]!;
    const value = Object.create(null) as Record<string, typeof callback>;
    value["__proto__"] = callback;
    expect(renderInitialValue(adapter, value)).toBe('{\n  "__proto__": "identity"\n}');
  });

  it("serializes __proto__ as an ordinary time-operation-map key", () => {
    const operation = Object.freeze({ type: "tdc" });
    const operations = Object.create(null) as Record<string, unknown>;
    operations.identity = operation;
    const adapter = createRecordInputAdapters("tmerge", {
      timeOperations: operations,
    })["record-input"]!;
    const value = Object.create(null) as Record<string, unknown>;
    value["__proto__"] = operation;
    expect(renderInitialValue(adapter, value)).toBe('{\n  "__proto__": "identity"\n}');
  });
});


describe("sample UI consumer-specific model kind allowlists", () => {
  it("distinguishes fitted-model-only consumers from grid-capable consumers", () => {
    const registry = createModelResultRegistry();
    const fit = {};
    const prepared = {};
    const grid = {};
    registry.register({ id: "fit", label: "Fit", kind: "lmer", value: fit });
    registry.register({ id: "prepared", label: "Prepared meta-analysis", kind: "emmprep", value: prepared });
    registry.register({ id: "grid", label: "Reference grid", kind: "emmGrid", value: grid });

    expect(registry.list(EMTRENDS_FIT_KINDS).map((entry) => entry.value)).toEqual([fit, prepared]);
    expect(registry.list(REF_GRID_FIT_KINDS).map((entry) => entry.value)).toEqual([fit, prepared]);
    expect(registry.list(EMMEANS_MODEL_RESULT_KINDS).map((entry) => entry.value)).toEqual([fit, prepared, grid]);
    expect(registry.list(JOINT_TESTS_OBJECT_KINDS).map((entry) => entry.value)).toEqual([fit, prepared, grid]);
  });
});


describe("sample UI analysis matrix adapter dispatch", () => {
  it("binds each registered function path to its own default and preserves edited matrices", () => {
    const cases = [
      ["cov2cor", "V"],
      ["covWt", "x"],
      ["glm", "x"],
      ["mahalanobis", "cov"],
      ["mauchlyTest", "y"],
      ["mvrnorm", "Sigma"],
      ["promax", "x"],
      ["rWishart", "sigma"],
      ["princomp", "x"],
      ["varimax", "x"],
    ] as const;

    for (const [functionName, path] of cases) {
      const initial = [[1, 0], [0, 1]];
      const edited = [[2, 0.25], [0.25, 3]];
      const defaults = { [path]: initial };
      const adapter = createAnalysisMatrixAdapters(functionName, defaults)["matrix-picker"]!;
      const textarea = {
        rows: 0,
        disabled: false,
        value: "",
        setAttribute() {},
        addEventListener(_type: string, callback: () => void) { listener = callback; },
        setCustomValidity(message: string) { validity = message; },
        reportValidity() {},
      };
      let listener: (() => void) | undefined;
      let validity = "";
      let changed: unknown;
      const document = {
        createElement(tag: string) {
          if (tag !== "textarea") throw new Error("Unexpected element: " + tag);
          return textarea;
        },
      };
      adapter({
        document: document as unknown as Document,
        control: { path, widget: "matrix-picker", source: "test", label: path,
          help: "", required: true, order: 0 } as never,
        value: initial,
        disabled: false,
        onChange(value) { changed = value; },
      });

      expect(JSON.parse(textarea.value)).toEqual(initial);
      textarea.value = JSON.stringify(edited);
      listener?.();
      expect(validity).toBe("");
      expect(changed).toEqual(edited);
    }
  });

  it("rejects a control path that does not belong to the selected function", () => {
    const adapter = createAnalysisMatrixAdapters("mvrnorm", { Sigma: [[1]] })["matrix-picker"]!;
    const document = {
      createElement() {
        throw new Error("The path should be rejected before a widget is created.");
      },
    };
    expect(() => adapter({
      document: document as unknown as Document,
      control: { path: "x", widget: "matrix-picker", source: "test", label: "x",
        help: "", required: true, order: 0 } as never,
      value: [[1]],
      disabled: false,
      onChange() {},
    })).toThrow(/No matrix adapter path is registered/);
  });
});


describe("sample UI emmeans consumer picker contract map", () => {
  it("routes each family consumer to its public-contract allowlist", () => {
    expect(EMMEANS_CONSUMER_MODEL_KINDS.emmeans).toEqual(EMMEANS_MODEL_RESULT_KINDS);
    expect(EMMEANS_CONSUMER_MODEL_KINDS.emtrends).toEqual(EMTRENDS_FIT_KINDS);
    expect(EMMEANS_CONSUMER_MODEL_KINDS.refGrid).toEqual(REF_GRID_FIT_KINDS);
    expect(EMMEANS_CONSUMER_MODEL_KINDS.jointTests).toEqual(JOINT_TESTS_OBJECT_KINDS);
    expect(EMMEANS_CONSUMER_MODEL_KINDS.emtrends).not.toContain("emmGrid");
    expect(EMMEANS_CONSUMER_MODEL_KINDS.refGrid).not.toContain("emmGrid");
  });
});


describe("sample UI princomp covariance matrix control", () => {
  it("routes options.covmat through the shared matrix adapter without pre-populating it", () => {
    const adapter = createAnalysisMatrixAdapters("princomp", {
      x: [[1, 2], [3, 4]],
    })["matrix-picker"]!;
    const textarea = {
      rows: 0,
      disabled: false,
      value: "",
      setAttribute() {},
      addEventListener(_type: string, callback: () => void) { listener = callback; },
      setCustomValidity(message: string) { validity = message; },
      reportValidity() {},
    };
    let listener: (() => void) | undefined;
    let validity = "invalid";
    let changed: unknown;
    const document = {
      createElement(tag: string) {
        if (tag !== "textarea") throw new Error("Unexpected element: " + tag);
        return textarea;
      },
    };
    adapter({
      document: document as unknown as Document,
      control: { path: "options.covmat", widget: "matrix-picker", source: "test",
        label: "Covariance matrix", help: "", required: false, order: 0 } as never,
      value: undefined,
      disabled: false,
      onChange(value) { changed = value; },
    });
    expect(textarea.value).toBe("");
    textarea.value = "[[2, 0.5], [0.5, 1]]";
    listener?.();
    expect(validity).toBe("");
    expect(changed).toEqual([[2, 0.5], [0.5, 1]]);
  });
});


describe("sample UI optional matrix control omission", () => {
  it("keeps an untouched optional princomp covariance matrix omitted", () => {
    const adapter = createAnalysisMatrixAdapters("princomp", { x: [[1, 2], [3, 4]] })["matrix-picker"]!;
    const textarea = {
      rows: 0,
      disabled: false,
      value: "",
      setAttribute() {},
      addEventListener(_type: string, callback: () => void) { listener = callback; },
      setCustomValidity(message: string) { validity = message; },
      reportValidity() {},
    };
    let listener: (() => void) | undefined;
    let validity = "invalid";
    let changed: unknown = "not-called";
    const document = {
      createElement(tag: string) {
        if (tag !== "textarea") throw new Error("Unexpected element: " + tag);
        return textarea;
      },
    };
    adapter({
      document: document as unknown as Document,
      control: { path: "options.covmat", widget: "matrix-picker", source: "test",
        label: "Covariance matrix", help: "", required: false, order: 0 } as never,
      value: undefined,
      disabled: false,
      onChange(value) { changed = value; },
    });
    expect(textarea.value).toBe("");
    textarea.value = "";
    listener?.();
    expect(validity).toBe("");
    expect(changed).toBeUndefined();
  });
});


describe("sample UI lm consumer model kind allowlists", () => {
  it("limits lm confidence intervals and predictions to lm result objects", () => {
    const registry = createModelResultRegistry();
    const lmFit = {};
    const lmerFit = {};
    registry.register({ id: "lm", label: "Linear model", kind: "lm", value: lmFit });
    registry.register({ id: "lmer", label: "Mixed model", kind: "lmer", value: lmerFit });

    expect(registry.list(LM_CONSUMER_MODEL_KINDS.confint).map((entry) => entry.value)).toEqual([lmFit]);
    expect(registry.list(LM_CONSUMER_MODEL_KINDS.predict).map((entry) => entry.value)).toEqual([lmFit]);
    expect(LM_CONSUMER_MODEL_KINDS.confint).toEqual(["lm"]);
    expect(LM_CONSUMER_MODEL_KINDS.predict).toEqual(["lm"]);
  });
});


describe("sample UI GLM consumer model kind allowlists", () => {
  it("limits each GLM result consumer to GlmResult objects", () => {
    const registry = createModelResultRegistry();
    const glmFit = {};
    const lmFit = {};
    registry.register({ id: "glm", label: "Generalized linear model", kind: "glm", value: glmFit });
    registry.register({ id: "lm", label: "Linear model", kind: "lm", value: lmFit });

    for (const allowedKinds of Object.values(GLM_CONSUMER_MODEL_KINDS)) {
      expect(registry.list(allowedKinds).map((entry) => entry.value)).toEqual([glmFit]);
      expect(allowedKinds).toEqual(["glm"]);
    }
  });
});


describe("sample UI mixed-model consumer model kind allowlists", () => {
  it("keeps lmer and glmer result consumers on their matching fit kinds", () => {
    const registry = createModelResultRegistry();
    const lmerFit = {};
    const glmerFit = {};
    const glmFit = {};
    registry.register({ id: "lmer", label: "Linear mixed model", kind: "lmer", value: lmerFit });
    registry.register({ id: "glmer", label: "Generalized linear mixed model", kind: "glmer", value: glmerFit });
    registry.register({ id: "glm", label: "Generalized linear model", kind: "glm", value: glmFit });

    for (const allowedKinds of Object.values(LMER_CONSUMER_MODEL_KINDS)) {
      expect(registry.list(allowedKinds).map((entry) => entry.value)).toEqual([lmerFit]);
      expect(allowedKinds).toEqual(["lmer"]);
    }
    for (const allowedKinds of Object.values(GLMER_CONSUMER_MODEL_KINDS)) {
      expect(registry.list(allowedKinds).map((entry) => entry.value)).toEqual([glmerFit]);
      expect(allowedKinds).toEqual(["glmer"]);
    }
    expect(registry.list(LMER_COMPARISON_MODEL_KINDS).map((entry) => entry.value)).toEqual([lmerFit]);
    expect(registry.list(GLMER_COMPARISON_MODEL_KINDS).map((entry) => entry.value)).toEqual([lmerFit, glmerFit, glmFit]);
  });
});


describe("sample UI ordinal and survival model consumer allowlists", () => {
  it("filters clm, clmm, polr, coxph, and coxme consumers by fit kind", () => {
    const registry = createModelResultRegistry();
    const values = {
      clm: {}, clmm: {}, polr: {}, coxph: {}, coxme: {},
    };
    for (const kind of Object.keys(values) as Array<keyof typeof values>) {
      registry.register({ id: kind, label: kind, kind, value: values[kind] });
    }

    const groups = [
      [CLM_CONSUMER_MODEL_KINDS, "clm"],
      [CLMM_CONSUMER_MODEL_KINDS, "clmm"],
      [POLR_CONSUMER_MODEL_KINDS, "polr"],
      [COXPH_CONSUMER_MODEL_KINDS, "coxph"],
      [COXME_CONSUMER_MODEL_KINDS, "coxme"],
    ] as const;
    for (const [consumers, kind] of groups) {
      for (const allowedKinds of Object.values(consumers)) {
        expect(registry.list(allowedKinds).map((entry) => entry.value)).toEqual([values[kind]]);
        expect(allowedKinds).toEqual([kind]);
      }
    }
  });
});


describe("sample UI ANOVA and MANOVA model consumer allowlists", () => {
  it("keeps linear, aov, and manova result kinds distinct", () => {
    const registry = createModelResultRegistry();
    const lmFit = {};
    const aovFit = {};
    const manovaFit = {};
    registry.register({ id: "lm", label: "Linear model", kind: "lm", value: lmFit });
    registry.register({ id: "aov", label: "ANOVA model", kind: "aov", value: aovFit });
    registry.register({ id: "manova", label: "Multivariate ANOVA", kind: "manova", value: manovaFit });

    expect(registry.list(ANOVA_CONSUMER_MODEL_KINDS.aovSummary).map((entry) => entry.value)).toEqual([lmFit, aovFit]);
    expect(registry.list(ANOVA_CONSUMER_MODEL_KINDS.proj).map((entry) => entry.value)).toEqual([lmFit, aovFit]);
    expect(registry.list(MANOVA_CONSUMER_MODEL_KINDS.manovaSummary).map((entry) => entry.value)).toEqual([manovaFit]);
  });
});


describe("sample UI typed model-result kind resolver", () => {
  it("resolves named result types and unions without widening broad or array types", () => {
    expect(modelResultKindsFromTypeText("LmResult")).toEqual(["lm"]);
    expect(modelResultKindsFromTypeText("PrincompResult")).toEqual(["princomp"]);
    expect(modelResultKindsFromTypeText("AovStrataFit | LmFormulaResult")).toEqual(["aov", "lm"]);
    expect(modelResultKindsFromTypeText("GlmnetScalarResult | GlmnetMultinomialResult")).toEqual(["glmnet"]);
    expect(modelResultKindsFromTypeText("object")).toBeUndefined();
    expect(modelResultKindsFromTypeText("UnknownFitResult")).toBeUndefined();
    expect(modelResultKindsFromTypeText("readonly (GlmerResult | LmerResult | GlmResult)[]")).toBeUndefined();
  });

  it("accepts application result kinds outside the emmeans fit set", () => {
    const registry = createModelResultRegistry();
    const beta = {};
    const nonlinear = {};
    registry.register({ id: "beta", label: "Beta regression", kind: "betareg", value: beta });
    registry.register({ id: "nls", label: "Nonlinear least squares", kind: "nls", value: nonlinear });
    expect(registry.list(["betareg"]).map((entry) => entry.value)).toEqual([beta]);
    expect(registry.list(["nls"]).map((entry) => entry.value)).toEqual([nonlinear]);
    expect(APP_MODEL_RESULT_KINDS).toContain("betareg");
    expect(APP_MODEL_RESULT_KINDS).toContain("nls");
  });
});


describe("sample UI model result type alias registry completeness", () => {
  it("resolves every registered public result type alias to a supported app kind", () => {
    for (const [typeName, kind] of Object.entries(MODEL_RESULT_KIND_BY_TYPE)) {
      expect(modelResultKindsFromTypeText(typeName)).toEqual([kind]);
      expect(APP_MODEL_RESULT_KINDS).toContain(kind);
    }
  });
});


describe("sample UI single-fit result picker adapter", () => {
  it("filters by consumer kind and returns the selected original object reference", () => {
    const lmerFit = { fit: "lmer" };
    const glmerFit = { fit: "glmer" };
    const models = [
      { id: "lmer-1", label: "Linear mixed model", kind: "lmer", value: lmerFit },
      { id: "glmer-1", label: "Generalized mixed model", kind: "glmer", value: glmerFit },
    ];
    const options: Array<{ value: string; textContent: string; selected: boolean }> = [];
    let listener: (() => void) | undefined;
    let changed: unknown = undefined;
    const select = {
      disabled: false,
      value: "",
      append(option: { value: string; textContent: string; selected: boolean }) { options.push(option); },
      addEventListener(_type: string, callback: () => void) { listener = callback; },
    };
    const document = {
      createElement(tag: string) {
        if (tag === "select") return select;
        if (tag === "option") return { value: "", textContent: "", selected: false };
        throw new Error("Unexpected element: " + tag);
      },
    };
    const adapter = createModelResultPickerAdapter(
      () => models,
      ["lmer"],
      "Choose a fitted model",
    );
    adapter({
      document: document as unknown as Document,
      control: { path: "object", widget: "model-result-picker", source: "test",
        label: "Fitted model", help: "", required: true, order: 0 } as never,
      value: undefined,
      disabled: false,
      onChange(value) { changed = value; },
    });

    expect(options.map((option) => option.value)).toEqual(["", "lmer-1"]);
    expect(options[0]?.textContent).toBe("Choose a fitted model");
    expect(options[1]?.selected).toBe(false);
    select.value = "lmer-1";
    listener?.();
    expect(changed).toBe(lmerFit);
    expect(changed).not.toBe("lmer-1");
  });

  it("retains an already selected fit by object identity", () => {
    const fit = {};
    const options: Array<{ value: string; textContent: string; selected: boolean }> = [];
    const select = {
      disabled: false,
      value: "",
      append(option: { value: string; textContent: string; selected: boolean }) { options.push(option); },
      addEventListener() {},
    };
    const document = {
      createElement(tag: string) {
        if (tag === "select") return select;
        if (tag === "option") return { value: "", textContent: "", selected: false };
        throw new Error("Unexpected element: " + tag);
      },
    };
    createModelResultPickerAdapter(
      [{ id: "fit-1", label: "Fit", kind: "lmer", value: fit }],
      ["lmer"],
      "Choose",
    )({
      document: document as unknown as Document,
      control: { path: "object", widget: "model-result-picker", source: "test",
        label: "Fit", help: "", required: true, order: 0 } as never,
      value: fit,
      disabled: false,
      onChange() {},
    });
    expect(options[1]?.selected).toBe(true);
  });
});

describe("sample UI multi-fit result picker adapter", () => {
  it("filters by allowed kinds, preserves object identity, and enforces minimum selection", () => {
    const lmerFit = {};
    const glmerFit = {};
    const glmFit = {};
    const lmFit = {};
    const models = [
      { id: "lmer", label: "Lmer fit", kind: "lmer", value: lmerFit },
      { id: "glmer", label: "Glmer fit", kind: "glmer", value: glmerFit },
      { id: "glm", label: "Glm fit", kind: "glm", value: glmFit },
      { id: "lm", label: "Lm fit", kind: "lm", value: lmFit },
    ];
    const options: Array<{ value: string; textContent: string; selected: boolean }> = [];
    let listener: (() => void) | undefined;
    let validity = "";
    let changed: unknown;
    const select = {
      multiple: false,
      size: 0,
      disabled: false,
      title: "",
      selectedOptions: [] as Array<{ value: string }>,
      setAttribute() {},
      append(option: { value: string; textContent: string; selected: boolean }) {
        options.push(option);
      },
      addEventListener(_type: string, callback: () => void) { listener = callback; },
      setCustomValidity(message: string) { validity = message; },
    };
    Object.defineProperty(select, "selectedOptions", {
      get: () => options.filter((option) => option.selected),
    });
    const document = {
      createElement(tag: string) {
        if (tag === "select") return select;
        if (tag === "option") return { value: "", textContent: "", selected: false };
        throw new Error("Unexpected element: " + tag);
      },
    };
    const adapter = createModelResultMultiPickerAdapter(
      models,
      ["lmer", "glmer", "glm"],
      2,
    );
    adapter({
      document: document as unknown as Document,
      control: { path: "fit", widget: "model-result-picker", source: "test",
        label: "Model fits", help: "", required: true, order: 0 } as never,
      value: [lmerFit],
      disabled: false,
      onChange(value) { changed = value; },
    });

    expect(select.multiple).toBe(true);
    expect(options.map((option) => option.value)).toEqual(["lmer", "glmer", "glm"]);
    expect(validity).toContain("2 fitted results");
    expect(changed).toBeUndefined();
    options.find((option) => option.value === "glmer")!.selected = true;
    options.find((option) => option.value === "glm")!.selected = true;
    listener?.();
    expect(validity).toBe("");
    expect(changed).toEqual([lmerFit, glmerFit, glmFit]);
    expect((changed as object[])[0]).toBe(lmerFit);
    expect((changed as object[])[1]).toBe(glmerFit);
    expect((changed as object[])[2]).toBe(glmFit);
  });
});


describe("extended typed model-result consumer coverage", () => {
  it("maps the remaining regression and meta-analysis families to exact fit kinds", () => {
    expect(BETAREG_CONSUMER_MODEL_KINDS.betaregPredict).toEqual(["betareg"]);
    expect(NLS_CONSUMER_MODEL_KINDS.nlsAnova).toEqual(["nls"]);
    expect(NLS_COMPARISON_MODEL_KINDS).toEqual(["nls"]);
    expect(MULTINOM_CONSUMER_MODEL_KINDS.multinomPredict).toEqual(["multinom"]);
    expect(MULTINOM_COMPARISON_MODEL_KINDS).toEqual(["multinom"]);
    expect(RLM_CONSUMER_MODEL_KINDS).toEqual({ rlmSummary: ["rlm"], rlmVcov: ["rlm"] });
    expect(RQ_CONSUMER_MODEL_KINDS.rqAnova).toEqual(["rq"]);
    expect(GLMNET_CONSUMER_MODEL_KINDS).toEqual({
      glmnetCoef: ["glmnet"],
      glmnetPredict: ["glmnet"],
    });
    expect(META_MODEL_CONSUMER_MODEL_KINDS.robustRma).toEqual(["rma", "rmaMv"]);
    expect(META_MODEL_CONSUMER_MODEL_KINDS.predictRmaMv).toEqual(["rmaMv"]);
  });

  it("maps time-series, clustering, distance, and decomposition results by consumer", () => {
    expect(TIME_SERIES_CONSUMER_MODEL_KINDS.tsdiag).toEqual(["structTS", "arima"]);
    expect(TIME_SERIES_CONSUMER_MODEL_KINDS.forecastFromArima).toEqual(["forecastArima"]);
    expect(CLUSTERING_CONSUMER_MODEL_KINDS.cutree).toEqual(["hclust"]);
    expect(CLUSTERING_CONSUMER_MODEL_KINDS.ldaPredict).toEqual(["lda"]);
    expect(DISTANCE_CONSUMER_MODEL_KINDS).toEqual({
      hclust: ["dist"],
      cmdscale: ["dist"],
      isoMDS: ["dist"],
      sammon: ["dist"],
    });
    expect(MSTL_CONSUMER_MODEL_KINDS.seasadj).toEqual(["mstl"]);
  });

  it("resolves additional public result types and accepts the new registry kinds", () => {
    expect(modelResultKindsFromTypeText("DistResult")).toEqual(["dist"]);
    expect(modelResultKindsFromTypeText("MstlResult")).toEqual(["mstl"]);
    expect(modelResultKindsFromTypeText("StructTSResult | ArimaResult")).toEqual(["structTS", "arima"]);
    expect(modelResultKindsFromTypeText("RmaResult | RmaMvResult")).toEqual(["rma", "rmaMv"]);
    expect((APP_MODEL_RESULT_KINDS as readonly string[])).toContain("dist");
    expect((APP_MODEL_RESULT_KINDS as readonly string[])).toContain("mstl");

    const registry = createModelResultRegistry();
    const distance = { values: [1], size: 2, labels: null, method: null, diag: false, upper: false, warnings: [] };
    const decomposition = { data: [1, 2], trend: [1, 2], remainder: [0, 0] };
    registry.register({ id: "dist-1", label: "Dissimilarity", kind: "dist", value: distance });
    registry.register({ id: "mstl-1", label: "Seasonal decomposition", kind: "mstl", value: decomposition });
    expect(registry.list(DISTANCE_CONSUMER_MODEL_KINDS.hclust).map((item) => item.value)).toEqual([distance]);
    expect(registry.list(MSTL_CONSUMER_MODEL_KINDS.seasadj).map((item) => item.value)).toEqual([decomposition]);
  });
});
