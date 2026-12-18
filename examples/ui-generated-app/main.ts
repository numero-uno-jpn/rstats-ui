import { mean } from "@numero-uno-jpn/rstats/descriptive";
import { survfit, tTest } from "@numero-uno-jpn/rstats/tests";
import { princomp, princompPredict, varimax, type PrincompResult } from "@numero-uno-jpn/rstats/multivariate";
import { glmer, glmerAnova, lmer, lmerAnova } from "@numero-uno-jpn/rstats/mixed";
import { nls, nlsAnova, nlsSummary } from "@numero-uno-jpn/rstats/regression";
import { createModelResultRegistry, EMMEANS_CONSUMER_MODEL_KINDS, LMER_COMPARISON_MODEL_KINDS, GLMER_COMPARISON_MODEL_KINDS, NLS_COMPARISON_MODEL_KINDS, NLS_CONSUMER_MODEL_KINDS, modelResultKindsFromTypeText } from "./model-registry.js";
import { jsonRecordAdapter, numericRecordAdapter } from "./record-adapters.js";
import { createModelResultMultiPickerAdapter, createModelResultPickerAdapter } from "./model-multi-adapter.js";
import { createAnalysisMatrixAdapters, matrixInputAdapter } from "./matrix-adapters.js";
import { emmeans, emmSummary } from "@numero-uno-jpn/rstats/emmeans";
import { format, toBlocks, type Block, type Text } from "@numero-uno-jpn/rstats/format";
import { SAMPLE_LOCALE_RESOURCES, sampleText, setSampleTranslator, type SampleTextId } from "./sample-texts.js";

/** The columns of a coefficient matrix (R's names) as words of rStats.js's format dictionaries (labels and terms). */
const COEFFICIENT_COLUMNS: Readonly<Record<string, Text>> = {
  Estimate: { label: "estimate" },
  "Std. Error": { label: "stdError" },
  "t value": { term: "t value" },
  "z value": { term: "z value" },
};
import { formatLocaleFor, showInputErrors, showResult, showRunError } from "./result-view.js";
import type {
  InvokeUiFunctionResult,
  PreflightDataAdapter,
  ResolvedUiDefinition,
  UiEvaluationContext,
  UiInputError,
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
  defaultBinaryLevels,
  distinctLevelValues,
  formatPreflightFinding,
  createUiTranslator,
  invokeUiFunction,
  levelValueKey,
  preflightUiFunction,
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
  output: HTMLElement,
  handler: () => void,
): void {
  button.addEventListener("click", () => {
    try {
      handler();
    } catch (error) {
      // an error thrown by the function (a model that does not converge ...): shown in the output
      showRunError(output, error);
    }
  });
}

const settings = document.querySelector<HTMLDivElement>("#settings")!;
const localeSelect = document.querySelector<HTMLSelectElement>("#locale")!;
const runButton = document.querySelector<HTMLButtonElement>("#run")!;
const resultOutput = document.querySelector<HTMLElement>("#result")!;
const tTestSettings = document.querySelector<HTMLDivElement>("#ttest-settings")!;
const runTTestButton = document.querySelector<HTMLButtonElement>("#run-ttest")!;
const tTestResultOutput = document.querySelector<HTMLElement>("#ttest-result")!;
const pcaSettings = document.querySelector<HTMLDivElement>("#pca-settings")!;
const runPcaButton = document.querySelector<HTMLButtonElement>("#run-pca")!;
const pcaResultOutput = document.querySelector<HTMLElement>("#pca-result")!;
const predictSettings = document.querySelector<HTMLDivElement>("#predict-settings")!;
const runPredictButton = document.querySelector<HTMLButtonElement>("#run-predict")!;
const predictResultOutput = document.querySelector<HTMLElement>("#predict-result")!;
const mixedSettings = document.querySelector<HTMLDivElement>("#mixed-settings")!;
const runMixedButton = document.querySelector<HTMLButtonElement>("#run-mixed")!;
const mixedResultOutput = document.querySelector<HTMLElement>("#mixed-result")!;
const lmerAnovaSettings = document.querySelector<HTMLDivElement>("#lmer-anova-settings")!;
const runLmerAnovaButton = document.querySelector<HTMLButtonElement>("#run-lmer-anova")!;
const lmerAnovaResultOutput = document.querySelector<HTMLElement>("#lmer-anova-result")!;
const glmerSettings = document.querySelector<HTMLDivElement>("#glmer-settings")!;
const runGlmerButton = document.querySelector<HTMLButtonElement>("#run-glmer")!;
const glmerResultOutput = document.querySelector<HTMLElement>("#glmer-result")!;
const glmerAnovaSettings = document.querySelector<HTMLDivElement>("#glmer-anova-settings")!;
const runGlmerAnovaButton = document.querySelector<HTMLButtonElement>("#run-glmer-anova")!;
const glmerAnovaResultOutput = document.querySelector<HTMLElement>("#glmer-anova-result")!;
const nlsSettings = document.querySelector<HTMLDivElement>("#nls-settings")!;
const runNlsButton = document.querySelector<HTMLButtonElement>("#run-nls")!;
const nlsResultOutput = document.querySelector<HTMLElement>("#nls-result")!;
const nlsAnovaSettings = document.querySelector<HTMLDivElement>("#nls-anova-settings")!;
const runNlsAnovaButton = document.querySelector<HTMLButtonElement>("#run-nls-anova")!;
const nlsAnovaResultOutput = document.querySelector<HTMLElement>("#nls-anova-result")!;
const nlsSummarySettings = document.querySelector<HTMLDivElement>("#nls-summary-settings")!;
const runNlsSummaryButton = document.querySelector<HTMLButtonElement>("#run-nls-summary")!;
const nlsSummaryResultOutput = document.querySelector<HTMLElement>("#nls-summary-result")!;
const emmeansSettings = document.querySelector<HTMLDivElement>("#emmeans-settings")!;
const runEmmeansButton = document.querySelector<HTMLButtonElement>("#run-emmeans")!;
const emmeansResultOutput = document.querySelector<HTMLElement>("#emmeans-result")!;
const rotationSettings = document.querySelector<HTMLDivElement>("#rotation-settings")!;
const runRotationButton = document.querySelector<HTMLButtonElement>("#run-rotation")!;
const rotationResultOutput = document.querySelector<HTMLElement>("#rotation-result")!;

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

