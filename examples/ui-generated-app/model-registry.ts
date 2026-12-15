/**
 * Application-owned registry for typed statistical results and consumer-specific UI pickers. Original object identity is preserved.
 *
 * Values are deliberately kept as object references: fitted models may contain
 * non-serializable state and must not be cloned or JSON-encoded.
 */
export const EMMEANS_FIT_KINDS = [
  "lm", "aov", "glm", "manova", "lmer", "glmer", "clm", "clmm", "polr", "coxph", "coxme",
] as const;

/** emmeans accepts a fitted model, an emmprep result, or an existing EmmGrid. */
export const EMMEANS_OBJECT_KINDS = [
  ...EMMEANS_FIT_KINDS,
  "emmprep",
  "emmGrid",
] as const;

/** Backward-compatible name used by the existing sample. */
export const EMMEANS_MODEL_RESULT_KINDS = EMMEANS_OBJECT_KINDS;

/** emtrends / refGrid accept fitted models and emmprep results, but not an existing EmmGrid. */
export const EMTRENDS_FIT_KINDS = [...EMMEANS_FIT_KINDS, "emmprep"] as const;
export const REF_GRID_FIT_KINDS = EMTRENDS_FIT_KINDS;

/** jointTests accepts either a fitted model, emmprep result, or an existing EmmGrid. */
export const JOINT_TESTS_OBJECT_KINDS = EMMEANS_OBJECT_KINDS;

/** One authoritative allowlist per public emmeans-family consumer. */
export const EMMEANS_CONSUMER_MODEL_KINDS = {
  emmeans: EMMEANS_OBJECT_KINDS,
  emtrends: EMTRENDS_FIT_KINDS,
  refGrid: REF_GRID_FIT_KINDS,
  jointTests: JOINT_TESTS_OBJECT_KINDS,
  emmipData: EMMEANS_OBJECT_KINDS,
} as const;

/**
 * naResid consumes a fitted model's optional naAction metadata. Keep the
 * picker limited to fitted results, excluding EmmGrid/emmprep and plot-only
 * objects that are not model fits.
 */
export const NA_RESID_FIT_KINDS = [
  ...EMMEANS_FIT_KINDS,
  "ar", "arima", "betareg", "btm", "crr", "ets",
  "free1way", "gee", "glmnet", "hclust", "holtWinters", "lda", "loglm",
  "loess", "mle", "multinom", "naiveBayes", "netmeta", "nls", "ppr",
  "prcomp", "princomp", "rlm", "rma", "rmaMh", "rmaMv", "rq",
  "smoothSpline", "stlm", "structTS", "survfit", "survreg", "tobit",
] as const satisfies readonly AppModelResultKind[];

export const NA_RESID_CONSUMER_MODEL_KINDS = {
  naResid: NA_RESID_FIT_KINDS,
} as const;

export const APP_MODEL_RESULT_KINDS = [
  ...EMMEANS_MODEL_RESULT_KINDS,
  "ar", "arima", "betareg", "blandAltman", "dist", "btm", "crr", "cuminc", "cusum",
  "ets", "ewma", "forecastArima", "free1way", "gee", "glmnet", "hclust",
  "holtWinters", "lda", "loglm", "loess", "mle", "multinom", "mstl", "naiveBayes",
  "netgraph", "netmeta", "nls", "ppr", "prcomp", "princomp", "qcc", "rlm",
  "rma", "rmaMh", "rmaMv", "roc", "rq", "smoothSpline", "splineBasis", "stlm",
  "structTS", "survfit", "survreg", "tobit",
] as const;

export type EmmeansFitKind = (typeof EMMEANS_FIT_KINDS)[number];
export type EmmeansModelResultKind = (typeof EMMEANS_MODEL_RESULT_KINDS)[number];
export type AppModelResultKind = (typeof APP_MODEL_RESULT_KINDS)[number];

export interface AppModelResult {
  readonly id: string;
  readonly label: string;
  readonly kind: AppModelResultKind;
  readonly value: object;
}

export interface ModelResultRegistry {
  register(result: AppModelResult): void;
  list(allowedKinds?: readonly AppModelResultKind[]): readonly AppModelResult[];
  /**
   * The kind of a registered fitted object: the name of the rStats.js function that produced it, which is the
   * `fitClass` of the metadata's conditions (undefined for an object the registry does not hold).
   */
  fitClassOf(value: unknown): AppModelResultKind | undefined;
}

