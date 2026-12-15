import { mean } from "@numero-uno-jpn/rstats/descriptive";
import { tTest } from "@numero-uno-jpn/rstats/tests";
import { princomp, princompPredict, varimax, type PrincompResult } from "@numero-uno-jpn/rstats/multivariate";
import { glmer, glmerAnova, lmer, lmerAnova } from "@numero-uno-jpn/rstats/mixed";
import { nls, nlsAnova, nlsSummary } from "@numero-uno-jpn/rstats/regression";
import { createModelResultRegistry, EMMEANS_CONSUMER_MODEL_KINDS, LMER_COMPARISON_MODEL_KINDS, GLMER_COMPARISON_MODEL_KINDS, NLS_COMPARISON_MODEL_KINDS, NLS_CONSUMER_MODEL_KINDS, modelResultKindsFromTypeText } from "./model-registry.js";
import { jsonRecordAdapter, numericRecordAdapter } from "./record-adapters.js";
import { createModelResultMultiPickerAdapter, createModelResultPickerAdapter } from "./model-multi-adapter.js";
import { createAnalysisMatrixAdapters, matrixInputAdapter } from "./matrix-adapters.js";
import { emmeans, emmSummary } from "@numero-uno-jpn/rstats/emmeans";
import { SAMPLE_LOCALE_RESOURCES, sampleText, setSampleTranslator, type SampleTextId } from "./sample-texts.js";
import type {
  ResolvedUiDefinition,
  UiLocaleResource,
  UiLocalizationCatalog,
  UiMetadataIndex,
  UiMetadataManifest,
  UiWidgetAdapter,
  UiTranslator,
} from "@numero-uno-jpn/rstats-ui";
import {
  combineUiMetadata,
  createUiLocalizationCatalog,
  createUiTranslator,
  invokeUiFunction,
  renderUiForm,
  resolveUiDefinition,
  splitUiInlineCode,
} from "@numero-uno-jpn/rstats-ui";

/** A text of the sample in an element: inline code (`...`) as <code>, built from text only. */
function renderSampleText(element: HTMLElement, id: SampleTextId): void {
  element.replaceChildren(...splitUiInlineCode(sampleText(id)).map((segment) => {
    if (!segment.code) return document.createTextNode(segment.text);
    const code = document.createElement("code");
    code.textContent = segment.text;
    return code;
  }));
}

/** The page's own texts in the chosen language: every element with data-text (headings, buttons, messages). */
function applyPageTexts(): void {
  document.title = sampleText("title");
  for (const element of document.querySelectorAll<HTMLElement>("[data-text]")) {
    renderSampleText(element, element.dataset.text as SampleTextId);
  }
}

/** A message of the sample in an output, kept as a text ID so that it follows the language (a result does not). */
function showMessage(output: HTMLElement, id: SampleTextId): void {
  output.dataset.text = id;
  renderSampleText(output, id);
}

function addSafeClickHandler(
  button: HTMLButtonElement,
  output: HTMLOutputElement,
  handler: () => void,
): void {
  button.addEventListener("click", () => {
    delete output.dataset.text; // the output now shows a result, not a message of the page
    try {
      handler();
    } catch (error) {
      output.textContent = sampleText("runError", { message: error instanceof Error ? error.message : String(error) });
    }
  });
}

const settings = document.querySelector<HTMLDivElement>("#settings")!;
const localeSelect = document.querySelector<HTMLSelectElement>("#locale")!;
const runButton = document.querySelector<HTMLButtonElement>("#run")!;
const resultOutput = document.querySelector<HTMLOutputElement>("#result")!;
const tTestSettings = document.querySelector<HTMLDivElement>("#ttest-settings")!;
const runTTestButton = document.querySelector<HTMLButtonElement>("#run-ttest")!;
const tTestResultOutput = document.querySelector<HTMLOutputElement>("#ttest-result")!;
const pcaSettings = document.querySelector<HTMLDivElement>("#pca-settings")!;
const runPcaButton = document.querySelector<HTMLButtonElement>("#run-pca")!;
const pcaResultOutput = document.querySelector<HTMLOutputElement>("#pca-result")!;
const predictSettings = document.querySelector<HTMLDivElement>("#predict-settings")!;
const runPredictButton = document.querySelector<HTMLButtonElement>("#run-predict")!;
const predictResultOutput = document.querySelector<HTMLOutputElement>("#predict-result")!;
const mixedSettings = document.querySelector<HTMLDivElement>("#mixed-settings")!;
const runMixedButton = document.querySelector<HTMLButtonElement>("#run-mixed")!;
const mixedResultOutput = document.querySelector<HTMLOutputElement>("#mixed-result")!;
const lmerAnovaSettings = document.querySelector<HTMLDivElement>("#lmer-anova-settings")!;
const runLmerAnovaButton = document.querySelector<HTMLButtonElement>("#run-lmer-anova")!;
const lmerAnovaResultOutput = document.querySelector<HTMLOutputElement>("#lmer-anova-result")!;
const glmerSettings = document.querySelector<HTMLDivElement>("#glmer-settings")!;
const runGlmerButton = document.querySelector<HTMLButtonElement>("#run-glmer")!;
const glmerResultOutput = document.querySelector<HTMLOutputElement>("#glmer-result")!;
const glmerAnovaSettings = document.querySelector<HTMLDivElement>("#glmer-anova-settings")!;
const runGlmerAnovaButton = document.querySelector<HTMLButtonElement>("#run-glmer-anova")!;
const glmerAnovaResultOutput = document.querySelector<HTMLOutputElement>("#glmer-anova-result")!;
const nlsSettings = document.querySelector<HTMLDivElement>("#nls-settings")!;
const runNlsButton = document.querySelector<HTMLButtonElement>("#run-nls")!;
const nlsResultOutput = document.querySelector<HTMLOutputElement>("#nls-result")!;
const nlsAnovaSettings = document.querySelector<HTMLDivElement>("#nls-anova-settings")!;
const runNlsAnovaButton = document.querySelector<HTMLButtonElement>("#run-nls-anova")!;
const nlsAnovaResultOutput = document.querySelector<HTMLOutputElement>("#nls-anova-result")!;
const nlsSummarySettings = document.querySelector<HTMLDivElement>("#nls-summary-settings")!;
const runNlsSummaryButton = document.querySelector<HTMLButtonElement>("#run-nls-summary")!;
const nlsSummaryResultOutput = document.querySelector<HTMLOutputElement>("#nls-summary-result")!;
const emmeansSettings = document.querySelector<HTMLDivElement>("#emmeans-settings")!;
const runEmmeansButton = document.querySelector<HTMLButtonElement>("#run-emmeans")!;
const emmeansResultOutput = document.querySelector<HTMLOutputElement>("#emmeans-result")!;
const rotationSettings = document.querySelector<HTMLDivElement>("#rotation-settings")!;
const runRotationButton = document.querySelector<HTMLButtonElement>("#run-rotation")!;
const rotationResultOutput = document.querySelector<HTMLOutputElement>("#rotation-result")!;

