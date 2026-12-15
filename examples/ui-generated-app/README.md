# UI 自動生成サンプル

このサンプルは、生成済み UI metadata から `mean`、`tTest` formula overload、LMM / GLMM / NLS の推定・比較、`princomp`、`princompPredict` の設定フォームを構築し、入力値を既存の rStats.js 関数へ渡すブラウザーアプリです。関数専用のフォーム項目は手書きしていません。

- `mean`: built-in numeric-vector input
- `tTest`: アプリ側の `data-frame-picker` adapter で DataFrame を選択
- `lmer` / `lmerAnova`: DataFrame adapter で反復測定データを選び、入れ子の2モデルを推定して multi-fit picker から尤度比比較を実行
- `glmer` / `glmerAnova`: binomial の grouped data で入れ子の GLMM を推定し、multi-fit picker から尤度比比較を実行
- `nls` / `nlsAnova`: 同じ DataFrame に対する入れ子の非線形モデルを順に登録し、NLS 専用 multi-fit picker から F 検定を実行
- `emmeans`: `model-registry.ts` の kind registry を通じ、元の lmer fit object を選び、推定周辺平均を計算。registry の `fitClassOf` が選んだ fit を作った関数 (`fitClass`) を返し、メタデータの条件が lmer に当てはまらない option (順序モデル用の `mode` など) を隠す
- `princomp` / `varimax`: 同じ `matrix-picker` adapter で観測データ行列と矩形の因子負荷量行列を入力
- `princompPredict`: `model-result-picker` adapter で直前に作成した PCA fit を選び、別の数値行列を渡す
- `record-input`: `record-adapters.ts` に汎用 JSON record と、数値 map / 文字列ペア map / callback registry / named matrix / time-operation registry の専用 adapter factory を用意

`matrix-adapters.ts` の `createAnalysisMatrixAdapters(functionName, defaults)` は、関数名と許可された引数 path を照合して共通 matrix adapter を接続します。JSON を解析し、空行列・不揃いの行・非数値・非有限値を拒否してから数値行列を渡します。adapter 生成時には default matrix の形状・有限性と登録 path も検査し、初期値の不正や関数への誤接続を早期に拒否します。analysis role の matrix controls は cov2cor / covWt / glm / mahalanobis / mauchlyTest / mvrnorm / promax / rWishart / princomp / varimax の10関数・11 parameter paths で同じ adapter を再利用できます。princomp は `x` に加え `options.covmat` も matrix control なので、両 path に個別の default matrix を登録します。record adapter は JSON object のみを受け付け、null / 配列 / scalar を拒否します。vector-or-matrix adapter は有限な数値ベクトルも受け付け、API が許す両方の形を保持します。model-result adapter も UI 用 ID ではなく、選択した fit object 本体を渡します。`model-registry.ts` は emmeans に加え、betareg / nls / multinom / rlm / rq / glmnet / rma / rmaMv / AR / ARIMA / ETS / StructTS / clustering / distance / MSTL の typed result kind と consumer-specific allowlist を登録する app-side registry です。実際に利用可能な候補はアプリが生成・保持した object だけです。

## 起動方法

リポジトリのルートで実行します。