/** Map exact public TypeScript result types to app-owned registry kinds. */
export const MODEL_RESULT_KIND_BY_TYPE = {
  LmResult: "lm",
  LmFormulaResult: "lm",
  AovStrataFit: "aov",
  ArimaResult: "arima",
  BetaregResult: "betareg",
  PrcompResult: "prcomp",
  BlandAltmanResult: "blandAltman",
  GlmerResult: "glmer",
  LmerResult: "lmer",
  BtmResult: "btm",
  ClmResult: "clm",
  ClmmResult: "clmm",
  RmaResult: "rma",
  RmaMvResult: "rmaMv",
  CoxmeResult: "coxme",
  CoxphFormulaResult: "coxph",
  CoxphResult: "coxph",
  CumincResult: "cuminc",
  DistResult: "dist",
  CusumResult: "cusum",
  NetmetaResult: "netmeta",
  HclustFit: "hclust",
  EwmaResult: "ewma",
  EtsResult: "ets",
  ForecastArimaResult: "forecastArima",
  StlmResult: "stlm",
  Free1wayResult: "free1way",
  GeeResult: "gee",
  GlmResult: "glm",
  GlmnetScalarResult: "glmnet",
  GlmnetMultinomialResult: "glmnet",
  RmaMhResult: "rmaMh",
  LdaFit: "lda",
  LoglmResult: "loglm",
  ManovaFit: "manova",
  MleFit: "mle",
  MultinomResult: "multinom",
  MstlResult: "mstl",
  NaiveBayesFit: "naiveBayes",
  NetgraphInput: "netgraph",
  NlsResult: "nls",
  PolrResult: "polr",
  PprResult: "ppr",
  ArResult: "ar",
  SplineBasis: "splineBasis",
  CrrResult: "crr",
  HoltWintersResult: "holtWinters",
  LoessResult: "loess",
  SmoothSplineResult: "smoothSpline",
  PrincompResult: "princomp",
  QccResult: "qcc",
  RlmResult: "rlm",
  RocResult: "roc",
  RqResult: "rq",
  SurvfitResult: "survfit",
  SurvregResult: "survreg",
  TobitResult: "tobit",
  StructTSResult: "structTS",
} as const satisfies Record<string, AppModelResultKind>;

/**
 * Return compatible registry kinds for a simple named result type or union.
 * Broad or complex types (for example object or an array-of-fits overload)
 * return undefined so the caller must provide an explicit consumer contract.
 */
export function modelResultKindsFromTypeText(typeText: string): readonly AppModelResultKind[] | undefined {
  const names = typeText.split("|").map((part) => part.trim());
  if (names.length === 0 || names.some((name) => !Object.hasOwn(MODEL_RESULT_KIND_BY_TYPE, name))) {
    return undefined;
  }
  return [...new Set(names.map((name) =>
    MODEL_RESULT_KIND_BY_TYPE[name as keyof typeof MODEL_RESULT_KIND_BY_TYPE]))];
}

export function createModelResultRegistry(): ModelResultRegistry {
  const entries: AppModelResult[] = [];
  const ids = new Set<string>();

  return {
    register(result) {
      if (result === null || typeof result !== "object") {
        throw new TypeError("Model result registration must be an object.");
      }
      if (typeof result.id !== "string" || !result.id.trim()) {
        throw new Error("Model result id must not be empty.");
      }
      if (typeof result.label !== "string" || !result.label.trim()) {
        throw new Error("Model result label must not be empty.");
      }
      if (!(APP_MODEL_RESULT_KINDS as readonly string[]).includes(result.kind)) {
        throw new Error("Unsupported model result kind: " + String(result.kind));
      }
      if (result.value === null || typeof result.value !== "object") {
        throw new TypeError("Model result value must be the original object reference.");
      }
      if (ids.has(result.id)) throw new Error("Duplicate model result id: " + result.id);
      ids.add(result.id);
      // Freeze only the registry descriptor; preserve the exact fitted-object reference.
      entries.push(Object.freeze({ ...result }));
    },
    list(allowedKinds) {
      return allowedKinds
        ? entries.filter((entry) => allowedKinds.includes(entry.kind))
        : entries.slice();
    },
    fitClassOf(value) {
      return entries.find((entry) => entry.value === value)?.kind;
    },
  };
}



