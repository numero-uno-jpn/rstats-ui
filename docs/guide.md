# Generating settings forms for rStats.js

`@numero-uno-jpn/rstats-ui` (0.5.0, experimental) builds the settings form of a statistical function of
[rStats.js](https://github.com/numero-uno-jpn/rStats.js) from generated metadata, turns the form's values into the
function's arguments, and back. It is framework-neutral: a small DOM renderer is included, and the same definitions can
drive React, Vue or any other UI. It does no statistics; the functions are rStats.js's.

The metadata describes one rStats.js release (1.49.2 for this package version); see [Versions](#versions).

## 1. Install and load

```sh
npm install @numero-uno-jpn/rstats @numero-uno-jpn/rstats-ui
```

The metadata is split by area: `metadata/index.json` lists every function with the file that describes it
(`metadata/emmeans.json`, `metadata/mixed.json`, ...; 17 files, about 3 MB in all, `tests` the largest at about 1 MB).
Load only the areas you need and join them with `combineUiMetadata`.

```ts
import { emmeans } from "@numero-uno-jpn/rstats/emmeans";
import { lmer } from "@numero-uno-jpn/rstats/mixed";
import emmeansMetadata from "@numero-uno-jpn/rstats-ui/metadata/emmeans.json" with { type: "json" };
import mixedMetadata from "@numero-uno-jpn/rstats-ui/metadata/mixed.json" with { type: "json" };
import { combineUiMetadata, resolveUiDefinition, renderUiForm, invokeUiFunction } from "@numero-uno-jpn/rstats-ui";

const metadata = combineUiMetadata(emmeansMetadata, mixedMetadata);
```

In a browser without a bundler, fetch the same files (for example from
`https://cdn.jsdelivr.net/npm/@numero-uno-jpn/rstats-ui@0.5.0/metadata/index.json`); the sample app does this.

## 2. Functions and overloads

```ts
import { listUiFunctions } from "@numero-uno-jpn/rstats-ui";

const tests = listUiFunctions(metadata, "tests", "analysis");       // by area and role
const definition = resolveUiDefinition(metadata, "emmeans", "sig-01"); // a function name (or ID) and an overload ID
```

- `uiRole` is `analysis`, `support` (data input, plots) or `developer` (linear algebra, numerics, formatting); choose
  what your users see.
- A function with several TypeScript overloads has one entry per overload (`sig-01`, `sig-02`, ...), each with its own
  controls; `signature` shows the declaration. `resolveUiDefinition` needs the overload ID when there are several.
- A definition has `controls` (one per argument and option field: `path`, `widget`, `label`, `help`, `required`,
  `defaultValue`, `choices`, `acceptedValues`, `visibleWhen`, `min`/`max`/`integer`, `requiresAdapter`) and
  `initialValues` (the documented defaults, for the form to show).
- `choices` with `choicesOpen: true` are suggestions: the function also takes other values (an abbreviation, a number, a
  list or an object), so the control has no `acceptedValues` and such a value is no error. Offer them beside a free
  input.
- `valueKind` is `"numbers"` (a list of numbers) or `"number-or-numbers"` (one number or a list). A list has the widget
  `numeric-vector-input`; where one number and a list differ in meaning (`breaks` of `cut`: the number of intervals, or
  the break points) the widget stays `union-input`.
- `indexOf` (`{ argument, axis: "row" | "column", base: 0 | 1 }`) marks a control whose numbers are positions in another
  argument, for a picker of its rows or columns. The base differs between functions: `partialR` and `loess` count from
  0, `ca` and `mjca` from 1.
- `shorthand` (of a group) is the control that a string given in place of the object stands for (`pAdjust(p, "BH")`).
- `solvedFor` of the definition lists the groups of which **exactly one entry is left empty** and computed
  (`powerTTest`). Each entry has its `paths` (`powerRocTest` leaves its two sizes empty together) and `emptyAs`:
  `"omit"` (leave it out) or `"null"` (pass `null`; left out, the function would use its default, as `sigLevel`'s 0.05).
  The argument builder does not check this; the function throws.

## 3. From form values to arguments, and back

```ts
const built = buildFunctionArguments(definition, values, { fitClass: "lmer" });
if (built.ok) emmeans(...built.args);
else console.log(built.errors); // [{ path, code: "required" | "type" | "choice" | "range" | "unknown-control", message, ... }]

const result = invokeUiFunction(emmeans, definition, values, { fitClass: "lmer" }); // build and call
```

**Errors for a person, in any language.** Each error keeps its `code`, `path` and an English `message` (with the path
and details such as the TypeScript type, for logs) and carries what its text needs in every language: `messageId`
(`UI_INPUT_ERROR_MESSAGES`), `params` (`label`: the control's label, `path`, and `interval` for a range such as
`[0, 1]` or `(0, ∞)`) and `labelMessageId` (the control's label in the locale files). `formatUiInputError(error,
translator)` gives the text in the translator's language with the control's translated label:

```ts
if (!result.ok) messages = result.errors.map((error) => formatUiInputError(error, translator));
// ja: "「平均の変数」を指定してください。"  de: "Das Feld „Variablen der Mittelwerte“ ist erforderlich."  no translator: "Means variables is required."
```

| code | message ID | English |
| --- | --- | --- |
| `required` | `ui.error.required` | {label} is required. |
| `type` | `ui.error.type` | The value of {label} is not of the expected type. |
| `type` (a rest parameter that is not an array) | `ui.error.type.rest` | {label} must be a list of values. |
| `choice` | `ui.error.choice` | Choose one of the listed values for {label}. |
| `range` | `ui.error.range` | {label} must be in {interval}. |
| `range` (an integer with a range) | `ui.error.range.integer` | {label} must be an integer in {interval}. |
| `range` (an integer) | `ui.error.integer` | {label} must be an integer. |
| `unknown-control` | `ui.error.unknown-control` | {path} is not a setting of this form. |
| `unknown-control` (`__proto__` ...) | `ui.error.unknown-control.reserved` | The name {path} is not accepted. |

The texts are in `locales/<locale>/renderer.json` of every language (section 7). The label is looked up with the
translator (`labelMessageId`), else the label of the definition the error was built from, else the path; the text in
the translator's locale, its fallbacks, then this package's English. An error without a `messageId` (made by an
application) gives its `message`. The `shape` code of the type is reserved and never emitted.

- Values are keyed by control path; options can be a nested object (`{ options: { adjust: "tukey" } }`) or flat keys
  (`{ "options.adjust": "tukey" }`).
- **A key that matches no control is an error** (`unknown-control`, with its path: `bogus`, `options.bogus`), and
  the names `__proto__`, `constructor` and `prototype` are never accepted in any segment of a key. The value of a
  control that is not a group (a data frame, glm's `link: { power: 0.5 }`) is that control's own and is not looked
  into.
- **A cleared control is not given:** a value of `undefined` (an emptied number input) is left out, never passed as
  `{ trim: undefined }`, so the function uses its own default; a cleared required control is `required`.
- The accepted values of a control (`choice`) apply to a primitive value; an object value that its TypeScript type
  allows (glm's `link: { power }`) is checked against the type instead.
- A required options object whose fields are all left out (at their defaults or cleared) is passed as `{}`; a required
  field it lacks is reported once, as `required`.
- **A value equal to the documented default of an optional control is not passed** (the form still shows it). The
  function then uses its own default, so a default that does not apply to the call (emmeans' ordinal `mode` for a linear
  mixed model) never reaches the function, and the arguments are as short as a hand-written call. An options object
  left empty is left out.
- A key that names no control, or a field below a control that has none, is an `unknown-control` error; no value is
  dropped silently (but for hidden controls and defaults).
- Hidden controls (see [Conditions](#5-conditions-visiblewhen)) are not passed.
- `argumentsToFormValues(definition, args)` is the inverse: the form values of an existing call (each argument under its
  parameter name, over the defaults), for a form that edits a call.

```ts
const values = argumentsToFormValues(definition, [fit, ["treatment"], { adjust: "tukey" }]);
```

The round-trip test of this package runs this for every function with a recorded call (815 of the 923, 1230 calls):
arguments -> form values -> arguments equal the original (without defaults), and the result equals the direct call's.

## 4. The DOM renderer

```ts
let values = { ...definition.initialValues };
let errors = [];               // the errors of a failed run (section 3)
function render() {
  host.replaceChildren(renderUiForm(definition, {
    values,
    adapters,                 // widget name -> your component (section 6)
    translator,               // section 7
    context: { fitClass },    // section 5
    errors,                   // the input errors of the last run (section 3), shown at their controls
    onChange(path, value) { values = { ...values, [path]: value }; errors = []; render(); },
  }));
}
```

`errors` (an option) shows input errors in the form, each as `formatUiInputError` gives it in the translator's
language: under its control as `small.rstats-ui-error` (the input gets `aria-invalid="true"` and is described by it),
or, when its path is no visible control, in `div.rstats-ui-errors` at the top of the form. Announcing them (an
`aria-live` region) is the application's.

The renderer keeps no state: the application keeps `values` and renders again on `onChange`. It draws numbers, text,
check boxes, selects (with each choice's help) and JSON text areas for arrays and objects; a `union-input` takes JSON
or, when the text is not JSON, a string. A `numeric-vector-input` takes numbers separated by commas or spaces, or a JSON
array; a `union-input` of `valueKind: "number-or-numbers"` the same, where a single number is passed as a number. Open
choices (`choicesOpen`) are suggested in a text input (a `datalist`). A `vector-or-matrix-input` (crossprod's `x`, qrSolve's `b`) takes numbers
separated by commas or spaces (a vector), one row per line for a matrix (`1 2` / `3 4`), or a JSON array (`[1, 2]`,
`[[1, 2], [3, 4]]`; a matrix of one row only this way); other text, or rows of different lengths, is an input error
shown at the control (`setCustomValidity`) and no value is passed. A cleared input (an emptied number or such a text
area) gives `undefined`. Element IDs start with `idPrefix` (an option), by default `rstats-ui-<n>-` with a number of
its own for each rendered form, so two forms on one page never share an ID (the IDs change on each render; find a
control by its field's `data-path`). Required inputs get `required` / `aria-required`; hidden controls are
disabled. Number inputs get `min`, `max` and `step` from the value ranges. Help texts mark code with backticks
(`` `lm` ``, `` `"weibull"` ``): the renderer draws each pair as a `<code>` element, built from text only (never
`innerHTML`), and leaves the marks out of `title` attributes. Always pass the values through
`buildFunctionArguments` or `invokeUiFunction` before calling.

## 5. Conditions (`visibleWhen`)

About 450 controls carry a condition from the rStats.js contracts: when an option applies. The condition language is a
small DSL (no JavaScript): comparisons, `and` / `or` / `not`, parentheses, `exists(path)`, `length(path)` and the
predicates `isFinite`, `allFinite`, `allNonNegativeFinite`, `isInteger`, `allInteger`. Identifiers are control paths and
`fitClass`. A value that is not given counts as its default, and `undefined` equals `null` (`y != null` asks whether `y`
is given); `-0` equals `0` and `NaN` equals `NaN`. A control that is cleared (`undefined`, `null` or `""`, also one
with a default) has no value to order: an ordered comparison with it (`options.coincident >= 3`) is undecided, and an
undecided condition keeps the control. A comparison of two values of different types (a number with a string) is an
error of the metadata. `length(path)` takes arrays, typed arrays and strings (`null` or not given: undecided). Strings
are quoted with `"` or `'`, with the same escapes (`\n`, `\t`, `\\`, `\'`, `\"`, `\u00e9` ...).

`fitClass` is the name of the rStats.js function that produced the fitted model given to the function (`"lmer"`,
`"clm"`, `"glm"`, ...). The form cannot know it from the object, so the application supplies it, usually from its
model-result adapter (section 6). Without a `fitClass`, a condition that uses it does not hide the control (every
comparison with it is undecided, also `fitClass != null`).

```ts
getVisibleUiControls(definition, values, { fitClass: "lmer" }); // emmeans: lmerDf shown, mode and rescale hidden
```

`visibleWhenSource` says who wrote the condition: `verified` (checked by running the library), `llm` (written by a
language model and not refuted) or `contract-control`.

## 6. Adapters

Data frames, matrices, fitted models and records belong to the application's data model, so rstats-ui does not choose
how they are picked. `requiresAdapter: true` marks such controls; pass an adapter for the widget name:

```ts
const adapters: Record<string, UiWidgetAdapter> = {
  "data-frame-picker": ({ document, control, value, disabled, onChange }) => {
    const select = document.createElement("select");
    select.disabled = disabled;
    for (const dataset of datasets) {
      const option = new Option(dataset.label, dataset.id, false, dataset.data === value);
      select.append(option);
    }
    // the value is the data frame itself, not the UI's ID
    select.addEventListener("change", () => onChange(datasets.find((d) => d.id === select.value)?.data));
    return select;
  },
};
```

An adapter returns an element and calls `onChange` with the value the function takes (the original object, never a
JSON copy: a fitted model keeps its state). Without an adapter the renderer shows a disabled placeholder.

**Model-result adapters and `fitClass`.** Keep the fits your application made in a registry that remembers which
function made each (the sample's `examples/ui-generated-app/model-registry.ts`), list the kinds a consumer accepts, and
give the selected fit's kind as `fitClass`:

```ts
models.register({ id: "fit-1", label: "Treatment model", kind: "lmer", value: fit });
const fitClass = models.fitClassOf(values.object); // "lmer"
renderUiForm(definition, { values, adapters, context: { fitClass }, onChange });
invokeUiFunction(emmeans, definition, values, { fitClass });
```

The controls that need an adapter (analysis and support functions; `npm run metadata:gaps -- --markdown`
regenerates this list):

<!-- adapter-list:start -->
| widget | controls | functions |
|---|---:|---:|
| `model-result-picker` | 222 | 196 |
| `data-frame-picker` | 91 | 83 |
| `record-input` | 59 | 35 |
| `matrix-picker` | 11 | 10 |
| `data-vector-or-matrix-input` | 8 | 2 |
| `vector-or-matrix-picker` | 7 | 7 |
| `vector-or-column` | 4 | 1 |
| `data-frame-input` | 3 | 3 |
| `numeric-vector-or-matrix-input` | 2 | 1 |
| `select-or-object` | 2 | 1 |
| `contingency-table-input` | 1 | 1 |
| `factor-vector-input` | 1 | 1 |
| `number-or-count-pair-input` | 1 | 1 |
| `numeric-vector-or-cdf-input` | 1 | 1 |
| `numeric-vector-or-options-input` | 1 | 1 |
| `select-or-number-input` | 1 | 1 |

<details><summary><code>model-result-picker</code> (196)</summary>

`Anova`, `acfPlotData`, `alias`, `anova`, `aovSummary`, `arimaorder`, `asFactor`, `auc`, `balTab`, `baujat`, `betaregConfint`, `betaregPredict`, `betaregResiduals`, `betaregSummary`, `biplotData`, `blandAltmanPlotData`, `bootMerGlmer`, `bootMerLmer`, `btAbilities`, `caCoord`, `caSummary`, `ciAuc`, `ciCoords`, `clmAnova`, `clmConfint`, `clmNominalTest`, `clmPredict`, `clmScaleTest`, `clmSummary`, `clmVcov`, `clmmPredict`, `clmmSummary`, `clmmVcov`, `confint`, `confintGlmer`, `confintLmer`, `confintRma`, `confintRmaMv`, `contrast`, `coords`, `covRoc`, `coxZph`, `coxmePredict`, `coxphForestData`, `coxphResiduals`, `cumincPlotData`, `cusumPlotData`, `cutree`, `decompDesign`, `dendrogramData`, `dummyCoef`, `emmConfint`, `emmPlotData`, `emmSummary`, `emmTest`, `emmeans`, `emmipData`, `emtrends`, `ewmaPlotData`, `forecastEts`, `forecastFromArima`, `forecastPlotData`, `forecastStlm`, `free1wayConfint`, `free1waySummary`, `geeAnova`, `geePredict`, `geeQIC`, `geeSummary`, `geeVcov`, `glmConfint`, `glmCooksDistance`, `glmCovratio`, `glmDfbeta`, `glmDfbetas`, `glmDffits`, `glmHatvalues`, `glmInfluence`, `glmInfluenceMeasures`, `glmPredict`, `glmResiduals`, `glmRstandard`, `glmRstudent`, `glmSummary`, `glmerAnova`, `glmerPredict`, `glmerSummary`, `glmnetCoef`, `glmnetPredict`, `hclust`, `jointTests`, `kenwardRoger`, `labbePlotData`, `ldaPredict`, `lmCooksDistance`, `lmCovratio`, `lmDfbeta`, `lmDfbetas`, `lmDffits`, `lmDiagnosticsData`, `lmHatvalues`, `lmInfluence`, `lmInfluenceMeasures`, `lmRstandard`, `lmRstudent`, `lmerAnova`, `lmerContest`, `lmerPredict`, `lmerSummary`, `loglmResiduals`, `manovaSummary`, `matchWeights`, `metaSubgroup`, `metabias`, `metacum`, `metainf`, `metareg`, `mleConfint`, `mleProfile`, `mleSummary`, `multinomConfint`, `multinomPredict`, `multinomSummary`, `multinomVcov`, `naResid`, `naiveBayesPredict`, `netcomb`, `netgraphData`, `netleague`, `netmeasures`, `netrank`, `netsplit`, `nlsConfint`, `nlsPredict`, `nlsSummary`, `nlsVcov`, `ocCurves`, `pairs`, `polrConfint`, `polrPredict`, `polrSummary`, `polrVcov`, `powerRocTest`, `pprPredict`, `predict`, `predictAr`, `predictArima`, `predictBasis`, `predictCrr`, `predictHoltWinters`, `predictLoess`, `predictRma`, `predictRmaMv`, `predictSmoothSpline`, `predictionBandData`, `princompPredict`, `princompSummary`, `processCapability`, `profileRmaMv`, `proj`, `qccPlotData`, `refGrid`, `regrid`, `remainder`, `rlmSummary`, `rlmVcov`, `rocPlotData`, `rocTest`, `rqAnova`, `rqPredict`, `rqPredictInterval`, `rqSummary`, `seasadj`, `seasonalComponent`, `silhouette`, `simulateGlmer`, `simulateLmer`, `smoothRoc`, `survPlotData`, `survTableData`, `survfit`, `survfitCoxph`, `survregPredict`, `survregResiduals`, `thetaMd`, `thetaMl`, `thetaMm`, `timepoints`, `tobitSummary`, `trendcycle`, `trimWeights`, `trimfill`, `tsSmooth`, `varRoc`, `weightSummary`, `worstErrors`

</details>

<details><summary><code>data-frame-picker</code> (83)</summary>

`add1`, `aggregate`, `ansariTest`, `aov`, `aovEz`, `balTab`, `bartlettTest`, `betareg`, `betaregPredict`, `btm`, `clm`, `clmPredict`, `clmm`, `clmmPredict`, `coxme`, `coxph`, `drop1`, `dummyCoef`, `flignerTest`, `friedmanTest`, `geePredict`, `geeglm`, `getInitial`, `glm`, `glmNb`, `glmer`, `glmerPredict`, `johnsonNeyman`, `kruskalTest`, `lda`, `lm`, `lmer`, `lmerPredict`, `loess`, `manova`, `mauchlyTest`, `mediate`, `merge`, `modelMatrix`, `modelTables`, `moderatedMediation`, `moodTest`, `multinom`, `multinomPredict`, `naiveBayes`, `nls`, `nlsPredict`, `onewayTest`, `pageTest`, `pivotLonger`, `pivotWider`, `polr`, `polrPredict`, `ppr`, `quadeTest`, `replications`, `rlm`, `rma`, `rmaGlmm`, `rmaMv`, `roc`, `rq`, `rqPredict`, `rqPredictInterval`, `simSlopes`, `simulateGlmer`, `simulateLmer`, `split`, `step`, `stepAIC`, `subset`, `survSplit`, `survfit`, `survreg`, `survregPredict`, `tTest`, `tmerge`, `tmergeCounts`, `toRows`, `tobit`, `varTest`, `weightit`, `xtabs`

</details>

<details><summary><code>record-input</code> (35)</summary>

`aggregate`, `aov`, `balTab`, `betareg`, `btm`, `clm`, `clmm`, `coxme`, `coxph`, `distSummary`, `dummyCoef`, `emmeans`, `emmipData`, `emtrends`, `glmNb`, `glmer`, `jointTests`, `lm`, `lmer`, `loglm`, `mediate`, `modelMatrix`, `multinom`, `naiveBayes`, `nls`, `ordinalProbData`, `pivotLonger`, `polr`, `refGrid`, `rmaMv`, `rq`, `survreg`, `tmerge`, `tobit`, `xtabs`

</details>

<details><summary><code>matrix-picker</code> (10)</summary>

`cov2cor`, `covWt`, `glm`, `mahalanobis`, `mauchlyTest`, `mvrnorm`, `princomp`, `promax`, `rWishart`, `varimax`

</details>

<details><summary><code>data-vector-or-matrix-input</code> (2)</summary>

`cor`, `cov`

</details>

<details><summary><code>vector-or-matrix-picker</code> (7)</summary>

`glm`, `glmNb`, `lm`, `mahalanobis`, `predictionBandData`, `princompPredict`, `svyglm`

</details>

<details><summary><code>vector-or-column</code> (1)</summary>

`glm`

</details>

<details><summary><code>data-frame-input</code> (3)</summary>

`corTest`, `ksTest`, `wilcoxTest`

</details>

<details><summary><code>numeric-vector-or-matrix-input</code> (1)</summary>

`chisqTest`

</details>

<details><summary><code>select-or-object</code> (1)</summary>

`glm`

</details>

<details><summary><code>contingency-table-input</code> (1)</summary>

`fisherTest`

</details>

<details><summary><code>factor-vector-input</code> (1)</summary>

`chisqTest`

</details>

<details><summary><code>number-or-count-pair-input</code> (1)</summary>

`binomTest`

</details>

<details><summary><code>numeric-vector-or-cdf-input</code> (1)</summary>

`ksTest`

</details>

<details><summary><code>numeric-vector-or-options-input</code> (1)</summary>

`wilcoxTest`

</details>

<details><summary><code>select-or-number-input</code> (1)</summary>

`meanAD`

</details>
<!-- adapter-list:end -->

## 7. Languages

The texts of every control (label, help, the help of each choice) and the renderer's own texts are in eight
languages, with the tags of rStats.js's `/locales`: English (`en`), Japanese (`ja`), Simplified Chinese (`zh-Hans`),
Korean (`ko`), Spanish (`es`), German (`de`), French (`fr`) and Brazilian Portuguese (`pt-BR`). The texts of the
functions come from rStats.js's specification, `spec/rstats-cs/locales/`: English from its TSDoc and UI
specification, the seven translations in the same place, shape and rules (machine-translated: treat them as drafts that
an application may replace). The renderer's own texts are in `scripts/renderer-messages.json`, in all eight languages.
`locales/index.json` lists the languages (name, source, number of messages, how many are machine-translated and
missing) and the areas.

**Files.** One file per language and area, like the metadata: `locales/<locale>/<area>.json`, where the area is the
name of the function's metadata file (`metadata/index.json` gives `file: "emmeans.json"`), and
`locales/<locale>/renderer.json` for the renderer's own texts (`UI_RENDERER_MESSAGES`, such as the select
placeholder) and the texts of the input errors (`UI_INPUT_ERROR_MESSAGES`, section 3). Each file is a locale resource (`{ locale, messages }`). Load the areas your forms show, renderer.json,
and English as the fallback; join them (and your own messages, last) with `createUiLocalizationCatalog`.

```ts
// in the browser: the areas of the functions shown, in English (the fallback) and the chosen language
const areas = ["emmeans", "mixed"];
const load = (locale: string) => Promise.all([...areas, "renderer"].map(async (area) =>
  (await fetch(`${base}/locales/${locale}/${area}.json`)).json()));

async function useLanguage(locale: string) {
  const catalog = createUiLocalizationCatalog(...await load("en"), ...await load(locale), ...myMessages);
  translator = createUiTranslator(catalog, locale);
  definition = resolveUiDefinition(metadata, "emmeans", "sig-01", translator);
  render();                                // renderUiForm(definition, { values, translator, ... }); values stay
}
```

With a bundler, import the files: `import emmeansDe from "@numero-uno-jpn/rstats-ui/locales/de/emmeans.json" with
{ type: "json" };`. The sample app (`examples/ui-generated-app/main.ts`) loads each language once, when it is chosen.

**Fallback.** A message is looked up in the requested locale, its parents (`pt-BR`, then `pt`), the language with its
likely script and region (`zh-CN` and `zh` find `zh-Hans`, `pt` finds `pt-BR`), and then the fallback locales
(`["en"]` unless `fallbackLocales` says otherwise). A message that no resource has keeps the metadata's English text.
A later resource of the same locale overrides an earlier one, so an application can replace any text.

**Message IDs.** A control's text is `<function>:<overload>:<path>:<field>`, a choice's adds `=` and the value as
JSON:

```text
emmeans:sig-01:options.lmerDf:label
emmeans:sig-01:options.lmerDf="asymptotic":help
```

The function is the public name (unique in rStats.js; `anova` and `Anova` differ by case only), so a number value is
`=1` and the string "1" is `="1"`. `createUiControlMessageId(functionName, overloadId, path, field)` and
`createUiChoiceMessageId(functionName, overloadId, path, value, field)` build them ("%", ":" and "=" inside a part are
escaped; no rStats.js name has them). The overload is part of the ID: a text shared by several overloads of a function
is repeated in each (about 10 % of the messages, which compression removes), so one look-up finds a message and
replacing it changes one overload only.

**Coverage.** Every message of the English (12,465: labels, help texts, choice help, the renderer's texts and the input errors') is in
every language. Help texts: 149 controls of the analysis and support functions have none in any language (no TSDoc in
rStats.js).

**Presentation.** The texts are written as a form shows them. rStats.js's TSDoc links become inline code:
`{@link lm}` is `` `lm` `` and `{@link lm | the fit}` is "the fit", in the metadata (labels, help, function
descriptions) and in every language; placeholders such as `{widget}` stay. Show the inline code with `splitUiInlineCode`
(section 9) or the DOM renderer.

**Changing a translation.** Translations, their terminology (`spec/rstats-cs/locales/terms/`) and their checks are in
rStats.js (`scripts/rstats-cs/locales.mjs`, see `spec/rstats-cs/README.md` there). This package only writes its locale
files from them (`scripts/build-metadata.mjs`); a translation whose English has changed is left out, and the form shows
the English.

## 8. Value ranges

The contracts' constraints become `min`, `max`, `exclusiveMin`, `exclusiveMax` and `integer` (for an array: of each
element), with `constraintSource`. Ranges that were `verified` (invalid values throw in the library, valid ones do not)
are checked by `buildFunctionArguments` (error code `range`); ranges written by a language model (`llm`) are only shown
as hints (input `min`/`max`).

## 9. Other frameworks

Render `definition.controls` yourself: `path` as the state key, `widget` to choose a component, `getVisibleUiControls`
and `isUiControlEnabled` for conditions, `localizeUiControl` (done by `resolveUiDefinition` with a translator) for
texts, and `buildFunctionArguments` / `invokeUiFunction` to call.

Help texts mark code with backticks. `splitUiInlineCode(text)` splits a text into segments `{ text, code }`; draw a
code segment as your framework's code element, as text (not as HTML: the texts come from metadata and translations).
An unpaired backtick stays plain text.

```tsx
import { splitUiInlineCode } from "@numero-uno-jpn/rstats-ui";

const Help = ({ text }: { text: string }) => (
  <small>{splitUiInlineCode(text).map((segment, i) => segment.code ? <code key={i}>{segment.text}</code> : segment.text)}</small>
);
```

## 10. The sample's adapters

`examples/ui-generated-app/` (published on GitHub Pages) has adapters an application can start from:

- `matrix-adapters.ts`: a JSON numeric matrix editor (`matrixInputAdapter`) that rejects empty, ragged, non-numeric
  and non-finite input, and `createAnalysisMatrixAdapters(functionName, matrices)` that binds it to the matrix controls
  of one function (cov2cor, covWt, glm, mahalanobis, mauchlyTest, mvrnorm, promax, rWishart, princomp, varimax); a
  vector-or-matrix picker keeps a `number[]` or a `number[][]` as given.
- `model-registry.ts`: the fitted-model registry (`register`, `list(kinds)`, `fitClassOf`) with the kinds each
  consumer accepts (emmeans: lm, aov, glm, manova, lmer, glmer, clm, clmm, polr, coxph, coxme, emmprep and grids;
  emtrends takes fitted models only).
- `model-multi-adapter.ts`: single and multiple fitted-model pickers (lmerAnova, glmerAnova and nlsAnova need two or
  more fits).
- `record-adapters.ts`: record editors for records of a known shape (`numericRecordAdapter` for `nls.options.start`,
  `distSummary.params`, `mediate.options.covariates`; `namedMatrixRecordAdapter` for `rmaMv.options.R`; registries of
  callbacks and operations for `pivotLonger` and `tmerge`, whose values cannot be JSON).

These adapters check the form of the input only; the statistical conditions (a covariance matrix being positive
definite ...) stay with the rStats.js functions.

## Versions

- The metadata of a release of this package describes one rStats.js release; `metadata/index.json` records it
  (`rstats.version`, the tag, the commit the metadata was made from, and `srcEqualsTag`: the library code of that commit
  is the tag's). Use the rStats.js version it names.
- `scripts/build-metadata.mjs --rstats <rStats.js repository> --ref <ref>` remakes the metadata, the locale files and
  (with `--calls`) the round-trip fixture from a commit of rStats.js whose `src` equals the release tag (it refuses
  otherwise).
- 0.x is experimental: fields may change between minor versions.

## Limits

- The metadata describes the TypeScript API and the contracts' labels, conditions and ranges; it does not prove that
  an input is statistically meaningful. The functions check their inputs themselves.
- Conditions and ranges marked `llm` were written by a language model and checked where a base call made it possible;
  treat them as hints.
- Hiding a control never changes a function: it only leaves the value out of the call.

## 11. Preflight (before calling a function)

```ts
import { preflightUiFunction, formatPreflightFinding } from "@numero-uno-jpn/rstats-ui";

const checked = preflightUiFunction(definition, values, {
  adapter: {
    rowCount: () => data.time.length,
    columnNames: () => Object.keys(data),
    readColumn: (name) => data[name],
  },
});
const messages = checked.findings.map((finding) => formatPreflightFinding(finding, translator));
if (!checked.ok) {
  // Do not call the statistical function while a blocking input error remains.
}
if (!checked.complete) {
  // Tell the user that some conditions could not be checked before execution.
}
```

Preflight checks the selected overload and form values without invoking the statistical function. It reuses the
form's required/type/choice/verified-range checks and adds the checks supported by the overload's levels, role and
scale metadata and the application's read-only data adapter. `formatPreflightFinding` localizes each finding and its
remedy. The adapter exposes only row count, column names and column values; it does not give rstats-ui permission to
change the data.

- `ok` means that no blocking error was found by the checks that ran. It does **not** mean that every possible
  error was ruled out.
- `complete` is false when a relevant condition or input could not be checked. Show the limitations instead of
  presenting an incomplete check as success.
- Warnings and unknown findings do not block a run. A blocking error does; `invokeUiFunction` remains the final
  validation when the function is called.
- `dataUsageEstimate` reports observed missing/non-finite row patterns. Its counts are marked `estimated` when
  the function-specific exclusion policy is not known; it does not claim that every such row will be dropped.

Preflight cannot predict all errors. Statistical assumptions, model convergence, function-specific rules that are not
represented in metadata, and conditions that need data the adapter cannot read may only become apparent when the
function runs. A preflight pass is not a guarantee that the call will succeed and is not a replacement for the
function's own validation.
