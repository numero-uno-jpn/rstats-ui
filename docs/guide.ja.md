# rStats.js の設定画面を生成する

`@numero-uno-jpn/rstats-ui` (0.5.0、試験的) は、[rStats.js](https://github.com/numero-uno-jpn/rStats.js) の統計関数の設定画面を、生成済みのメタデータから組み立てます。フォームの値を関数の引数に直し、逆向きにも直します。特定の UI フレームワークに依存しません。小さな DOM レンダラーを含み、同じ定義で React や Vue などの画面も作れます。統計の計算はしません。計算は rStats.js の関数が行います。

メタデータは rStats.js の 1 つの版を表します (このパッケージの版では 1.49.2)。[版](#版) を見てください。

## 1. 入れ方と読み込み

```sh
npm install @numero-uno-jpn/rstats @numero-uno-jpn/rstats-ui
```

メタデータは分野ごとのファイルに分かれています。`metadata/index.json` に全関数と、それを記述するファイルの名前があります (`metadata/emmeans.json`、`metadata/mixed.json` など 17 ファイル、合計約 3 MB、最大は `tests` の約 1 MB)。必要な分野だけを読み、`combineUiMetadata` でまとめます。

```ts
import { emmeans } from "@numero-uno-jpn/rstats/emmeans";
import emmeansMetadata from "@numero-uno-jpn/rstats-ui/metadata/emmeans.json" with { type: "json" };
import mixedMetadata from "@numero-uno-jpn/rstats-ui/metadata/mixed.json" with { type: "json" };
import { combineUiMetadata, resolveUiDefinition, renderUiForm, invokeUiFunction } from "@numero-uno-jpn/rstats-ui";

const metadata = combineUiMetadata(emmeansMetadata, mixedMetadata);
```

bundler を使わないブラウザーでは、同じファイルを fetch します (例: `https://cdn.jsdelivr.net/npm/@numero-uno-jpn/rstats-ui@0.5.0/metadata/index.json`)。サンプルアプリはこの方法です。

## 2. 関数と overload

```ts
import { listUiFunctions } from "@numero-uno-jpn/rstats-ui";

const tests = listUiFunctions(metadata, "tests", "analysis");          // 分野と役割で絞る
const definition = resolveUiDefinition(metadata, "emmeans", "sig-01"); // 関数名 (または ID) と overload ID
```

- `uiRole` は `analysis` (分析)、`support` (データの読み込み・描画用のデータ)、`developer` (線形代数・数値計算・整形) のどれかです。利用者に見せる関数はアプリが選びます。
- TypeScript の overload が複数ある関数は、overload ごとに項目があります (`sig-01`、`sig-02` …)。入力欄も overload ごとです。`signature` で宣言を確かめられます。複数あるときは `resolveUiDefinition` に overload ID が要ります。
- 定義には `controls` (引数と options の欄ごとに `path`・`widget`・`label`・`help`・`required`・`defaultValue`・`choices`・`acceptedValues`・`visibleWhen`・`min`/`max`/`integer`・`requiresAdapter`) と、`initialValues` (文書の既定値。フォームの初期表示用) があります。
- `choicesOpen: true` の付いた `choices` は候補です。関数はほかの値 (省略形・数・並び・object) も受けるので、`acceptedValues` は無く、候補にない値もエラーにしません。自由な入力と一緒に出してください。
- `valueKind` は `"numbers"` (数の並び) か `"number-or-numbers"` (1 つの数、または数の並び) です。数の並びの部品は `numeric-vector-input` です。1 つの数と並びで意味が違う欄 (`cut` の `breaks`: 区間の数、または区切りの値) は `union-input` のままです。
- `indexOf` (`{ argument, axis: "row" | "column", base: 0 | 1 }`) は、値がほかの引数の行か列の番号である欄に付きます。行や列を選ぶ部品に使えます。数え始めは関数で違います。`partialR` と `loess` は 0 から、`ca` と `mjca` は 1 からです。
- `shorthand` (group の欄) は、object の代わりに文字列を渡したとき、その文字列が値になる欄です (`pAdjust(p, "BH")`)。
- 定義の `solvedFor` は、**ちょうど 1 つを空けて**、それを求める組です (`powerTTest`)。項目ごとに `paths` (`powerRocTest` は 2 つの大きさを一緒に空ける) と `emptyAs` があります。`"omit"` は渡さない、`"null"` は `null` を渡す (渡さないと、`sigLevel` の 0.05 のような既定値になる) という意味です。引数の組み立てはこれを検査しません。関数がエラーにします。

## 3. フォームの値から引数へ、引数からフォームの値へ

```ts
const built = buildFunctionArguments(definition, values, { fitClass: "lmer" });
if (built.ok) emmeans(...built.args);
else console.log(built.errors); // [{ path, code: "required" | "type" | "choice" | "range" | "unknown-control", message, ... }]

const result = invokeUiFunction(emmeans, definition, values, { fitClass: "lmer" }); // 組み立てて呼ぶ
```

**人に見せるエラーを、どの言語でも**: エラーは `code`・`path`・英語の `message` (path や TypeScript の型などの詳しいことを含む、記録用の文) を保ち、どの言語の文にも要るものを持ちます。`messageId` (`UI_INPUT_ERROR_MESSAGES`)、`params` (`label`: 欄の表示名、`path`、範囲の `interval`: `[0, 1]` や `(0, ∞)`)、`labelMessageId` (言語ファイルでの欄の表示名の ID) です。`formatUiInputError(error, translator)` が、translator の言語で、欄の名前を訳した表示名にした文を返します。

```ts
if (!result.ok) messages = result.errors.map((error) => formatUiInputError(error, translator));
// ja: "「平均の変数」を指定してください。"  de: "Das Feld „Variablen der Mittelwerte“ ist erforderlich."  translator なし: "Means variables is required."
```

| code | メッセージ ID | 日本語 |
| --- | --- | --- |
| `required` | `ui.error.required` | 「{label}」を指定してください。 |
| `type` | `ui.error.type` | 「{label}」の値の形式が正しくありません。 |
| `type` (rest 引数が配列でない) | `ui.error.type.rest` | 「{label}」は値の配列で指定してください。 |
| `choice` | `ui.error.choice` | 「{label}」は一覧の値から選んでください。 |
| `range` | `ui.error.range` | 「{label}」は {interval} の範囲で指定してください。 |
| `range` (範囲のある整数) | `ui.error.range.integer` | 「{label}」は {interval} の範囲の整数で指定してください。 |
| `range` (整数) | `ui.error.integer` | 「{label}」は整数で指定してください。 |
| `unknown-control` | `ui.error.unknown-control` | 「{path}」はこのフォームの設定項目ではありません。 |
| `unknown-control` (`__proto__` など) | `ui.error.unknown-control.reserved` | 「{path}」という名前は使えません。 |

文はどの言語にも `locales/<言語>/renderer.json` にあります (7 節)。欄の名前は translator で引き (`labelMessageId`)、なければエラーを作った定義の表示名、それもなければ path です。文は translator の言語、その戻り先、最後にこのパッケージの英語の順に探します。`messageId` のないエラー (アプリが作ったもの) は `message` をそのまま返します。型の `shape` という code は予約で、出しません。

- 値の鍵は欄の path です。options は入れ子の object (`{ options: { adjust: "tukey" } }`) でも、ドット区切りの鍵 (`{ "options.adjust": "tukey" }`) でもかまいません。
- **どの欄にも当たらない鍵はエラーです** (`unknown-control`、path つき: `bogus`、`options.bogus`)。`__proto__`・`constructor`・`prototype` は鍵のどの区切りにあっても受けません。グループでない欄の値 (データフレーム、glm の `link: { power: 0.5 }`) はその欄の値そのもので、中の鍵は調べません。
- **空にした欄は「値なし」です。** 値が `undefined` (中身を消した数値の欄など) なら渡さず (`{ trim: undefined }` にはしない)、関数は自分の既定値を使います。必須の欄を空にすると `required` です。
- 欄の受ける値 (`choice`) は、プリミティブの値にだけ当てます。TypeScript の型が許す object の値 (glm の `link: { power }`) は型と照らします。
- 必須の options の object で、欄がすべて省かれた (既定値のまま、または空にした) ものは `{}` を渡します。足りない必須の欄は `required` として 1 回だけ示します。
- **省略できる欄の値が文書の既定値と同じ (`Object.is`) なら、関数に渡しません** (フォームには表示します)。関数は自分の既定値を使うので、その呼び出しに当てはまらない既定値 (線形混合モデルに対する emmeans の順序モデル用 `mode`) が関数に届くことはありません。引数も手で書いた呼び出しと同じ短さになります。空になった options の object も渡しません。
- 表示されない欄 ([5 節](#5-出す条件-visiblewhen)) の値も渡しません。
- `argumentsToFormValues(definition, args)` は逆向きです。既存の呼び出しを編集するフォームのために、引数をフォームの値に直します (各引数を引数名の下に置き、既定値の上に重ねる)。

```ts
const values = argumentsToFormValues(definition, [fit, ["treatment"], { adjust: "tukey" }]);
```

このパッケージの往復の試験は、呼び出しの記録がある全関数 (923 のうち 815、1230 の呼び出し) でこれを確かめます。引数 → フォームの値 → 引数が元と同じ (既定値を除く) で、結果も直接の呼び出しと同じです。

## 4. DOM レンダラー

```ts
let values = { ...definition.initialValues };
let errors = [];               // 失敗した実行のエラー (3 節)
function render() {
  host.replaceChildren(renderUiForm(definition, {
    values,
    adapters,                 // widget の名前 → アプリの部品 (6 節)
    translator,               // 7 節
    context: { fitClass },    // 5 節
    errors,                   // 直前の実行の入力エラー (3 節)。欄の下に出す
    onChange(path, value) { values = { ...values, [path]: value }; errors = []; render(); },
  }));
}
```

`errors` (設定) は入力エラーをフォームに出します。どれも `formatUiInputError` が translator の言語にした文です。欄の下に `small.rstats-ui-error` として出し (入力に `aria-invalid="true"` を付け、その文で説明します)、path が表示中のどの欄でもないものは、フォームの先頭の `div.rstats-ui-errors` に並べます。読み上げ (`aria-live` の領域) はアプリが受け持ちます。

レンダラーは状態を持ちません。アプリが `values` を持ち、`onChange` を受けて描き直します。数値・文字列・チェックボックス・選択肢 (選択肢ごとの説明つき)・配列や object の JSON 入力を描きます。`union-input` は JSON を受け、JSON でない文字は文字列として受けます。`numeric-vector-input` は、カンマか空白で区切った数、または JSON の配列を受けます。`valueKind: "number-or-numbers"` の `union-input` も同じで、数が 1 つなら数として渡します。`choicesOpen` の候補は、文字の入力欄に候補 (`datalist`) として出します。`vector-or-matrix-input` (crossprod の `x`、qrSolve の `b`) は、カンマか空白で区切った数 (ベクトル)、行列なら 1 行ずつ改行で (`1 2` / `3 4`)、または JSON の配列 (`[1, 2]`、`[[1, 2], [3, 4]]`。1 行だけの行列はこの書き方で) を受けます。それ以外の文字や、長さの違う行は、その欄の入力エラー (`setCustomValidity`) になり、値を渡しません。空にした欄 (中身を消した数値の欄やこの入力) は `undefined` を返します。要素の ID は `idPrefix` (renderUiForm の設定) で始まり、既定では描いたフォームごとに番号の違う `rstats-ui-<n>-` なので、1 つのページに 2 つのフォームがあっても ID は重なりません (描き直すたびに ID は変わるので、欄はフィールドの `data-path` で探してください)。必須の欄には `required` と `aria-required` を付け、表示しない欄は無効にします。数値の欄には値の範囲から `min`・`max`・`step` を付けます。説明の文はコードをバッククォートで示します (`` `lm` ``、`` `"weibull"` ``)。レンダラーは対ごとに `<code>` 要素を文字だけで作り (`innerHTML` は使わない)、`title` 属性では記号を除きます。関数を呼ぶ前には、必ず `buildFunctionArguments` か `invokeUiFunction` を通してください。

## 5. 出す条件 (`visibleWhen`)

約 450 の欄に、rStats.js の仕様 (契約) から写した「その option が当てはまる条件」があります。条件は小さな DSL で、JavaScript は実行しません。比較、`and` / `or` / `not`、括弧、`exists(path)`、`length(path)`、述語 `isFinite`・`allFinite`・`allNonNegativeFinite`・`isInteger`・`allInteger` が使えます。識別子は欄の path と `fitClass` です。値がない欄は既定値として評価し、`undefined` は `null` と等しいとします (`y != null` は「y が与えられているか」)。`-0` は `0` と、`NaN` は `NaN` と等しいとします。空にした欄 (`undefined`・`null`・`""`。既定値のある欄でも) は大小を比べる値がないので、それとの大小比較 (`options.coincident >= 3`) は「決まらない」になり、決まらない条件は欄を残します。型の違う 2 つの値の比較 (数と文字列) はメタデータの誤りとしてエラーです。`length(path)` は配列・型付き配列・文字列を受けます (`null` や値なしは「決まらない」)。文字列は `"` でも `'` でも囲めて、同じエスケープ (`\n`、`\t`、`\\`、`\'`、`\"`、`\u00e9` など) を読みます。

`fitClass` は、関数に渡す当てはめ結果を作った rStats.js の関数の名前です (`"lmer"`、`"clm"`、`"glm"` など)。フォームは object から判断できないので、アプリが渡します。ふつうはアプリのモデル選択の部品 (6 節) が知っています。`fitClass` がないとき、それを使う条件は欄を隠しません (それとの比較はすべて「決まらない」で、`fitClass != null` も同じです)。

```ts
getVisibleUiControls(definition, values, { fitClass: "lmer" }); // emmeans: lmerDf を出し、mode と rescale を隠す
```

`visibleWhenSource` は条件を書いたものを示します。`verified` (ライブラリを実行して確かめた)、`llm` (言語モデルが書き、反証されていない)、`contract-control` (仕様の入力欄の条件) です。

## 6. アダプター (アプリの部品)

データフレーム、行列、当てはめ結果、record はアプリのデータの持ち方に依存するので、rstats-ui は選び方を決めません。そのような欄には `requiresAdapter: true` があります。widget の名前ごとにアダプターを渡します。

```ts
const adapters: Record<string, UiWidgetAdapter> = {
  "data-frame-picker": ({ document, control, value, disabled, onChange }) => {
    const select = document.createElement("select");
    select.disabled = disabled;
    for (const dataset of datasets) {
      select.append(new Option(dataset.label, dataset.id, false, dataset.data === value));
    }
    // 値は UI の ID ではなくデータフレームそのもの
    select.addEventListener("change", () => onChange(datasets.find((d) => d.id === select.value)?.data));
    return select;
  },
};
```

アダプターは要素を返し、関数が受け取る値で `onChange` を呼びます (元の object のまま。JSON の写しにしないこと。当てはめ結果は内部の状態を持ちます)。アダプターがない欄は、無効な入力欄と案内を表示します。

**当てはめ結果のアダプターと `fitClass`:** アプリが作った当てはめ結果を、どの関数が作ったかを覚える登録簿に置きます (サンプルの `examples/ui-generated-app/model-registry.ts`)。その関数が受け取る種類だけを候補に出し、選ばれた結果の種類を `fitClass` として渡します。

```ts
models.register({ id: "fit-1", label: "処置のモデル", kind: "lmer", value: fit });
const fitClass = models.fitClassOf(values.object); // "lmer"
renderUiForm(definition, { values, adapters, context: { fitClass }, onChange });
invokeUiFunction(emmeans, definition, values, { fitClass });
```

アダプターが要る欄の一覧 (分析と補助の役割の関数。`npm run metadata:gaps -- --markdown` で作り直せます):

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

## 7. 言語の切り替え

全部の欄の文 (表示名・説明・選択肢の説明) とレンダラー自身の文は、8 つの言語にあります。タグは rStats.js の `/locales` と同じで、英語 (`en`)、日本語 (`ja`)、簡体字中国語 (`zh-Hans`)、韓国語 (`ko`)、スペイン語 (`es`)、ドイツ語 (`de`)、フランス語 (`fr`)、ブラジルのポルトガル語 (`pt-BR`) です。関数の文は rStats.js の仕様 `spec/rstats-cs/locales/` から作ります。英語は TSDoc と UI の仕様からで、7 つの訳は同じ場所・同じ形・同じ規則で持ちます (機械翻訳です。アプリで差し替えてよい下書きとして扱ってください)。レンダラー自身の文は、8 言語とも `scripts/renderer-messages.json` にあります。`locales/index.json` に、言語 (名前・出どころ・メッセージの数・そのうち機械翻訳の数と欠けの数) と分野の一覧があります。

**ファイル**: メタデータと同じく、言語と分野ごとに 1 つです。`locales/<言語>/<分野>.json` の分野は、関数のメタデータのファイルの名前です (`metadata/index.json` の `file: "emmeans.json"`)。レンダラー自身の文 (`UI_RENDERER_MESSAGES`。選択肢の「選択してください」など) と入力エラーの文 (`UI_INPUT_ERROR_MESSAGES`、3 節) は `locales/<言語>/renderer.json` にあります。どのファイルも言語の資源 (`{ locale, messages }`) です。表示するフォームの分野、renderer.json、戻り先の英語を読み、`createUiLocalizationCatalog` でまとめます (アプリのメッセージは最後に)。

```ts
// ブラウザーで: 表示する関数の分野を、英語 (戻り先) と選んだ言語で
const areas = ["emmeans", "mixed"];
const load = (locale: string) => Promise.all([...areas, "renderer"].map(async (area) =>
  (await fetch(`${base}/locales/${locale}/${area}.json`)).json()));

async function useLanguage(locale: string) {
  const catalog = createUiLocalizationCatalog(...await load("en"), ...await load(locale), ...myMessages);
  translator = createUiTranslator(catalog, locale);
  definition = resolveUiDefinition(metadata, "emmeans", "sig-01", translator);
  render();                                // renderUiForm(definition, { values, translator, ... })。値はそのまま
}
```

bundler では import します: `import emmeansDe from "@numero-uno-jpn/rstats-ui/locales/de/emmeans.json" with { type: "json" };`。サンプルアプリ (`examples/ui-generated-app/main.ts`) は、言語を選んだときにその言語を 1 回だけ読みます。

**戻り先**: メッセージは、求めた言語、その親 (`pt-BR` の次に `pt`)、その言語のありそうな文字と地域 (`zh-CN` と `zh` は `zh-Hans`、`pt` は `pt-BR` を見つける)、戻り先の言語 (`fallbackLocales` を指定しなければ `["en"]`) の順に探します。どの資源にもないメッセージは、メタデータの英文のままです。同じ言語の後の資源が前の資源を上書きするので、アプリはどの文も差し替えられます。

**メッセージ ID**: 欄の文は `<関数>:<overload>:<path>:<field>`、選択肢の文はそれに `=` と値の JSON を足したものです。

```text
emmeans:sig-01:options.lmerDf:label
emmeans:sig-01:options.lmerDf="asymptotic":help
```

関数は公開の名前です (rStats.js で一意。`anova` と `Anova` は大文字小文字だけが違う)。数の値は `=1`、文字列の "1" は `="1"` になります。`createUiControlMessageId(functionName, overloadId, path, field)` と `createUiChoiceMessageId(functionName, overloadId, path, value, field)` で作れます (部分の中の "%"・":"・"=" は符号化します。rStats.js の名前にはありません)。ID は overload を含みます。関数の複数の overload に同じ文があれば、それぞれに繰り返します (メッセージの約 10 %。圧縮でほぼ消えます)。そのため、1 回の検索でメッセージが見つかり、差し替えは 1 つの overload だけを変えます。

**揃っている度合い**: 英語の全部のメッセージ (12,465。表示名・説明・選択肢の説明・レンダラーの文・入力エラーの文) が、どの言語にもあります。説明は、分析と補助の役割の関数の 149 の欄に、どの言語でもありません (rStats.js に TSDoc がない)。

**表示の整え**: 文は、フォームに出す形で書き出します。rStats.js の TSDoc のリンクはインラインコードにします。`{@link lm}` は `` `lm` ``、`{@link lm | the fit}` は "the fit" です。メタデータ (表示名・説明・関数の説明) とすべての言語に当て、`{widget}` などのプレースホルダーは残します。インラインコードは `splitUiInlineCode` (9 節) か DOM レンダラーで表示します。

**訳を直す**: 訳と用語の表 (`spec/rstats-cs/locales/terms/`) と検査は rStats.js にあります (`scripts/rstats-cs/locales.mjs`。rStats.js の `spec/rstats-cs/README.md` を参照)。このパッケージはそこから言語のファイルを書き出すだけです (`scripts/build-metadata.mjs`)。英文が変わった訳は書き出さず、フォームには英文が出ます。

## 8. 値の範囲

仕様の制約を、`min`・`max`・`exclusiveMin`・`exclusiveMax`・`integer` (配列ではその要素の範囲) と `constraintSource` に写しています。`verified` の範囲 (範囲外の値はライブラリが例外を投げ、範囲内は投げないと確かめたもの) は `buildFunctionArguments` が検査します (エラーの code は `range`)。言語モデルが書いた範囲 (`llm`) は、入力欄の `min`/`max` として示すだけです。

## 9. 他のフレームワーク

`definition.controls` を自分で描きます。`path` を状態の鍵に、`widget` で部品を選び、条件は `getVisibleUiControls` と `isUiControlEnabled`、文は `localizeUiControl` (translator つきの `resolveUiDefinition` が行う)、呼び出しは `buildFunctionArguments` / `invokeUiFunction` を使います。

説明の文はコードをバッククォートで示します。`splitUiInlineCode(text)` は文を `{ text, code }` の切れに分けます。コードの切れは、そのフレームワークのコードの要素に文字として描きます (メタデータと訳から来る文なので、HTML として扱わない)。対のないバッククォートは普通の文字のままです。

```tsx
import { splitUiInlineCode } from "@numero-uno-jpn/rstats-ui";

const Help = ({ text }: { text: string }) => (
  <small>{splitUiInlineCode(text).map((segment, i) => segment.code ? <code key={i}>{segment.text}</code> : segment.text)}</small>
);
```

## 10. サンプルのアダプター

`examples/ui-generated-app/` (GitHub Pages で公開) に、アプリが元にできるアダプターがあります。

- `matrix-adapters.ts`: JSON の数値行列の入力 (`matrixInputAdapter`)。空・行の長さの不揃い・数値以外・有限でない値を拒みます。`createAnalysisMatrixAdapters(関数名, 行列)` は、1 つの関数の行列の欄 (cov2cor、covWt、glm、mahalanobis、mauchlyTest、mvrnorm、promax、rWishart、princomp、varimax) に結び付けます。ベクトルか行列の欄は、`number[]` と `number[][]` を与えたまま渡します。
- `model-registry.ts`: 当てはめ結果の登録簿 (`register`、`list(種類)`、`fitClassOf`) と、関数ごとに受け取れる種類 (emmeans: lm、aov、glm、manova、lmer、glmer、clm、clmm、polr、coxph、coxme、emmprep とグリッド。emtrends は当てはめ結果だけ)。
- `model-multi-adapter.ts`: 当てはめ結果を 1 つ、または複数選ぶ部品 (lmerAnova・glmerAnova・nlsAnova は 2 つ以上)。
- `record-adapters.ts`: 形が決まった record の入力 (`nls.options.start`・`distSummary.params`・`mediate.options.covariates` に `numericRecordAdapter`、`rmaMv.options.R` に `namedMatrixRecordAdapter`、JSON にできない `pivotLonger` と `tmerge` の関数や操作は登録簿の ID で選ぶ)。

これらのアダプターが確かめるのは入力の形だけです。統計的な条件 (共分散行列が正定値であることなど) は rStats.js の関数に任せます。

## 版

- このパッケージの版のメタデータは、rStats.js の 1 つの版を表します。`metadata/index.json` に記録があります (`rstats.version`、タグ、メタデータを作ったコミット、`srcEqualsTag`: そのコミットのライブラリのコードがタグと同じであること)。その版の rStats.js を使ってください。
- `scripts/build-metadata.mjs --rstats <rStats.js の repo> --ref <ref>` で、メタデータ・言語のファイル・(`--calls` で) 往復の試験のデータを作り直せます。`src` が版のタグと違うコミットからは作りません。
- 0.x は試験的です。minor の版の間でも欄が変わることがあります。

## 限界

- メタデータは TypeScript の API と、仕様の表示名・条件・範囲を表すものです。入力が統計的に妥当であることは保証しません。入力の検査は関数自身が行います。
- `llm` の印がある条件と範囲は言語モデルが書いたもので、基本の呼び出しで確かめられた所だけ確かめています。目安として扱ってください。
- 欄を隠しても関数は変わりません。値を呼び出しから外すだけです。

## 11. 事前確認 (preflight)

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
  // 実行を止める入力エラーが残っている間は、統計関数を呼び出さない
}
if (!checked.complete) {
  // 実行前に確認できなかった条件があることを利用者に伝える
}
```

preflight は、統計関数を呼び出さずに、選択した overload とフォームの値を確かめます。必須・型・選択肢・
検証済みの範囲の検査はフォームと共通のものを再利用し、overload の `levels`・役割・尺度のメタデータと、
アプリが渡す読み取り専用 data adapter で調べられることを追加します。`formatPreflightFinding` は finding と
直し方を翻訳します。adapter が公開するのは行数・列名・列の値だけです。rstats-ui がデータを書き換えることは
ありません。

- `ok` は、実行した検査で実行を止めるエラーが見つからなかったという意味です。考えられるエラーをすべて
  除外したという意味ではありません。
- `complete` が `false` なら、確認できなかった条件があります。不完全な検査を「問題なし」と表示せず、
  limitations も利用者に示してください。
- warning と unknown は実行を止めません。blocking error は止めます。実際に関数を呼ぶときの
  `invokeUiFunction` による検査も残ります。
- `dataUsageEstimate` は、観測した欠測・非有限値の行のパターンを報告します。関数ごとの除外規則が分からない
  場合、件数は `estimated` です。その行が必ず除外されるとは断定しません。

preflight ですべてのエラーを予測することはできません。統計的な仮定、モデルの収束、メタデータにない関数固有の
規則、adapter から読めないデータが必要な条件は、関数を実行して初めて分かることがあります。preflight を通過
しても呼び出しの成功は保証されず、関数自身の入力検査の代わりにはなりません。