/** The public lm-family consumers below accept an LmResult object. */
export const LM_CONSUMER_MODEL_KINDS = {
  confint: ["lm"],
  predict: ["lm"],
  lmCooksDistance: ["lm"],
  lmCovratio: ["lm"],
  lmDfbeta: ["lm"],
  lmDfbetas: ["lm"],
  lmDffits: ["lm"],
  lmDiagnosticsData: ["lm"],
  lmHatvalues: ["lm"],
  lmInfluence: ["lm"],
  lmInfluenceMeasures: ["lm"],
  lmRstandard: ["lm"],
  lmRstudent: ["lm"],
  predictionBandData: ["lm"],
} as const;


/** The documented GLM result consumers accept the original GlmResult object. */
export const GLM_CONSUMER_MODEL_KINDS = {
  glmSummary: ["glm"],
  glmResiduals: ["glm"],
  glmHatvalues: ["glm"],
  glmRstandard: ["glm"],
  glmCooksDistance: ["glm"],
  glmPredict: ["glm"],
  glmCovratio: ["glm"],
  glmDfbeta: ["glm"],
  glmDfbetas: ["glm"],
  glmDffits: ["glm"],
  glmInfluence: ["glm"],
  glmInfluenceMeasures: ["glm"],
  glmRstudent: ["glm"],
  thetaMd: ["glm"],
  thetaMl: ["glm"],
  thetaMm: ["glm"],
} as const;


/** Single-result LmerResult consumers. The lmerAnova comparison overload is listed separately. */
export const LMER_CONSUMER_MODEL_KINDS = {
  bootMerLmer: ["lmer"],
  confintLmer: ["lmer"],
  kenwardRoger: ["lmer"],
  lmerPredict: ["lmer"],
  lmerAnovaSingle: ["lmer"],
  lmerSummary: ["lmer"],
  lmerContest: ["lmer"],
  simulateLmer: ["lmer"],
} as const;

/** Single-result GlmerResult consumers. The comparison overload is a separate multi-fit contract. */
export const GLMER_CONSUMER_MODEL_KINDS = {
  bootMerGlmer: ["glmer"],
  confintGlmer: ["glmer"],
  glmerPredict: ["glmer"],
  glmerAnovaSingle: ["glmer"],
  glmerSummary: ["glmer"],
  simulateGlmer: ["glmer"],
} as const;

/** glmerAnova's array overload accepts a mix of GlmerResult, LmerResult, and GlmResult. */
export const GLMER_COMPARISON_MODEL_KINDS = ["glmer", "lmer", "glm"] as const;

/** lmerAnova's array overload accepts at least two LmerResult objects. */
export const LMER_COMPARISON_MODEL_KINDS = ["lmer"] as const;


/** Ordinal-model consumers are filtered by the exact fit class accepted by each public function. */
export const CLM_CONSUMER_MODEL_KINDS = {
  clmAnova: ["clm"],
  clmConfint: ["clm"],
  clmNominalTest: ["clm"],
  clmPredict: ["clm"],
  clmScaleTest: ["clm"],
  clmSummary: ["clm"],
  clmVcov: ["clm"],
} as const;

export const CLMM_CONSUMER_MODEL_KINDS = {
  clmmPredict: ["clmm"],
  clmmSummary: ["clmm"],
  clmmVcov: ["clmm"],
} as const;

export const POLR_CONSUMER_MODEL_KINDS = {
  polrConfint: ["polr"],
  polrPredict: ["polr"],
  polrSummary: ["polr"],
  polrVcov: ["polr"],
} as const;

/** Survival-model result consumers keep coxph and coxme fits distinct. */
export const COXPH_CONSUMER_MODEL_KINDS = {
  coxphForestData: ["coxph"],
  coxphResiduals: ["coxph"],
  coxZph: ["coxph"],
  survfit: ["coxph"],
  survfitCoxph: ["coxph"],
} as const;

export const COXME_CONSUMER_MODEL_KINDS = {
  coxmePredict: ["coxme"],
} as const;