/** A generated form of the page: its values and the input errors of its last run (shown at the controls). */
interface FormSection {
  values: Record<string, unknown>;
  errors: readonly UiInputError[];
  render(): void;
}

// the example values of the forms: every form runs on a first click, and every value stays editable
const MEAN_EXAMPLE = [2.4, 3.1, 2.8, 3.6, 2.9, 3.3];
const NLS_SIMPLE = { formula: "rate ~ Vm * conc / (K + conc)", start: { Vm: 200, K: 0.05 } };
const NLS_NESTED = { formula: "rate ~ (Vm + delV * treated) * conc / (K + conc)", start: { Vm: 160, delV: 40, K: 0.05 } };

async function main(): Promise<void> {
  const { metadata, areas } = await loadMetadata([
    "mean", "tTest", "survfit", "lmer", "lmerAnova", "glmer", "glmerAnova", "emmeans", "nls", "nlsAnova", "nlsSummary",
    "princomp", "princompPredict", "varimax",
  ]);
  // the package's locale resources of the areas shown (labels, help and choices of every control, and renderer.json:
  // the renderer's texts and the input errors'): English, the fallback, and the chosen language; the sample's own
  // messages last, so they override
  const loadLocale = createLocaleLoader(areas);
  const sampleCatalog = await fetchJson<UiLocalizationCatalog>("./locales/catalog.json");
  const catalogFor = async (locale: string) => createUiLocalizationCatalog(
    ...await loadLocale("en"),
    ...(locale === "en" ? [] : await loadLocale(locale)),
    ...sampleCatalog.resources,
    ...SAMPLE_LOCALE_RESOURCES,
  );
  const translatorFor = async (locale: string) => createUiTranslator(await catalogFor(locale), locale);
  const find = (name: string) => {
    const item = metadata.functions.find((entry) => entry.name === name);
    if (!item) throw new Error("The generated UI manifest does not contain " + name + ".");
    return item;
  };
  const meanMetadata = find("mean");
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
  /** The result's tables (rStats.js's toBlocks) in the chosen language, and its JSON. */
  const show = (output: HTMLElement, value: unknown, blocks?: readonly Block[]): void => {
    const locale = formatLocaleFor(translator.locale);
    showResult(output, blocks ?? toBlocks(value, locale ? { locale } : {}), value, locale);
  };

  const sections: FormSection[] = [];
  /** A form in a container: rendered again on each change and on a change of language; input errors at the controls. */
  function formSection(
    container: HTMLElement,
    definition: () => ResolvedUiDefinition,
    values: Record<string, unknown>,
    adapters: Readonly<Record<string, UiWidgetAdapter>> = {},
    context: () => UiEvaluationContext = () => ({}),
  ): FormSection {
    const section: FormSection = {
      values,
      errors: [],
      render() {
        container.replaceChildren(renderUiForm(definition(), {
          values: section.values,
          errors: section.errors,
          translator,
          adapters,
          context: context(),
          onChange: (path, value) => {
            section.values = { ...section.values, [path]: value };
            section.errors = [];
            section.render();
          },
        }));
      },
    };
    sections.push(section);
    return section;
  }
  /** Whether a run built its arguments; if not, its input errors are shown at the controls and in the output. */
  function succeeded<T>(
    section: FormSection,
    output: HTMLElement,
    result: InvokeUiFunctionResult<T>,
  ): result is Extract<InvokeUiFunctionResult<T>, { ok: true }> {
    const errors = result.ok ? [] : result.errors;
    if (errors.length > 0 || section.errors.length > 0) {
      section.errors = errors;
      section.render();
    }
    if (!result.ok) showInputErrors(output, result.errors, translator);
    return result.ok;
  }

  let meanDefinition = resolveUiDefinition(localizedMetadata, meanMetadata.id, firstOverload.id, translator);
  localeSelect.addEventListener("change", async () => {
    const locale = localeSelect.value;
    const next = await translatorFor(locale);
    if (localeSelect.value !== locale) return; // another language was chosen meanwhile
    translator = next;
    document.documentElement.lang = translator.locale;
    setSampleTranslator(translator);
    applyPageTexts();
    meanDefinition = resolveUiDefinition(localizedMetadata, meanMetadata.id, firstOverload.id, translator);
    for (const section of sections) section.render();
  });

  // --- mean -------------------------------------------------------------------------------------------------------
  const meanForm = formSection(settings, () => meanDefinition, { ...meanDefinition.initialValues, x: MEAN_EXAMPLE });
  addSafeClickHandler(runButton, resultOutput, () => {
    const result = invokeUiFunction(mean, meanDefinition, meanForm.values);
    if (!succeeded(meanForm, resultOutput, result)) return;
    show(resultOutput, result.value, [{ type: "fields", rows: [{ label: sampleText("mean.label"), value: format(result.value) }] }]);
  });

  // --- tTest (a data set from the application's picker) -------------------------------------------------------------
  const tTestMetadata = find("tTest");
  const formulaOverload = tTestMetadata.overloads.find((overload) =>
    overload.parameters[0]?.name === "formula");
  if (!formulaOverload) throw new Error("The tTest formula overload is missing.");
  const tTestDefinition = resolveUiDefinition(metadata, tTestMetadata.id, formulaOverload.id);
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
  // the example data set chosen (the same object as the picker's choice, so the picker shows it)
  const tTestForm = formSection(tTestSettings, () => inLanguage(tTestDefinition), {
    ...tTestDefinition.initialValues, formula: "outcome ~ group", data: datasets[0]!.data,
  }, dataFrameAdapters);
  addSafeClickHandler(runTTestButton, tTestResultOutput, () => {
    const result = invokeUiFunction(tTest, tTestDefinition, tTestForm.values);
    if (succeeded(tTestForm, tTestResultOutput, result)) show(tTestResultOutput, result.value);
  });


  // --- survfit: data-backed event-level picker and preflight ------------------------------------------------------
  const survfitMetadata = find("survfit");
  const survfitOverload = survfitMetadata.overloads.find((item) =>
    item.parameters[0]?.name === "formula" && item.parameters[1]?.name === "data");
  if (!survfitOverload) throw new Error("The survfit formula overload is missing.");
  const survfitBase = resolveUiDefinition(metadata, survfitMetadata.id, survfitOverload.id);
  /**
   * The level lists of a control whose keys are the formula's columns (`keysFrom: "data"`). resolveUiDefinition leaves
   * them to the application (the key is a column of the formula, known only with the formula), so the sample reads
   * them from the contract: each has the role of its column (event, group, ...), found through the overload's
   * columnRoles.
   */
  function formulaLevelLists(definition: ResolvedUiDefinition, controlPath: string): { role: string; count: unknown; meaning: unknown }[] {
    const lists: { role: string; count: unknown; meaning: unknown }[] = [];
    for (const argument of definition.contractArguments ?? []) {
      const nodes = [
        ...(argument.id === controlPath ? [argument] : []),
        ...(argument.options ?? []).filter((option) => argument.id + "." + option.id === controlPath),
      ] as { type?: string; keys?: readonly { keysFrom?: string; role?: string; type?: string; typeParameters?: Readonly<Record<string, unknown>> }[] }[];
      for (const node of nodes) {
        if (node.type !== "level-list-map") continue;
        for (const key of node.keys ?? []) {
          if (key.keysFrom === "data" && typeof key.role === "string" && key.type === "level-list") {
            lists.push({ role: key.role, count: key.typeParameters?.count, meaning: key.typeParameters?.meaning });
          }
        }
      }
    }
    return lists;
  }
  const eventListAvailable = survfitBase.controls.some((control) =>
    formulaLevelLists(survfitBase, control.path).some((list) => list.role === "event"));
  const survData = {
    time: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    status: ["alive", "dead", "alive", "dead", "alive", "alive", "dead", "alive", "dead", "alive", "dead", "alive"],
  };
  const survAdapter: PreflightDataAdapter = {
    rowCount: () => survData.time.length,
    columnNames: () => Object.keys(survData),
    readColumn: (name) => Object.hasOwn(survData, name) ? survData[name as keyof typeof survData] : undefined,
  };
  function eventColumn(definition: ResolvedUiDefinition, values: Readonly<Record<string, unknown>>, role: string): string | undefined {
    const rules = definition.columnRoles?.filter((rule) => rule.role === role) ?? [];
    if (rules.length !== 1) return undefined;
    const selector = rules[0]!.selector;
    if (selector.kind !== "formula-call-argument" || selector.call !== "Surv" || typeof values.formula !== "string") return undefined;
    const call = /Surv\s*\(([^)]*)\)/i.exec(values.formula);
    const name = call?.[1]?.split(",")[selector.position - 1]?.trim();
    return name && /^[A-Za-z_$][\w$]*$/.test(name) ? name : undefined;
  }
  function survLevelsAdapter(base: ResolvedUiDefinition): UiWidgetAdapter {
    return ({ document: doc, control, value, formValues, disabled, onChange }) => {
      const root = doc.createElement("div");
      let current: unknown = value;
      const update = (key: string, next: readonly (string | number | boolean)[] | undefined) => {
        const map = current !== null && typeof current === "object" && !Array.isArray(current)
          ? { ...(current as Record<string, unknown>) } : {};
        if (next) map[key] = [...next]; else delete map[key];
        current = map;
        onChange(map);
      };
      for (const list of formulaLevelLists(base, control.path)) {
        // only the event of Surv() has a pair to choose here; the key of the levels map is the event's column
        if (list.role !== "event" || list.meaning !== "binary") continue;
        const colName = eventColumn(base, formValues ?? {}, list.role);
        if (!colName) continue;
        const data = formValues?.data;
        const values = colName && data && typeof data === "object" ? (data as Record<string, unknown>)[colName] : undefined;
        const candidates = distinctLevelValues(values);
        const map = current && typeof current === "object" ? current as Record<string, unknown> : {};
        const chosen = Array.isArray(map[colName]) ? map[colName] as unknown[] : defaultBinaryLevels(candidates) ?? [];
        const field = doc.createElement("fieldset");
        const legend = doc.createElement("legend");
        legend.textContent = colName;
        field.append(legend);
        if (candidates.length === 0) {
          const note = doc.createElement("p");
          note.textContent = sampleText("survfit.level.noCandidates");
          field.append(note);
        }
        const selectFor = (labelText: string, selected: unknown) => {
          const label = doc.createElement("label");
          label.append(doc.createTextNode(labelText + " "));
          const select = doc.createElement("select");
          select.disabled = disabled;
          const blank = doc.createElement("option");
          blank.value = "";
          blank.textContent = sampleText("survfit.level.choose");
          select.append(blank);
          candidates.forEach((candidate, index) => {
            const option = doc.createElement("option");
            option.value = String(index);
            option.textContent = String(candidate);
            option.selected = levelValueKey(candidate) === levelValueKey(selected);
            select.append(option);
          });
          label.append(select);
          field.append(label);
          return select;
        };
        const first = selectFor(sampleText("survfit.level.censored"), chosen[0]);
        const second = selectFor(sampleText("survfit.level.event"), chosen[1]);
        const changed = () => {
          const selected: (string | number | boolean)[] = [];
          if (first.value) selected.push(candidates[Number(first.value)]!);
          if (second.value) selected.push(candidates[Number(second.value)]!);
          // Keep a partial selection in form state; the normal levels validator blocks execution until both are set.
          update(colName, selected.length ? selected : undefined);
        };
        first.addEventListener("change", changed);
        second.addEventListener("change", changed);
        root.append(field);
      }
      return root;
    };
  }
  const survAdapters: Record<string, UiWidgetAdapter> = {
    "data-frame-picker": createValuePickerAdapter(
      () => [{ id: "survival-demo", label: sampleText("survfit.dataset"), value: survData }],
      () => sampleText("survfit.chooseData"),
    ),
    "level-pair-picker": survLevelsAdapter(survfitBase),
  };
  const survForm = formSection(
    document.querySelector<HTMLDivElement>("#survfit-settings")!,
    () => {
      const definition = inLanguage(survfitBase);
      return { ...definition, controls: definition.controls.map((control) =>
        formulaLevelLists(survfitBase, control.path).some((list) => list.role === "event")
          ? { ...control, widget: "level-pair-picker", requiresAdapter: true, required: true } : control) };
    },
    {
      ...survfitBase.initialValues,
      formula: "Surv(time, status) ~ 1",
      data: survData,
      options: {
        ...(survfitBase.initialValues.options as Record<string, unknown> | undefined),
      },
    },
    survAdapters,
  );
  function showPreflight(output: HTMLElement, checked: ReturnType<typeof preflightUiFunction>): void {
    output.replaceChildren();
    const summary = document.createElement("p");
    summary.textContent = !checked.ok ? sampleText("preflight.blocked")
      : checked.complete ? sampleText("preflight.complete") : sampleText("preflight.partial");
    output.append(summary);
    for (const finding of checked.findings) {
      const item = document.createElement("p");
      const formatted = formatPreflightFinding(finding, translator);
      item.textContent = finding.severity + ": " + formatted.message + (formatted.remedy ? " — " + formatted.remedy : "");
      output.append(item);
    }
    for (const limitation of checked.limitations) {
      const item = document.createElement("p");
      item.textContent = sampleText("preflight.notChecked", {
        message: translator.translate(limitation.messageId, limitation.params) ?? limitation.messageId,
      });
      output.append(item);
    }
    if (checked.dataUsageEstimate) {
      const estimate = checked.dataUsageEstimate;
      const drops = estimate.dropped.map((drop) => String(drop.count ?? "?") + " " + drop.reason + " (" + drop.certainty + ")").join(", ");
      const item = document.createElement("p");
      item.textContent = sampleText("preflight.usage", { n: estimate.nInput, drops: drops || sampleText("preflight.noObservedDrops") });
      output.append(item);
    }
  }
  const survResultOutput = document.querySelector<HTMLElement>("#survfit-result")!;
  const survPreflightOutput = document.querySelector<HTMLElement>("#survfit-preflight")!;
  addSafeClickHandler(document.querySelector<HTMLButtonElement>("#run-survfit")!, survResultOutput, () => {
    if (!eventListAvailable) { showMessage(survResultOutput, "survfit.needs146"); return; }
    const definition = inLanguage(survfitBase);
    const checked = preflightUiFunction(definition, survForm.values, { adapter: survAdapter });
    showPreflight(survPreflightOutput, checked);
    if (!checked.ok) return;
    const result = invokeUiFunction(survfit, definition, survForm.values);
    if (succeeded(survForm, survResultOutput, result)) show(survResultOutput, result.value);
  });
  if (!eventListAvailable) showMessage(survResultOutput, "survfit.needs146");

  // --- mixed models, emmeans and the comparisons: fits retained as live model results -------------------------------
  const overloadOf = (name: string, test: (parameters: readonly { name: string; typeText: string }[]) => boolean) => {
    const item = find(name);
    const overload = item.overloads.find((candidate) => test(candidate.parameters));
    if (!overload) throw new Error("The " + name + " overload metadata is incomplete.");
    return resolveUiDefinition(metadata, item.id, overload.id);
  };
  const formulaAndData = (parameters: readonly { name: string }[]) =>
    parameters[0]?.name === "formula" && parameters[1]?.name === "data";
  const takesFits = (parameters: readonly { name: string }[]) => parameters.some((parameter) => parameter.name === "fits");
  const lmerDefinition = overloadOf("lmer", formulaAndData);
  const lmerAnovaDefinition = overloadOf("lmerAnova", takesFits);
  const glmerDefinition = overloadOf("glmer", formulaAndData);
  const glmerAnovaDefinition = overloadOf("glmerAnova", takesFits);
  const emmeansDefinition = overloadOf("emmeans", (parameters) =>
    parameters[0]?.name === "object" && parameters[1]?.typeText === "string | readonly string[]");
  const nlsDefinition = overloadOf("nls", formulaAndData);
  const nlsAnovaDefinition = overloadOf("nlsAnova", takesFits);
  const nlsSummaryDefinition = overloadOf("nlsSummary", (parameters) => parameters[0]?.name === "fit");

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
  const fitsAdapter = (multi: UiWidgetAdapter): Record<string, UiWidgetAdapter> => ({
    "array-input": (context) => context.control.path === "fits" ? multi(context) : jsonArrayInputAdapter()(context),
    "record-input": jsonRecordAdapter,
  });

  const lmerForm = formSection(mixedSettings, () => inLanguage(lmerDefinition), {
    ...lmerDefinition.initialValues,
    formula: "response ~ treatment + (1 | subject)",
    data: mixedData,
  }, {
    "data-frame-picker": createValuePickerAdapter(() => [{
      id: "mixed-demo",
      label: sampleText("mixed.dataset"),
      value: mixedData,
    }], () => sampleText("mixed.chooseData")),
    "record-input": jsonRecordAdapter,
  });
  const lmerAnovaForm = formSection(lmerAnovaSettings, () => inLanguage(lmerAnovaDefinition), {
    ...lmerAnovaDefinition.initialValues,
    fits: [],
  }, fitsAdapter(createModelResultMultiPickerAdapter(
    () => labelled(mixedModels.list(LMER_COMPARISON_MODEL_KINDS)),
    LMER_COMPARISON_MODEL_KINDS,
    2,
  )));
  const glmerForm = formSection(glmerSettings, () => inLanguage(glmerDefinition), {
    ...glmerDefinition.initialValues,
    formula: "y ~ x + f + (1 | g)",
    data: glmerData,
    options: { family: "binomial" },
  }, {
    "data-frame-picker": createValuePickerAdapter(() => [{
      id: "glmer-demo",
      label: sampleText("glmer.dataset"),
      value: glmerData,
    }], () => sampleText("glmer.chooseData")),
    "record-input": jsonRecordAdapter,
  });
  const glmerAnovaForm = formSection(glmerAnovaSettings, () => inLanguage(glmerAnovaDefinition), {
    ...glmerAnovaDefinition.initialValues,
    fits: [],
  }, fitsAdapter(createModelResultMultiPickerAdapter(
    () => labelled(glmerModels.list(GLMER_COMPARISON_MODEL_KINDS)),
    GLMER_COMPARISON_MODEL_KINDS,
    2,
  )));
  const nlsForm = formSection(nlsSettings, () => inLanguage(nlsDefinition), {
    ...nlsDefinition.initialValues,
    formula: NLS_SIMPLE.formula,
    data: nlsData,
    options: { start: NLS_SIMPLE.start },
  }, {
    "data-frame-picker": createValuePickerAdapter(() => [{
      id: "nls-demo", label: sampleText("nls.dataset"), value: nlsData,
    }], () => sampleText("nls.chooseData")),
    "record-input": numericRecordAdapter(),
  });
  const nlsAnovaForm = formSection(nlsAnovaSettings, () => inLanguage(nlsAnovaDefinition), {
    ...nlsAnovaDefinition.initialValues,
    fits: [],
  }, fitsAdapter(createModelResultMultiPickerAdapter(
    () => labelled(nlsModels.list(NLS_COMPARISON_MODEL_KINDS)),
    NLS_COMPARISON_MODEL_KINDS,
    2,
  )));
  const nlsSummaryForm = formSection(nlsSummarySettings, () => inLanguage(nlsSummaryDefinition), {
    ...nlsSummaryDefinition.initialValues,
  }, {
    "model-result-picker": createModelResultPickerAdapter(
      () => labelled(nlsModels.list(NLS_CONSUMER_MODEL_KINDS.nlsSummary)),
      NLS_CONSUMER_MODEL_KINDS.nlsSummary,
      () => sampleText("nlsSummary.choose"),
    ),
  });
  // The conditions of the metadata hide the options that do not apply to the selected fit (emmeans' ordinal mode for an
  // lmer fit): the registry knows which rStats.js function produced it.
  const emmeansContext = (): UiEvaluationContext => {
    const fitClass = mixedModels.fitClassOf(emmeansForm.values.object) ?? glmerModels.fitClassOf(emmeansForm.values.object);
    return fitClass ? { fitClass } : {};
  };
  const emmeansForm: FormSection = formSection(emmeansSettings, () => inLanguage(emmeansDefinition), {
    ...emmeansDefinition.initialValues,
    specs: "treatment",
  }, {
    "model-result-picker": createModelResultPickerAdapter(
      () => labelled([
        ...mixedModels.list(EMMEANS_CONSUMER_MODEL_KINDS.emmeans),
        ...glmerModels.list(EMMEANS_CONSUMER_MODEL_KINDS.emmeans),
      ]),
      EMMEANS_CONSUMER_MODEL_KINDS.emmeans,
      () => sampleText("emmeans.choose"),
    ),
    "record-input": jsonRecordAdapter,
  }, emmeansContext);

  /** Fits the treatment and the intercept-only lmer models, registers both, and chooses them in the forms below. */
  function fitLmerModels(): InvokeUiFunctionResult<ReturnType<typeof lmer>> {
    const treatmentResult = invokeUiFunction(lmer, lmerDefinition, lmerForm.values);
    if (!treatmentResult.ok) return treatmentResult;
    const interceptResult = invokeUiFunction(lmer, lmerDefinition, {
      ...lmerForm.values,
      formula: "response ~ 1 + (1 | subject)",
    });
    if (!interceptResult.ok) return interceptResult;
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
    emmeansForm.values = { ...emmeansForm.values, object: fit };
    lmerAnovaForm.values = {
      ...lmerAnovaForm.values,
      fits: [fit, interceptFit],
      "options.names": [sampleText("model.treatment", { n: modelNumber }), sampleText("model.intercept", { n: modelNumber })],
    };
    return treatmentResult;
  }

  /** Fits the reduced and the full glmer models, registers both, and chooses them in the comparison. */
  function fitGlmerModels(): InvokeUiFunctionResult<ReturnType<typeof glmer>> {
    const fullResult = invokeUiFunction(glmer, glmerDefinition, glmerForm.values);
    if (!fullResult.ok) return fullResult;
    const reducedResult = invokeUiFunction(glmer, glmerDefinition, {
      ...glmerForm.values,
      formula: "y ~ x + (1 | g)",
    });
    if (!reducedResult.ok) return reducedResult;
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
    glmerAnovaForm.values = {
      ...glmerAnovaForm.values,
      fits: [reducedFit, fullFit],
      "options.names": [sampleText("model.glmerReduced", { n: modelNumber }), sampleText("model.glmerFull", { n: modelNumber })],
    };
    return fullResult;
  }

  /** Fits an nls model from these values and registers it; the summary form gets the first fit registered. */
  function fitNlsModel(values: Record<string, unknown>): InvokeUiFunctionResult<ReturnType<typeof nls>> {
    const result = invokeUiFunction(nls, nlsDefinition, values);
    if (!result.ok) return result;
    const fit = result.value;
    const modelNumber = nlsModels.list(["nls"]).length + 1;
    nlsModels.register({
      id: "nls-" + modelNumber,
      label: labelModel("nls-" + modelNumber, () => sampleText("model.nls", { n: modelNumber, formula: fit.formula })),
      kind: "nls",
      value: fit,
    });
    if (nlsSummaryForm.values.fit === undefined) nlsSummaryForm.values = { ...nlsSummaryForm.values, fit };
    return result;
  }

  // the example fits, registered on load and chosen in the forms that take a fitted model (each form runs on a first
  // click; the fit buttons register more)
  fitLmerModels();
  fitGlmerModels();
  const simpleNls = fitNlsModel(nlsForm.values);
  const nestedNls = fitNlsModel({ ...nlsForm.values, formula: NLS_NESTED.formula, options: { start: NLS_NESTED.start } });
  if (simpleNls.ok && nestedNls.ok) nlsAnovaForm.values = { ...nlsAnovaForm.values, fits: [simpleNls.value, nestedNls.value] };

  addSafeClickHandler(runMixedButton, mixedResultOutput, () => {
    const result = fitLmerModels();
    if (!succeeded(lmerForm, mixedResultOutput, result)) return;
    show(mixedResultOutput, result.value);
    emmeansForm.render();
    lmerAnovaForm.render();
  });

  const runComparison = <T>(form: FormSection, output: HTMLElement, invoke: () => InvokeUiFunctionResult<T>): void => {
    if (!Array.isArray(form.values.fits) || form.values.fits.length < 2) {
      showMessage(output, "chooseTwo");
      return;
    }
    const result = invoke();
    if (succeeded(form, output, result)) show(output, result.value);
  };
  addSafeClickHandler(runLmerAnovaButton, lmerAnovaResultOutput, () => runComparison(lmerAnovaForm, lmerAnovaResultOutput,
    () => invokeUiFunction(lmerAnova, lmerAnovaDefinition, lmerAnovaForm.values)));

  addSafeClickHandler(runGlmerButton, glmerResultOutput, () => {
    const result = fitGlmerModels();
    if (!succeeded(glmerForm, glmerResultOutput, result)) return;
    show(glmerResultOutput, result.value);
    emmeansForm.render();
    glmerAnovaForm.render();
  });
  addSafeClickHandler(runGlmerAnovaButton, glmerAnovaResultOutput, () => runComparison(glmerAnovaForm,
    glmerAnovaResultOutput, () => invokeUiFunction(glmerAnova, glmerAnovaDefinition, glmerAnovaForm.values)));

  addSafeClickHandler(runNlsButton, nlsResultOutput, () => {
    const result = fitNlsModel(nlsForm.values);
    if (!succeeded(nlsForm, nlsResultOutput, result)) return;
    show(nlsResultOutput, result.value);
    nlsAnovaForm.render();
    nlsSummaryForm.render();
  });
  addSafeClickHandler(runNlsAnovaButton, nlsAnovaResultOutput, () => runComparison(nlsAnovaForm, nlsAnovaResultOutput,
    () => invokeUiFunction(nlsAnova, nlsAnovaDefinition, nlsAnovaForm.values)));

  addSafeClickHandler(runNlsSummaryButton, nlsSummaryResultOutput, () => {
    const result = invokeUiFunction(nlsSummary, nlsSummaryDefinition, nlsSummaryForm.values);
    if (!succeeded(nlsSummaryForm, nlsSummaryResultOutput, result)) return;
    const summary = result.value;
    // the coefficient table (a named matrix, which toBlocks lists by name), then sigma, df, deviance and n
    const coefficients: Block = {
      type: "table",
      title: { label: "coefficients" },
      // R's column names as words of rStats.js's format dictionaries, so the table follows the chosen language
      columns: summary.coefficients.cols.map((column) => COEFFICIENT_COLUMNS[column] ?? column),
      rowNames: summary.coefficients.rows,
      cells: summary.coefficients.values.map((row) => row.map((value) => format(value))),
    };
    const locale = formatLocaleFor(translator.locale);
    show(nlsSummaryResultOutput, summary, [coefficients, ...toBlocks(summary, locale ? { locale } : {})]);
  });

  addSafeClickHandler(runEmmeansButton, emmeansResultOutput, () => {
    const result = invokeUiFunction(emmeans, emmeansDefinition, emmeansForm.values, emmeansContext());
    if (!succeeded(emmeansForm, emmeansResultOutput, result)) return;
    // the summary: the estimates with their standard errors, degrees of freedom and confidence limits
    show(emmeansResultOutput, emmSummary(result.value));
  });

  // --- PCA (a matrix adapter) and the scores of new observations (a model-result adapter) ---------------------------
  const pcaDefinition = overloadOf("princomp", (parameters) => parameters[0]?.name === "x");
  const predictDefinition = overloadOf("princompPredict", (parameters) =>
    parameters[0]?.name === "fit" && parameters[1]?.name === "newdata");
  const predictFitParameter = predictDefinition.parameters.find((parameter) => parameter.name === "fit");
  const predictFitKinds = predictFitParameter ? modelResultKindsFromTypeText(predictFitParameter.typeText) : undefined;
  if (!predictFitKinds) throw new Error("The princompPredict fit type is not a registered result type.");
  const fittedModels: Array<{ id: string; label: string; kind: string; value: PrincompResult }> = [];
  const pcaForm = formSection(pcaSettings, () => inLanguage(pcaDefinition), {
    ...pcaDefinition.initialValues,
    x: pcaMatrix,
  }, createAnalysisMatrixAdapters("princomp", { x: pcaMatrix }));
  const predictForm = formSection(predictSettings, () => inLanguage(predictDefinition), {
    ...predictDefinition.initialValues,
    newdata: predictionMatrix,
  }, {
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
  });
  /** Runs the PCA of the form, registers the fit and chooses it for the scores of new observations. */
  function fitPca(): InvokeUiFunctionResult<PrincompResult> {
    const result = invokeUiFunction(princomp, pcaDefinition, pcaForm.values);
    if (!result.ok) return result;
    const fit = result.value;
    const modelNumber = fittedModels.length + 1;
    fittedModels.push({
      id: "pca-" + modelNumber,
      label: labelModel("pca-" + modelNumber, () => sampleText("model.pca", { n: modelNumber })),
      kind: "princomp",
      value: fit,
    });
    predictForm.values = { ...predictForm.values, fit };
    return result;
  }
  fitPca(); // the example fit

  addSafeClickHandler(runPcaButton, pcaResultOutput, () => {
    const result = fitPca();
    if (!succeeded(pcaForm, pcaResultOutput, result)) return;
    show(pcaResultOutput, result.value);
    predictForm.render();
  });
  addSafeClickHandler(runPredictButton, predictResultOutput, () => {
    const result = invokeUiFunction(princompPredict, predictDefinition, predictForm.values);
    if (succeeded(predictForm, predictResultOutput, result)) show(predictResultOutput, result.value);
  });

  // --- varimax: the same matrix adapter for a rectangular loadings matrix --------------------------------------------
  const rotationDefinition = overloadOf("varimax", (parameters) => parameters[0]?.name === "x");
  const rotationForm = formSection(rotationSettings, () => inLanguage(rotationDefinition), {
    ...rotationDefinition.initialValues,
    x: loadingMatrix,
  }, createAnalysisMatrixAdapters("varimax", { x: loadingMatrix }));
  addSafeClickHandler(runRotationButton, rotationResultOutput, () => {
    const result = invokeUiFunction(varimax, rotationDefinition, rotationForm.values);
    if (succeeded(rotationForm, rotationResultOutput, result)) show(rotationResultOutput, result.value);
  });

  for (const section of sections) section.render();
}

void main().catch((error: unknown) => {
  showRunError(resultOutput, error);
});