const pcaMatrix = [
  [2.5, 2.4, 1.2],
  [0.5, 0.7, 0.3],
  [2.2, 2.9, 1.5],
  [1.9, 2.2, 0.9],
  [3.1, 3.0, 1.7],
  [2.3, 2.7, 1.1],
];
const predictionMatrix = [[2.0, 2.5, 1.0]];
const loadingMatrix = [
  [0.8, 0.2],
  [0.7, 0.3],
  [0.6, 0.1],
  [0.2, 0.7],
  [0.1, 0.8],
  [0.3, 0.6],
];
const mixedData = {
  response: [5.1, 5.6, 5.4, 6.1, 5.9, 6.5, 7.0, 7.5, 7.3, 8.0, 7.8, 8.4],
  treatment: ["control", "treated", "control", "treated", "control", "treated",
    "control", "treated", "control", "treated", "control", "treated"],
  subject: ["S1", "S1", "S2", "S2", "S3", "S3", "S4", "S4", "S5", "S5", "S6", "S6"],
};

const glmerData = {
  y: [0, 1, 1, 0, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  x: [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6],
  f: ["u", "v", "u", "v", "u", "v", "v", "u", "v", "u", "v", "u",
    "u", "v", "u", "v", "u", "v", "v", "u", "v", "u", "v", "u"],
  g: ["a", "a", "a", "a", "a", "a", "b", "b", "b", "b", "b", "b",
    "c", "c", "c", "c", "c", "c", "d", "d", "d", "d", "d", "d"],
};

const nlsData = {
  conc: [0.02, 0.02, 0.06, 0.06, 0.11, 0.11, 0.22, 0.22, 0.56, 0.56, 1.1, 1.1, 0.02, 0.02, 0.06, 0.06, 0.11, 0.11, 0.22, 0.22, 0.56, 0.56, 1.1],
  rate: [76, 47, 97, 107, 123, 139, 159, 152, 191, 201, 207, 200, 67, 51, 84, 86, 98, 115, 131, 124, 144, 158, 160],
  treated: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

function createValuePickerAdapter<T>(
  choices: readonly { id: string; label: string; value: T }[] |
    (() => readonly { id: string; label: string; value: T }[]),
  placeholderText: () => string,
): UiWidgetAdapter {
  return ({ document: ownerDocument, value, disabled, onChange }) => {
    const available = typeof choices === "function" ? choices() : choices;
    const select = ownerDocument.createElement("select");
    select.disabled = disabled;
    const placeholder = ownerDocument.createElement("option");
    placeholder.value = "";
    placeholder.textContent = placeholderText();
    select.append(placeholder);
    for (const choice of available) {
      const option = ownerDocument.createElement("option");
      option.value = choice.id;
      option.textContent = choice.label;
      option.selected = value === choice.value;
      select.append(option);
    }
    select.addEventListener("change", () => {
      const selected = available.find((choice) => choice.id === select.value);
      onChange(selected?.value);
    });
    return select;
  };
}


function jsonArrayInputAdapter(): UiWidgetAdapter {
  return ({ document: ownerDocument, control, value, disabled, onChange }) => {
    const textarea = ownerDocument.createElement("textarea");
    textarea.rows = 4;
    textarea.disabled = disabled;
    textarea.setAttribute("aria-label", control.label);
    textarea.value = Array.isArray(value) ? JSON.stringify(value, null, 2) : "";
    textarea.addEventListener("change", () => {
      const raw = textarea.value.trim();
      if (!raw) {
        textarea.setCustomValidity(control.required ? sampleText("array.required") : "");
        if (!control.required) onChange(undefined);
        return;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) throw new TypeError("Expected an array.");
        textarea.setCustomValidity("");
        onChange(parsed);
      } catch {
        textarea.setCustomValidity(sampleText("array.json"));
      }
    });
    return textarea;
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not load " + url + " (" + response.status + ").");
  return await response.json() as T;
}

/**
 * The metadata of the named functions: metadata/index.json says which area file describes each; only those are loaded.
 * The areas are also the names of the locale files to load (locales/<locale>/<area>.json).
 */
async function loadMetadata(names: readonly string[]): Promise<{ metadata: UiMetadataManifest; areas: string[] }> {
  const index = await fetchJson<UiMetadataIndex>("./metadata/index.json");
  const files = new Set<string>();
  for (const name of names) {
    const entry = index.functions.find((item) => item.name === name);
    if (!entry) throw new Error("metadata/index.json has no function " + name);
    files.add(entry.file);
  }
  const parts = await Promise.all([...files].map((file) => fetchJson<UiMetadataManifest>("./metadata/" + file)));
  return { metadata: combineUiMetadata(...parts), areas: [...files].map((file) => file.replace(/\.json$/, "")) };
}

/**
 * The package's texts in one language: the locale file of each area the page shows and renderer.json (the
 * renderer's own texts), each loaded once.
 */
function createLocaleLoader(areas: readonly string[]): (locale: string) => Promise<UiLocaleResource[]> {
  const loaded = new Map<string, Promise<UiLocaleResource[]>>();
  return (locale) => {
    let resources = loaded.get(locale);
    if (!resources) {
      resources = Promise.all([...areas, "renderer"].map((area) =>
        fetchJson<UiLocaleResource>("./locales/" + locale + "/" + area + ".json")));
      loaded.set(locale, resources);
    }
    return resources;
  };
}

async function main(): Promise<void> {
  const { metadata, areas } = await loadMetadata([
    "mean", "tTest", "lmer", "lmerAnova", "glmer", "glmerAnova", "emmeans", "nls", "nlsAnova", "nlsSummary",
    "princomp", "princompPredict", "varimax",
  ]);
  // the package's locale resources of the areas shown (labels, help and choices of every control): English, the
  // fallback, and the chosen language; the sample's own messages last, so they override
  const loadLocale = createLocaleLoader(areas);
  const sampleCatalog = await fetchJson<UiLocalizationCatalog>("./locales/catalog.json");
  const catalogFor = async (locale: string) => createUiLocalizationCatalog(
    ...await loadLocale("en"),
    ...(locale === "en" ? [] : await loadLocale(locale)),
    ...sampleCatalog.resources,
    ...SAMPLE_LOCALE_RESOURCES,
  );
  const translatorFor = async (locale: string) => createUiTranslator(await catalogFor(locale), locale);
  const meanMetadata = metadata.functions.find((item) => item.name === "mean");
  if (!meanMetadata) throw new Error("The generated UI manifest does not contain mean.");
  const firstOverload = meanMetadata.overloads[0];
  if (!firstOverload) throw new Error("The mean function has no generated overload.");

  // App-side message IDs keep generated API metadata language-neutral.
  const localizedMetadata: UiMetadataManifest = {
    ...metadata,
    functions: metadata.functions.map((item) => item.id !== meanMetadata.id ? item : ({
      ...item,
      overloads: item.overloads.map((overload) => ({
        ...overload,
        controls: overload.controls.map((control) => ({
          ...control,
          ...(control.path === "x" ? {
            labelMessageId: "ui.mean.x.label",
            helpMessageId: "ui.mean.x.help",
          } : {}),
          ...(control.path === "options.trim" ? {
            labelMessageId: "ui.mean.options.trim.label",
            helpMessageId: "ui.mean.options.trim.help",
          } : {}),
        })),
      })),
    })),
  };
  let translator: UiTranslator = await translatorFor(localeSelect.value || "en");
  document.documentElement.lang = translator.locale;
  setSampleTranslator(translator);
  applyPageTexts();
  // every form in the chosen language: the definition resolved again with the translator (the values stay)
  const translated = new Map<string, ResolvedUiDefinition>();
  const inLanguage = (base: ResolvedUiDefinition): ResolvedUiDefinition => {
    const key = base.functionId + "\0" + base.overloadId;
    let result = translated.get(key);
    if (result?.locale !== translator.locale) {
      result = resolveUiDefinition(metadata, base.functionId, base.overloadId, translator);
      translated.set(key, result);
    }
    return result;
  };
  let definition = resolveUiDefinition(localizedMetadata, meanMetadata.id, firstOverload.id, translator);
  let values: Record<string, unknown> = { ...definition.initialValues };

  function render(): void {
    const form = renderUiForm(definition, {
      values,
      translator,
      onChange: (path, value) => {
        values = { ...values, [path]: value };
        render();
      },
    });
    settings.replaceChildren(form);
  }

  localeSelect.addEventListener("change", async () => {
    const locale = localeSelect.value;
    const next = await translatorFor(locale);
    if (localeSelect.value !== locale) return; // another language was chosen meanwhile
    translator = next;
    document.documentElement.lang = translator.locale;
    setSampleTranslator(translator);
    applyPageTexts();
    definition = resolveUiDefinition(localizedMetadata, meanMetadata.id, firstOverload.id, translator);
    render();
    for (const renderForm of [renderTTest, renderLmer, renderEmmeans, renderLmerAnova, renderGlmer, renderGlmerAnova,
      renderNls, renderNlsAnova, renderNlsSummary, renderPca, renderPredict, renderRotation]) renderForm();
  });

  addSafeClickHandler(runButton, resultOutput, () => {
    const result = invokeUiFunction(mean, definition, values);
    if (!result.ok) {
      resultOutput.textContent = result.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    resultOutput.textContent = sampleText("mean.result", { value: String(result.value) });
  });

  render();

  const tTestMetadata = metadata.functions.find((item) => item.name === "tTest");
  if (!tTestMetadata) throw new Error("The generated UI manifest does not contain tTest.");
  const formulaOverload = tTestMetadata.overloads.find((overload) =>
    overload.parameters[0]?.name === "formula");
  if (!formulaOverload) throw new Error("The tTest formula overload is missing.");

  const tTestDefinition = resolveUiDefinition(metadata, tTestMetadata.id, formulaOverload.id);
  let tTestValues: Record<string, unknown> = { ...tTestDefinition.initialValues };
  const datasets = [{
    id: "demo",
    label: () => sampleText("ttest.dataset"),
    data: {
      outcome: [1.2, 1.4, 1.1, 1.5, 2.1, 2.4, 2.2, 2.5],
      group: ["control", "control", "control", "control", "treatment", "treatment", "treatment", "treatment"],
    },
  }];

  const dataFrameAdapters: Record<string, UiWidgetAdapter> = {
    // Reusable for JSON-compatible record controls in other generated forms.
    "record-input": jsonRecordAdapter,
    // The picker returns the selected DataFrame object, never the UI-only dataset ID.
    "data-frame-picker": createValuePickerAdapter(
      () => datasets.map((dataset) => ({ id: dataset.id, label: dataset.label(), value: dataset.data })),
      () => sampleText("ttest.chooseData"),
    ),
  };

  function renderTTest(): void {
    const form = renderUiForm(inLanguage(tTestDefinition), {
      translator,
      values: tTestValues,
      adapters: dataFrameAdapters,
      onChange: (path, value) => {
        tTestValues = { ...tTestValues, [path]: value };
        renderTTest();
      },
    });
    tTestSettings.replaceChildren(form);
  }

  addSafeClickHandler(runTTestButton, tTestResultOutput, () => {
    const result = invokeUiFunction(tTest, tTestDefinition, tTestValues);
    if (!result.ok) {
      tTestResultOutput.textContent = result.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    tTestResultOutput.textContent = JSON.stringify(result.value, null, 2);
  });

  renderTTest();

  // A mixed-model fit is retained as a live model result and selected by emmeans.
  const lmerMetadata = metadata.functions.find((item) => item.name === "lmer");
  const lmerAnovaMetadata = metadata.functions.find((item) => item.name === "lmerAnova");
  const glmerMetadata = metadata.functions.find((item) => item.name === "glmer");
  const glmerAnovaMetadata = metadata.functions.find((item) => item.name === "glmerAnova");
  const emmeansMetadata = metadata.functions.find((item) => item.name === "emmeans");
  if (!lmerMetadata || !lmerAnovaMetadata || !glmerMetadata || !glmerAnovaMetadata || !emmeansMetadata) {
    throw new Error("The generated UI manifest does not contain lmer / lmerAnova / glmer / glmerAnova / emmeans.");
  }
  const lmerOverload = lmerMetadata.overloads.find((overload) =>
    overload.parameters[0]?.name === "formula" && overload.parameters[1]?.name === "data");
  const lmerAnovaOverload = lmerAnovaMetadata.overloads.find((overload) =>
    overload.parameters.some((parameter) => parameter.name === "fits"));
  const glmerOverload = glmerMetadata.overloads.find((overload) =>
    overload.parameters[0]?.name === "formula" && overload.parameters[1]?.name === "data");
  const glmerAnovaOverload = glmerAnovaMetadata.overloads.find((overload) =>
    overload.parameters.some((parameter) => parameter.name === "fits"));
  const emmeansOverload = emmeansMetadata.overloads.find((overload) =>
    overload.parameters[0]?.name === "object" &&
    overload.parameters[1]?.typeText === "string | readonly string[]");
  if (!lmerOverload || !lmerAnovaOverload || !glmerOverload || !glmerAnovaOverload || !emmeansOverload) {
    throw new Error("The mixed-model comparison overload metadata is incomplete.");
  }
  const lmerDefinition = resolveUiDefinition(metadata, lmerMetadata.id, lmerOverload.id);
  const lmerAnovaDefinition = resolveUiDefinition(metadata, lmerAnovaMetadata.id, lmerAnovaOverload.id);
  const glmerDefinition = resolveUiDefinition(metadata, glmerMetadata.id, glmerOverload.id);
  const glmerAnovaDefinition = resolveUiDefinition(metadata, glmerAnovaMetadata.id, glmerAnovaOverload.id);
  const emmeansDefinition = resolveUiDefinition(metadata, emmeansMetadata.id, emmeansOverload.id);
  const nlsMetadata = metadata.functions.find((item) => item.name === "nls");
  const nlsAnovaMetadata = metadata.functions.find((item) => item.name === "nlsAnova");
  const nlsSummaryMetadata = metadata.functions.find((item) => item.name === "nlsSummary");
  if (!nlsMetadata || !nlsAnovaMetadata || !nlsSummaryMetadata) {
    throw new Error("The generated UI manifest does not contain nls / nlsAnova / nlsSummary.");
  }
  const nlsOverload = nlsMetadata.overloads.find((overload) =>
    overload.parameters[0]?.name === "formula" && overload.parameters[1]?.name === "data");
  const nlsAnovaOverload = nlsAnovaMetadata.overloads.find((overload) =>
    overload.parameters.some((parameter) => parameter.name === "fits"));
  const nlsSummaryOverload = nlsSummaryMetadata.overloads.find((overload) =>
    overload.parameters[0]?.name === "fit");
  if (!nlsOverload || !nlsAnovaOverload || !nlsSummaryOverload) {
    throw new Error("The nonlinear-model result / comparison overload metadata is incomplete.");
  }
  const nlsDefinition = resolveUiDefinition(metadata, nlsMetadata.id, nlsOverload.id);
  const nlsAnovaDefinition = resolveUiDefinition(metadata, nlsAnovaMetadata.id, nlsAnovaOverload.id);
  const nlsSummaryDefinition = resolveUiDefinition(metadata, nlsSummaryMetadata.id, nlsSummaryOverload.id);
  let nlsValues: Record<string, unknown> = {
    ...nlsDefinition.initialValues,
    formula: "rate ~ Vm * conc / (K + conc)",
    data: nlsData,
    options: { start: { Vm: 200, K: 0.05 } },
  };
  let nlsAnovaValues: Record<string, unknown> = { ...nlsAnovaDefinition.initialValues, fits: [] };
  let nlsSummaryValues: Record<string, unknown> = { ...nlsSummaryDefinition.initialValues };
  let lmerValues: Record<string, unknown> = {
    ...lmerDefinition.initialValues,
    formula: "response ~ treatment + (1 | subject)",
    data: mixedData,
  };
  let emmeansValues: Record<string, unknown> = {
    ...emmeansDefinition.initialValues,
    specs: "treatment",
  };
  let lmerAnovaValues: Record<string, unknown> = {
    ...lmerAnovaDefinition.initialValues,
    fits: [],
  };
  let glmerValues: Record<string, unknown> = {
    ...glmerDefinition.initialValues,
    formula: "y ~ x + f + (1 | g)",
    data: glmerData,
    options: { family: "binomial" },
  };
  let glmerAnovaValues: Record<string, unknown> = {
    ...glmerAnovaDefinition.initialValues,
    fits: [],
  };
  const mixedModels = createModelResultRegistry();
  const glmerModels = createModelResultRegistry();
  const nlsModels = createModelResultRegistry();
  // the models' labels in the language shown (the registries keep the label of the language at the time of the fit)
  const modelLabels = new Map<string, () => string>();
  const labelModel = (id: string, label: () => string): string => {
    modelLabels.set(id, label);
    return label();
  };
  const labelled = <T extends { readonly id: string; readonly label: string }>(models: readonly T[]): T[] =>
    models.map((model) => ({ ...model, label: modelLabels.get(model.id)?.() ?? model.label }));
  const lmerAdapters: Record<string, UiWidgetAdapter> = {
    "data-frame-picker": createValuePickerAdapter(() => [{
      id: "mixed-demo",
      label: sampleText("mixed.dataset"),
      value: mixedData,
    }], () => sampleText("mixed.chooseData")),
    "record-input": jsonRecordAdapter,
  };
  const emmeansAdapters: Record<string, UiWidgetAdapter> = {
    "model-result-picker": createModelResultPickerAdapter(
      () => labelled([
        ...mixedModels.list(EMMEANS_CONSUMER_MODEL_KINDS.emmeans),
        ...glmerModels.list(EMMEANS_CONSUMER_MODEL_KINDS.emmeans),
      ]),
      EMMEANS_CONSUMER_MODEL_KINDS.emmeans,
      () => sampleText("emmeans.choose"),
    ),
    "record-input": jsonRecordAdapter,
  };
  const lmerFitsAdapter = createModelResultMultiPickerAdapter(
    () => labelled(mixedModels.list(LMER_COMPARISON_MODEL_KINDS)),
    LMER_COMPARISON_MODEL_KINDS,
    2,
  );
  const lmerAnovaAdapters: Record<string, UiWidgetAdapter> = {
    "array-input": (context) => context.control.path === "fits"
      ? lmerFitsAdapter(context)
      : jsonArrayInputAdapter()(context),
    "record-input": jsonRecordAdapter,
  };
  const glmerAdapters: Record<string, UiWidgetAdapter> = {
    "data-frame-picker": createValuePickerAdapter(() => [{
      id: "glmer-demo",
      label: sampleText("glmer.dataset"),
      value: glmerData,
    }], () => sampleText("glmer.chooseData")),
    "record-input": jsonRecordAdapter,
  };
  const glmerFitsAdapter = createModelResultMultiPickerAdapter(
    () => labelled(glmerModels.list(GLMER_COMPARISON_MODEL_KINDS)),
    GLMER_COMPARISON_MODEL_KINDS,
    2,
  );
  const glmerAnovaAdapters: Record<string, UiWidgetAdapter> = {
    "array-input": (context) => context.control.path === "fits"
      ? glmerFitsAdapter(context)
      : jsonArrayInputAdapter()(context),
    "record-input": jsonRecordAdapter,
  };
  const nlsAdapters: Record<string, UiWidgetAdapter> = {
    "data-frame-picker": createValuePickerAdapter(() => [{
      id: "nls-demo", label: sampleText("nls.dataset"), value: nlsData,
    }], () => sampleText("nls.chooseData")),
    "record-input": numericRecordAdapter(),
  };
  const nlsFitsAdapter = createModelResultMultiPickerAdapter(
    () => labelled(nlsModels.list(NLS_COMPARISON_MODEL_KINDS)),
    NLS_COMPARISON_MODEL_KINDS,
    2,
  );
  const nlsAnovaAdapters: Record<string, UiWidgetAdapter> = {
    "array-input": (context) => context.control.path === "fits"
      ? nlsFitsAdapter(context)
      : jsonArrayInputAdapter()(context),
    "record-input": jsonRecordAdapter,
  };
  const nlsSummaryAdapters: Record<string, UiWidgetAdapter> = {
    "model-result-picker": createModelResultPickerAdapter(
      () => labelled(nlsModels.list(NLS_CONSUMER_MODEL_KINDS.nlsSummary)),
      NLS_CONSUMER_MODEL_KINDS.nlsSummary,
      () => sampleText("nlsSummary.choose"),
    ),
  };

  function renderLmer(): void {
    const form = renderUiForm(inLanguage(lmerDefinition), {
      translator,
      values: lmerValues,
      adapters: lmerAdapters,
      onChange: (path, value) => {
        lmerValues = { ...lmerValues, [path]: value };
        renderLmer();
      },
    });
    mixedSettings.replaceChildren(form);
  }

  // The conditions of the metadata hide the options that do not apply to the selected fit (emmeans' ordinal mode for an
  // lmer fit): the registry knows which rStats.js function produced it.
  const emmeansContext = (): { fitClass?: string } => {
    const fitClass = mixedModels.fitClassOf(emmeansValues.object) ?? glmerModels.fitClassOf(emmeansValues.object);
    return fitClass ? { fitClass } : {};
  };
  function renderEmmeans(): void {
    const form = renderUiForm(inLanguage(emmeansDefinition), {
      translator,
      values: emmeansValues,
      context: emmeansContext(),
      adapters: emmeansAdapters,
      onChange: (path, value) => {
        emmeansValues = { ...emmeansValues, [path]: value };
        renderEmmeans();
      },
    });
    emmeansSettings.replaceChildren(form);
  }

  function renderLmerAnova(): void {
    const form = renderUiForm(inLanguage(lmerAnovaDefinition), {
      translator,
      values: lmerAnovaValues,
      adapters: lmerAnovaAdapters,
      onChange: (path, value) => {
        lmerAnovaValues = { ...lmerAnovaValues, [path]: value };
        renderLmerAnova();
      },
    });
    lmerAnovaSettings.replaceChildren(form);
  }
  function renderGlmer(): void {
    const form = renderUiForm(inLanguage(glmerDefinition), {
      translator,
      values: glmerValues,
      adapters: glmerAdapters,
      onChange: (path, value) => {
        glmerValues = { ...glmerValues, [path]: value };
        renderGlmer();
      },
    });
    glmerSettings.replaceChildren(form);
  }

  function renderGlmerAnova(): void {
    const form = renderUiForm(inLanguage(glmerAnovaDefinition), {
      translator,
      values: glmerAnovaValues,
      adapters: glmerAnovaAdapters,
      onChange: (path, value) => {
        glmerAnovaValues = { ...glmerAnovaValues, [path]: value };
        renderGlmerAnova();
      },
    });
    glmerAnovaSettings.replaceChildren(form);
  }

  function renderNls(): void {
    const form = renderUiForm(inLanguage(nlsDefinition), {
      translator,
      values: nlsValues,
      adapters: nlsAdapters,
      onChange: (path, value) => {
        nlsValues = { ...nlsValues, [path]: value };
        renderNls();
      },
    });
    nlsSettings.replaceChildren(form);
  }

  function renderNlsAnova(): void {
    const form = renderUiForm(inLanguage(nlsAnovaDefinition), {
      translator,
      values: nlsAnovaValues,
      adapters: nlsAnovaAdapters,
      onChange: (path, value) => {
        nlsAnovaValues = { ...nlsAnovaValues, [path]: value };
        renderNlsAnova();
      },
    });
    nlsAnovaSettings.replaceChildren(form);
  }

  function renderNlsSummary(): void {
    const form = renderUiForm(inLanguage(nlsSummaryDefinition), {
      translator,
      values: nlsSummaryValues,
      adapters: nlsSummaryAdapters,
      onChange: (path, value) => {
        nlsSummaryValues = { ...nlsSummaryValues, [path]: value };
        renderNlsSummary();
      },
    });
    nlsSummarySettings.replaceChildren(form);
  }

  addSafeClickHandler(runMixedButton, mixedResultOutput, () => {
    const treatmentResult = invokeUiFunction(lmer, lmerDefinition, lmerValues);
    if (!treatmentResult.ok) {
      mixedResultOutput.textContent = treatmentResult.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    const interceptResult = invokeUiFunction(lmer, lmerDefinition, {
      ...lmerValues,
      formula: "response ~ 1 + (1 | subject)",
    });
    if (!interceptResult.ok) {
      mixedResultOutput.textContent = interceptResult.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    const fit = treatmentResult.value;
    const interceptFit = interceptResult.value;
    const modelNumber = Math.floor(mixedModels.list(["lmer"]).length / 2) + 1;
    mixedModels.register({
      id: "lmer-treatment-" + modelNumber,
      label: labelModel("lmer-treatment-" + modelNumber, () => sampleText("model.treatment", { n: modelNumber })),
      kind: "lmer",
      value: fit,
    });
    mixedModels.register({
      id: "lmer-intercept-" + modelNumber,
      label: labelModel("lmer-intercept-" + modelNumber, () => sampleText("model.intercept", { n: modelNumber })),
      kind: "lmer",
      value: interceptFit,
    });
    emmeansValues = { ...emmeansValues, object: fit };
    lmerAnovaValues = {
      ...lmerAnovaValues,
      fits: [fit, interceptFit],
      "options.names": ["Treatment model", "Intercept-only model"],
    };
    mixedResultOutput.textContent = JSON.stringify({
      fixedEffects: fit.fixef,
      residualScale: fit.sigma,
      warnings: fit.warnings,
      comparisonModels: ["Treatment model", "Intercept-only model"],
    }, null, 2);
    renderEmmeans();
    renderLmerAnova();
  });

  addSafeClickHandler(runLmerAnovaButton, lmerAnovaResultOutput, () => {
    if (!Array.isArray(lmerAnovaValues.fits) || lmerAnovaValues.fits.length < 2) {
      showMessage(lmerAnovaResultOutput, "chooseTwo");
      return;
    }
    const result = invokeUiFunction(lmerAnova, lmerAnovaDefinition, lmerAnovaValues);
    if (!result.ok) {
      lmerAnovaResultOutput.textContent = result.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    lmerAnovaResultOutput.textContent = JSON.stringify(result.value, null, 2);
  });

  addSafeClickHandler(runGlmerButton, glmerResultOutput, () => {
    const fullResult = invokeUiFunction(glmer, glmerDefinition, glmerValues);
    if (!fullResult.ok) {
      glmerResultOutput.textContent = fullResult.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    const reducedResult = invokeUiFunction(glmer, glmerDefinition, {
      ...glmerValues,
      formula: "y ~ x + (1 | g)",
    });
    if (!reducedResult.ok) {
      glmerResultOutput.textContent = reducedResult.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    const fullFit = fullResult.value;
    const reducedFit = reducedResult.value;
    const modelNumber = Math.floor(glmerModels.list(["glmer"]).length / 2) + 1;
    glmerModels.register({
      id: "glmer-reduced-" + modelNumber,
      label: labelModel("glmer-reduced-" + modelNumber, () => sampleText("model.glmerReduced", { n: modelNumber })),
      kind: "glmer",
      value: reducedFit,
    });
    glmerModels.register({
      id: "glmer-full-" + modelNumber,
      label: labelModel("glmer-full-" + modelNumber, () => sampleText("model.glmerFull", { n: modelNumber })),
      kind: "glmer",
      value: fullFit,
    });
    glmerAnovaValues = {
      ...glmerAnovaValues,
      fits: [reducedFit, fullFit],
      "options.names": ["Reduced GLMM", "Full GLMM"],
    };
    renderEmmeans();
    glmerResultOutput.textContent = JSON.stringify({
      fixedEffects: fullFit.fixef,
      randomEffects: fullFit.ranef,
      logLikelihood: fullFit.logLik,
      warnings: fullFit.warnings,
      comparisonModels: ["Reduced: y ~ x + (1 | g)", "Full: y ~ x + f + (1 | g)"],
    }, null, 2);
    renderGlmerAnova();
  });

  addSafeClickHandler(runGlmerAnovaButton, glmerAnovaResultOutput, () => {
    if (!Array.isArray(glmerAnovaValues.fits) || glmerAnovaValues.fits.length < 2) {
      showMessage(glmerAnovaResultOutput, "chooseTwo");
      return;
    }
    const result = invokeUiFunction(glmerAnova, glmerAnovaDefinition, glmerAnovaValues);
    if (!result.ok) {
      glmerAnovaResultOutput.textContent = result.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    glmerAnovaResultOutput.textContent = JSON.stringify(result.value, null, 2);
  });

  addSafeClickHandler(runNlsButton, nlsResultOutput, () => {
    const result = invokeUiFunction(nls, nlsDefinition, nlsValues);
    if (!result.ok) {
      nlsResultOutput.textContent = result.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    const fit = result.value;
    const modelNumber = nlsModels.list(["nls"]).length + 1;
    nlsModels.register({
      id: "nls-" + modelNumber,
      label: labelModel("nls-" + modelNumber, () => sampleText("model.nls", { n: modelNumber, formula: fit.formula })),
      kind: "nls",
      value: fit,
    });
    nlsResultOutput.textContent = JSON.stringify({
      formula: fit.formula,
      coefficients: fit.coefficients,
      residualScale: fit.sigma,
      iterations: fit.iterations,
      warnings: fit.warnings,
    }, null, 2);
    renderNlsAnova();
    renderNlsSummary();
  });

  addSafeClickHandler(runNlsAnovaButton, nlsAnovaResultOutput, () => {
    if (!Array.isArray(nlsAnovaValues.fits) || nlsAnovaValues.fits.length < 2) {
      showMessage(nlsAnovaResultOutput, "chooseTwo");
      return;
    }
    const result = invokeUiFunction(nlsAnova, nlsAnovaDefinition, nlsAnovaValues);
    if (!result.ok) {
      nlsAnovaResultOutput.textContent = result.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    nlsAnovaResultOutput.textContent = JSON.stringify(result.value, null, 2);
  });

  addSafeClickHandler(runNlsSummaryButton, nlsSummaryResultOutput, () => {
    const result = invokeUiFunction(nlsSummary, nlsSummaryDefinition, nlsSummaryValues);
    if (!result.ok) {
      nlsSummaryResultOutput.textContent = result.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    nlsSummaryResultOutput.textContent = JSON.stringify(result.value, null, 2);
  });

  runEmmeansButton.addEventListener("click", () => {
    delete emmeansResultOutput.dataset.text; // the output now shows a result, not a message of the page
    try {
      const result = invokeUiFunction(emmeans, emmeansDefinition, emmeansValues, emmeansContext());
      if (!result.ok) {
        emmeansResultOutput.textContent = result.errors
          .map((error) => error.path + ": " + error.message)
          .join("\n");
        return;
      }
      emmeansResultOutput.textContent = JSON.stringify(emmSummary(result.value), null, 2);
    } catch (error) {
      // Keep synchronous model / covariance failures visible in the sample UI.
      // Without this boundary, an exception leaves the initial placeholder in
      // place and makes a failed invocation look like a click-handler failure.
      emmeansResultOutput.textContent = sampleText("emmeans.error", {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });

  renderLmer();
  renderEmmeans();
  renderLmerAnova();
  renderGlmer();
  renderGlmerAnova();
  renderNls();
  renderNlsAnova();
  renderNlsSummary();

  // PCA demonstrates a matrix adapter; the predictor demonstrates a model-result adapter.
  const pcaMetadata = metadata.functions.find((item) => item.name === "princomp");
  const predictMetadata = metadata.functions.find((item) => item.name === "princompPredict");
  if (!pcaMetadata || !predictMetadata) {
    throw new Error("The generated UI manifest does not contain the principal-component functions.");
  }
  const pcaOverload = pcaMetadata.overloads.find((overload) =>
    overload.parameters[0]?.name === "x");
  const predictOverload = predictMetadata.overloads.find((overload) =>
    overload.parameters[0]?.name === "fit" && overload.parameters[1]?.name === "newdata");
  if (!pcaOverload || !predictOverload) {
    throw new Error("The principal-component overload metadata is incomplete.");
  }
  const predictFitParameter = predictOverload.parameters.find((parameter) => parameter.name === "fit");
  const predictFitKinds = predictFitParameter
    ? modelResultKindsFromTypeText(predictFitParameter.typeText)
    : undefined;
  if (!predictFitKinds) {
    throw new Error("The princompPredict fit type is not a registered result type.");
  }

  const pcaDefinition = resolveUiDefinition(metadata, pcaMetadata.id, pcaOverload.id);
  const predictDefinition = resolveUiDefinition(metadata, predictMetadata.id, predictOverload.id);
  let pcaValues: Record<string, unknown> = {
    ...pcaDefinition.initialValues,
    x: pcaMatrix,
  };
  let predictValues: Record<string, unknown> = {
    ...predictDefinition.initialValues,
    newdata: predictionMatrix,
  };
  const fittedModels: Array<{ id: string; label: string; kind: string; value: PrincompResult }> = [];

  const pcaAdapters = createAnalysisMatrixAdapters("princomp", { x: pcaMatrix });
  const predictionAdapters: Record<string, UiWidgetAdapter> = {
    "matrix-picker": matrixInputAdapter(predictionMatrix),
    "vector-or-matrix-picker": matrixInputAdapter(predictionMatrix, true),
    "vector-or-matrix-input": matrixInputAdapter(predictionMatrix, true),
    "union-input": matrixInputAdapter(predictionMatrix, true),
    "numeric-vector-input": matrixInputAdapter(predictionMatrix, true),
    "model-result-picker": createModelResultPickerAdapter(
      () => labelled(fittedModels),
      predictFitKinds,
      () => sampleText("predict.choose"),
    ),
  };

  function renderPca(): void {
    const form = renderUiForm(inLanguage(pcaDefinition), {
      translator,
      values: pcaValues,
      adapters: pcaAdapters,
      onChange: (path, value) => {
        pcaValues = { ...pcaValues, [path]: value };
        renderPca();
      },
    });
    pcaSettings.replaceChildren(form);
  }

  function renderPredict(): void {
    const form = renderUiForm(inLanguage(predictDefinition), {
      translator,
      values: predictValues,
      adapters: predictionAdapters,
      onChange: (path, value) => {
        predictValues = { ...predictValues, [path]: value };
        renderPredict();
      },
    });
    predictSettings.replaceChildren(form);
  }

  addSafeClickHandler(runPcaButton, pcaResultOutput, () => {
    const result = invokeUiFunction(princomp, pcaDefinition, pcaValues);
    if (!result.ok) {
      pcaResultOutput.textContent = result.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    const fit = result.value;
    const modelNumber = fittedModels.length + 1;
    fittedModels.push({
      id: "pca-" + modelNumber,
      label: labelModel("pca-" + modelNumber, () => sampleText("model.pca", { n: modelNumber })),
      kind: "princomp",
      value: fit,
    });
    predictValues = { ...predictValues, fit };
    pcaResultOutput.textContent = JSON.stringify({
      standardDeviations: fit.sdev,
      loadings: fit.loadings,
      observations: fit.nObs,
    }, null, 2);
    renderPredict();
  });

  addSafeClickHandler(runPredictButton, predictResultOutput, () => {
    const result = invokeUiFunction(princompPredict, predictDefinition, predictValues);
    if (!result.ok) {
      predictResultOutput.textContent = result.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    predictResultOutput.textContent = JSON.stringify(result.value, null, 2);
  });

  renderPca();
  renderPredict();

  // The same matrix adapter also serves a rectangular loadings matrix.
  const rotationMetadata = metadata.functions.find((item) => item.name === "varimax");
  const rotationOverload = rotationMetadata?.overloads.find((overload) =>
    overload.parameters[0]?.name === "x");
  if (!rotationMetadata || !rotationOverload) {
    throw new Error("The generated UI manifest does not contain varimax matrix input.");
  }
  const rotationDefinition = resolveUiDefinition(metadata, rotationMetadata.id, rotationOverload.id);
  let rotationValues: Record<string, unknown> = {
    ...rotationDefinition.initialValues,
    x: loadingMatrix,
  };

  function renderRotation(): void {
    const form = renderUiForm(inLanguage(rotationDefinition), {
      translator,
      values: rotationValues,
      adapters: createAnalysisMatrixAdapters("varimax", { x: loadingMatrix }),
      onChange: (path, value) => {
        rotationValues = { ...rotationValues, [path]: value };
        renderRotation();
      },
    });
    rotationSettings.replaceChildren(form);
  }

  addSafeClickHandler(runRotationButton, rotationResultOutput, () => {
    const result = invokeUiFunction(varimax, rotationDefinition, rotationValues);
    if (!result.ok) {
      rotationResultOutput.textContent = result.errors
        .map((error) => error.path + ": " + error.message)
        .join("\n");
      return;
    }
    rotationResultOutput.textContent = JSON.stringify(result.value, null, 2);
  });

  renderRotation();
}

void main().catch((error: unknown) => {
  resultOutput.textContent = error instanceof Error ? error.message : String(error);
});