/** Linear-model and ANOVA consumers, including overloads that accept both fit classes. */
export const ANOVA_CONSUMER_MODEL_KINDS = {
  alias: ["lm"],
  anova: ["lm"],
  Anova: ["lm"],
  aovSummary: ["aov", "lm"],
  dummyCoef: ["lm"],
  proj: ["lm", "aov"],
} as const;

export const MANOVA_CONSUMER_MODEL_KINDS = {
  manovaSummary: ["manova"],
} as const;


/** Beta-regression consumers use the original BetaregResult fit object. */
export const BETAREG_CONSUMER_MODEL_KINDS = {
  betaregSummary: ["betareg"],
  betaregConfint: ["betareg"],
  betaregPredict: ["betareg"],
  betaregResiduals: ["betareg"],
} as const;

/** Nonlinear least-squares consumers; the comparison overload is separate. */
export const NLS_CONSUMER_MODEL_KINDS = {
  nlsSummary: ["nls"],
  nlsVcov: ["nls"],
  nlsPredict: ["nls"],
  nlsConfint: ["nls"],
  nlsAnova: ["nls"],
} as const;
export const NLS_COMPARISON_MODEL_KINDS = ["nls"] as const;

/** Multinomial logistic consumers; the array-of-fits comparison overload is separate. */
export const MULTINOM_CONSUMER_MODEL_KINDS = {
  multinomSummary: ["multinom"],
  multinomVcov: ["multinom"],
  multinomConfint: ["multinom"],
  multinomPredict: ["multinom"],
  multinomAnova: ["multinom"],
} as const;
export const MULTINOM_COMPARISON_MODEL_KINDS = ["multinom"] as const;

/** Robust linear-model methods accept RlmResult objects. */
export const RLM_CONSUMER_MODEL_KINDS = {
  rlmSummary: ["rlm"],
  rlmVcov: ["rlm"],
} as const;

/** Quantile-regression consumers accept RqResult; rqAnova has single- and two-fit overloads. */
export const RQ_CONSUMER_MODEL_KINDS = {
  rqPredict: ["rq"],
  rqSummary: ["rq"],
  rqPredictInterval: ["rq"],
  rqAnova: ["rq"],
} as const;

/** Penalized-model coefficient and prediction methods accept either glmnet result family. */
export const GLMNET_CONSUMER_MODEL_KINDS = {
  glmnetCoef: ["glmnet"],
  glmnetPredict: ["glmnet"],
} as const;

/** Meta-analysis result consumers keep inverse-variance, Mantel–Haenszel, and multivariate fits distinct. */
export const META_MODEL_CONSUMER_MODEL_KINDS = {
  rmaTablesOf: ["rmaMh"],
  robustRma: ["rma", "rmaMv"],
  rmaMvModel: ["rmaMv"],
  rmaMvBounds: ["rmaMv"],
  profileRmaMv: ["rmaMv"],
  confintRmaMv: ["rmaMv"],
  predictRmaMv: ["rmaMv"],
} as const;

/** Forecast and state-space consumers are filtered by their concrete fit result type. */
export const TIME_SERIES_CONSUMER_MODEL_KINDS = {
  predictAr: ["ar"],
  predictArima: ["arima"],
  tsdiag: ["structTS", "arima"],
  forecastFromArima: ["forecastArima"],
  forecastEts: ["ets"],
  tsSmooth: ["structTS"],
} as const;

/** Clustering and ordination consumers accept their corresponding fitted result objects. */
export const CLUSTERING_CONSUMER_MODEL_KINDS = {
  cutree: ["hclust"],
  ldaPredict: ["lda"],
  princompPredict: ["princomp"],
  princompSummary: ["princomp"],
} as const;

/** Distance-result consumers accept an already computed dissimilarity object. */
export const DISTANCE_CONSUMER_MODEL_KINDS = {
  hclust: ["dist"],
  cmdscale: ["dist"],
  isoMDS: ["dist"],
  sammon: ["dist"],
} as const;

/** Seasonal-decomposition accessors accept an MSTL result. */
export const MSTL_CONSUMER_MODEL_KINDS = {
  seasonalComponent: ["mstl"],
  trendcycle: ["mstl"],
  remainder: ["mstl"],
  seasadj: ["mstl"],
} as const;