```sh
npm ci
npm run example:build
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

ブラウザーで <http://127.0.0.1:8000/> を開きます。

`npm run example:build` (`scripts/build-example.mjs`) は `main.ts` を esbuild で `site/app.js` にまとめ、`index.html`・`metadata/*.json`・`locales/<言語>/<分野>.json` (と `index.json`) とこのサンプルの `locales/catalog.json` を `site/` に写します。rStats.js は bundle に含めず、`index.html` の import map で jsDelivr (`https://cdn.jsdelivr.net/npm/@numero-uno-jpn/rstats@<メタデータの版>/dist/<分野>.js`) から読みます。メタデータは `metadata/index.json` で必要な分野のファイルだけを選んで読みます。GitHub Pages には `.github/workflows/pages.yml` が同じ `site/` を公開します。

## この例が示すこと

1. 生成済みのメタデータ (`metadata/index.json` と分野ごとのファイル) を読み、`combineUiMetadata` でまとめる。
2. 関数 ID と overload ID から `ResolvedUiDefinition` を取得する。
3. `renderUiForm` で control 定義からフォームを描画する。
4. 入力状態をアプリ側で保持する。
5. `invokeUiFunction` で入力を検証し、既存の関数を呼び出す。
6. DataFrame / matrix / model-result のアプリ固有 adapter が、UI 選択値ではなく実際の関数入力オブジェクトを渡す。

これは vanilla DOM のサンプルです。データ管理、adapter、エラー表示、結果表示、テーマ、状態管理はアプリ側で拡張できます。


## record-input の用途別 adapter

`record-adapters.ts` は次の専用 factory を提供します。

- `groupingLabelsAdapter`: `aggregate.by` の名前付き grouping map。意味を推測せず、object を argument builder に渡します。
- `numericRecordAdapter()`: `distSummary.params`、`mediate.options.covariates`、`nls.options.start` の有限数値 map。
- `stringPairRecordAdapter`: `btm.options.contestCovariates` の名前付き文字列ペア。
- `namesTransformAdapter(callbacks)`: `pivotLonger.options.namesTransform` の callback ID を、アプリ側に登録した関数本体へ解決します。JSON に関数を保存しません。
- `namedMatrixRecordAdapter`: `rmaMv.options.R` の names / values 形式の名前付き正方数値行列 map。
- `timeOperationRegistryAdapter(operations)`: `tmerge.options.ops` の操作 ID を、アプリ側に登録した operation value へ解決します。

`createRecordInputAdapters(functionName, registries)` で関数ごとの adapter map を取得できます。これらは入力形式の adapter であり、関数固有の統計的制約や operation の意味を再実装しません。最終的な引数 shape は通常の argument builder と既存 API が検査します。callback / operation の registry value は JSON 化せず、元の関数・object を保持します。


## Adapter の入力境界

- model-result registry は空の ID / label、未登録 kind、null / primitive の値を拒否します。fit / result object は元の object reference のまま保持します。
- rmaMv の named-matrix map は、空でない一意な names と、names と同じ次数の有限な数値正方行列を要求します。対称性・正定値性などの統計的制約は adapter で推測せず、rmaMv 本体に委譲します。

## UI localization (i18n)

For the areas of the functions it shows (from `metadata/index.json`), the sample loads the package's `locales/<locale>/<area>.json` and `locales/<locale>/renderer.json` (every control's label, help and choice texts, and the renderer's own texts): English, the fallback, and the chosen language, each once. It joins them with its own messages in `locales/catalog.json` (`createUiLocalizationCatalog`). The language selector (English, 日本語, 简体中文, 한국어, Español, Deutsch, Français, Português (Brasil)) resolves every generated form again with the new translator and renders it, keeping the input values. The page is in English by default. Its own texts (headings, buttons, messages, the adapters' messages and the model labels) are in `sample-texts.ts` in English and Japanese, joined to the same catalog as locale resources (message IDs `sample.<id>`), so the selector switches them too; the six other languages fall back to English for them. The page's elements name their text with `data-text`; a message shown in an output keeps its ID and follows the language, a result does not. Inline code in these texts is marked with backticks and drawn as `<code>` with `splitUiInlineCode`, like the help texts of the forms.

Every form starts with example values and runs on a first click: the mean's numbers, the two-group comparison's formula
and data set, and a fitted model in each form that takes one (two lmer, two glmer and two nls fits and a PCA, fitted
and registered when the page loads; the fit buttons register more). A result shows its main numbers as tables, from
rStats.js's `toBlocks` with the words of `resolveText` (`localeJa()` for Japanese, English for the other languages), and
the whole value as JSON in a collapsed `<details>` (`result-view.ts`). The input errors of a run are shown at their
controls (the renderer's `errors` option) and in the output, in the chosen language with the control's label
(`formatUiInputError`). `test/sample-first-click.browser.mjs` clicks every button once on a fresh page, in English,
Japanese and German.

The public UI API exports `createUiTranslator`, `createUiControlMessageId`, `createUiChoiceMessageId`, `validateUiLocalizationCatalog`, `validateUiLocalizationReferences`, and `getUiLocalizationCoverage`. The message ID helpers derive short, stable IDs from the function's public name, the overload ID, the control path, the message field and (for choices) the API value as JSON: `emmeans:sig-01:options.lmerDf:label`, `emmeans:sig-01:options.lmerDf="asymptotic":help`. Pass the translator as the fourth argument to `resolveUiDefinition(manifest, functionIdOrName, overloadId, translator)`; the resolved controls then contain localized labels, help, and choice descriptors. `renderUiForm` also accepts the translator for renderer-owned strings such as the select placeholder.

Control and choice metadata may provide stable `labelMessageId` / `helpMessageId` values. Locale resources are independent of generated API metadata. Missing messages fall back through the requested locale's language parents (`pt-BR` → `pt`), the language's likely script and region (`zh-CN` finds `zh-Hans`, `pt` finds `pt-BR`) and then the configured fallback locales (English by default), finally retaining the original metadata text. Applications may inject an ICU MessageFormat-compatible formatter through `createUiTranslator` without making that formatter a dependency of rStats.js.

Choice descriptors keep the exact API value separate from the localized label and help. For example, a value such as `BH` remains `BH` in the arguments regardless of the selected display language. The localization validator checks BCP 47 locale tags, duplicate locale resources, required message coverage, unreferenced messages, message values, and named-placeholder parity. `getUiLocalizationCoverage` and `validateUiLocalizationReferences` also expose coverage diagnostics to applications.


### Registry identity and mutation boundaries

- callback / operation registry IDs must be non-empty, and each registered callback / operation value must have one unambiguous ID. The adapter resolves IDs into null-prototype maps so names such as `__proto__` remain ordinary data keys.
- model-result registry entries validate the descriptor at registration and freeze a shallow copy of that descriptor. The underlying fitted model remains the exact original object reference; it is never cloned or serialized.
- `test/ui-adapters.test.ts` covers model object identity, descriptor immutability, kind filtering, invalid registrations, duplicate IDs, callback / operation registry ambiguity, all eight function-scoped record-input registrations, matrix adapter path / shape / finite-value boundaries, and all 10 analysis matrix function registrations, and all 13 emmeans model / result kind registrations.


### Record adapter regression coverage

`test/ui-adapters.test.ts` exercises the sample record adapters with concrete JSON values, not only factory registration. The cases cover grouping maps, finite numeric maps, string-pair maps, named square matrices, callback and time-operation registry resolution, rejection of unknown registry IDs, and preservation of the exact callback / operation references. It also covers `__proto__` as an ordinary user-supplied map key; registry display maps use null-prototype objects so that this key is not treated as JavaScript prototype mutation.

These are authored regression tests. They have not been executed in this implementation pass; do not interpret their presence as a passing Vitest or browser run.


### Consumer-specific model kind allowlists

The sample registry now exports separate allowlists derived from the public function contracts:

- `EMMEANS_OBJECT_KINDS`: fitted models, `emmprep`, and `emmGrid`.
- `EMTRENDS_FIT_KINDS`: fitted models and `emmprep`; an existing `emmGrid` is not a valid `emtrends` input.
- `REF_GRID_FIT_KINDS`: fitted models and `emmprep`; `refGrid` constructs a grid and does not take an existing grid as its fit input.
- `JOINT_TESTS_OBJECT_KINDS`: fitted models, `emmprep`, and an existing `emmGrid`.

The existing `EMMEANS_MODEL_RESULT_KINDS` export remains as a backward-compatible alias. Pass the allowlist for the actual consumer to the picker; do not expose every registered object to every emmeans-family function.


The matrix adapter regression cases also exercise widget dispatch for all ten analysis-role matrix controls: the function-specific path selects its own default matrix, edited finite rectangular matrices reach `onChange`, and a path registered to another function is rejected. This test coverage is at the adapter boundary; the sample's actual statistical invocation examples remain `princomp` and `varimax`.


The emmeans-family model picker is wired to `EMMEANS_CONSUMER_MODEL_KINDS`, a single consumer-keyed contract map. The current sample uses the `emmeans` entry; the same registry can filter candidates for `emtrends`, `refGrid`, and `jointTests` without accidentally offering an existing `emmGrid` to consumers that require a fitted model or `emmprep` result. Regression coverage checks the mapping and the grid exclusions.


The matrix adapter factory also covers both matrix-valued inputs of `princomp`: the observation matrix `x` and the optional covariance matrix `options.covmat`. The factory strips the `options.` prefix only for path lookup; the original API path is retained in the generated control. The observation matrix has a sample default, while the optional covariance editor starts blank and remains omitted until the user enters a matrix. Clearing that editor emits `undefined`, not an empty matrix.


The UI metadata CI workflow includes `test/ui-adapters.test.ts`; it runs the sample adapter contract tests alongside the UI runtime, localization, and package area tests. The current verified run executes 30 adapter-specific regression tests as part of the 61-test UI suite.


The sample registry declares the `lm`-only consumers `confint`, `predict`, `lmCooksDistance`, `lmCovratio`, `lmDfbeta`, `lmDfbetas`, `lmDffits`, `lmDiagnosticsData`, `lmHatvalues`, `lmInfluence`, `lmInfluenceMeasures`, `lmRstandard`, `lmRstudent`, and `predictionBandData`. Their public signatures take `LmResult`; the picker must not offer an `lmer` result merely because both are regression fits.


The same result-kind registry includes GLM consumers `glmSummary`, `glmResiduals`, `glmHatvalues`, `glmRstandard`, `glmCooksDistance`, `glmPredict`, `glmCovratio`, `glmDfbeta`, `glmDfbetas`, `glmDffits`, `glmInfluence`, `glmInfluenceMeasures`, `glmRstudent`, `thetaMd`, `thetaMl`, and `thetaMm`. Their public signatures consume `GlmResult`, so the picker admits `glm` fits and excludes ordinary `lm` fits.


Mixed-model consumers are also separated: `LMER_CONSUMER_MODEL_KINDS` covers the single-fit consumers `bootMerLmer`, `confintLmer`, `kenwardRoger`, `lmerPredict`, `lmerAnovaSingle`, `lmerSummary`, `lmerContest`, and `simulateLmer`; `GLMER_CONSUMER_MODEL_KINDS` covers the corresponding `glmer` single-fit consumers. The comparison overloads are distinct: `LMER_COMPARISON_MODEL_KINDS` allows only `lmer` fits, while `GLMER_COMPARISON_MODEL_KINDS` allows `glmer`, `lmer`, and `glm` fits. The comparison contracts require an array of at least two fits, so they need a multi-select adapter; the current sample's single-result picker is not presented as implementing that array UI. This prevents a generalized mixed-model fit from being offered to a single-fit `lmer` consumer or vice versa.


The same consumer-kind registry now covers ordinal and survival model families: CLM, CLMM, and polr consumers are restricted to their corresponding fit kinds; Cox proportional-hazards consumers use `coxph`, while `coxmePredict` uses `coxme`. These lists are based on the declared fit result types, not on broad labels such as “regression model”.


The ANOVA-family filters distinguish ordinary linear-model fits, `aov` strata fits, and MANOVA results. `aovSummary` and `proj` explicitly admit both `lm` and `aov` result kinds where their overloads permit them; `manovaSummary` accepts only `manova`. This avoids using a single broad “ANOVA” kind for structurally different result objects.


The model-result consumer maps now cover the main regression families (lm / glm / lmer / glmer), ordinal models (clm / clmm / polr), survival fits (coxph / coxme), and ANOVA / MANOVA consumers, in addition to the emmeans family. These are explicit kind allowlists based on each function's public fit type. They are registry contracts and regression-tested filters; only the emmeans picker and PCA picker are currently wired as visible sample forms. The `lmerAnova` and `glmerAnova` array-comparison overloads have separate kind lists and still need a multi-select UI adapter.


The registry's supported kind universe now extends beyond emmeans fits to the typed result families present in the UI metadata (including beta regression, nonlinear fits, multinomial models, meta-analysis, time-series, clustering, and diagnostics). `modelResultKindsFromTypeText` maps a simple named result type or union to app-owned kinds; broad `object` inputs and array-of-fits overloads deliberately return `undefined` and require an explicit consumer contract. The PCA prediction form now derives its picker allowlist from the selected `princompPredict` overload's `fit` parameter type, rather than hardcoding `princomp`. The emmeans family still uses explicit allowlists because its public fit parameter is intentionally typed as `object`.


In the current generated inventory, 156 of the 166 model-result-picker controls have a simple named result type or union that can be resolved by this map; the remaining 10 use broad `object` types and therefore rely on the explicit emmeans-family consumer allowlists. The type map is intentionally conservative: an unrecognized alias, broad object, or array-of-fits type does not silently become an unrestricted picker.


The sample also provides `createModelResultMultiPickerAdapter` for array-of-fits overloads. It filters candidates by the overload-specific allowlist, preserves the original fitted-object references, returns selections in registry order, and marks fewer than the required minimum (two by default) as invalid. It is covered by the adapter test suite; the `lmerAnova` / `glmerAnova` comparison forms have not yet been added to the visible demo.


The visible `lmerAnova` and `glmerAnova` forms fit nested models on the same data object and pass the original fit references through the multi-select adapter to each array overload. LMM REML fits are refitted with ML by the default comparison behavior. The adapter enforces the two-fit minimum and does not emit onChange during initial rendering.


The GLMM registry is separate from the LMM registry so that the picker does not offer fits built on a different data object. The GLMM comparison allowlist follows the public overload contract (`glmer`, `lmer`, `glm`), while the sample itself registers only the two compatible GLMM fits.


### Mixed-model comparison regression tests

`test/ui-mixed-integration.test.ts` fits the same nested LMM / GLMM examples used by the sample, invokes each comparison overload through `invokeUiFunction`, and checks finite likelihood-ratio statistics and p-values. It also exercises the multi-fit adapter's selection validity, allowed-kind filtering, registry ordering, and object identity. `test/ui-generated-app.browser.mjs` drives the actual sample in Chromium, including the zero / one / two selection states and both comparison actions; the UI metadata workflow runs both test files after building the example.


### Model-result picker contracts

Most fitted-result inputs are resolved from their declared TypeScript result aliases by `modelResultKindsFromTypeText`. The remaining broad `object` inputs use explicit consumer allowlists in `model-registry.ts`, rather than offering every registered result indiscriminately:

- `emmeans` (three overloads), `emtrends` (three overloads), `refGrid`, `jointTests`, and `emmipData` use their respective emmeans-family fit / grid allowlists. Grid objects are offered only to consumers whose contracts accept an `emmGrid`.
- `naResid` uses a fit-only allowlist. It excludes `EmmGrid`, `emmprep`, forecast outputs, and plot-only objects; its input is a fitted result whose optional `naAction` metadata can restore omitted rows.

`test/ui-model-result-consumers.test.ts` guards these consumer-specific lists and verifies that broad `object` types remain unresolved by the type-alias resolver.


### 追加した typed consumer の例

`nls` / `nlsAnova` は、同じデータで推定した2つ以上の NLS fit を選択する multi-fit picker の実例です。登録順を保持するため、簡単なモデルを先に、パラメータを追加した入れ子モデルを後に推定します。Chromium browser test は選択数の検証、元の fit object の比較入力、有限な F 統計量まで確認します。