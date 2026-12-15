# 設定 UI 自動生成ガイド

このガイドは、`@numero-uno-jpn/rstats` の公開関数から設定 UI を構築するアプリ開発者向けです。

## 動作サンプル

実際にフォームを生成して平均値を計算するほか、`tTest` formula overload に DataFrame picker adapter を接続する vanilla DOM アプリを `examples/ui-generated-app/` に用意しています。起動方法は同ディレクトリの README を参照してください。

## 1. インストールと読み込み

公開 package は UI helper と生成済み metadata manifest を別の subpath で提供します。

```ts
import uiMetadata from "@numero-uno-jpn/rstats/ui-metadata" with { type: "json" };
import { mean } from "@numero-uno-jpn/rstats";
import {
  listUiFunctions,
  resolveUiDefinition,
  buildFunctionArguments,
  invokeUiFunction,
  renderUiForm,
} from "@numero-uno-jpn/rstats/ui";
```

`ui-metadata` はビルド時に生成される構造情報です。TypeScript 宣言、TSDoc、既存の UI hints、共通 preset を統合します。統計的意味や全入力制約を完全に記述した仕様書ではありません。

## 2. 関数カタログと overload の選択

```ts
const available = listUiFunctions(uiMetadata, "descriptive", "analysis");
const definition = resolveUiDefinition(uiMetadata, "mean", "vector");
```

`listUiFunctions` の role は関数の公開領域に基づく分類です。area 分類が合わない個別関数は、ライブラリ側の `spec/rstats-cs/ui-presets.json` にある `functionRoles` で function ID ごとに上書きできます。ID は implementation source / symbol に基づくため、実装ファイル移動や改名で変わる場合があります。古い override ID は metadata generator がエラーとして検出します。利用者向けに表示する関数を選ぶ最終判断はアプリ側で行ってください。関数に複数 overload がある場合、曖昧なまま選択せず overload ID を指定します。

生成 metadata の不足箇所や adapter が必要な control を一覧化する場合は `npm run spec:ui-gaps` を実行します。結果は `spec/rstats-cs/generated/ui-metadata-gaps.json` に出力されます。

## 3. UI 値から関数引数を作る

```ts
const values = {
  x: [2, 4, 6, 8],
  "options.trim": 0,
  "options.naRm": false,
};

const built = buildFunctionArguments(definition, values);
if (built.ok) {
  const result = mean(...built.args);
}
```

nested options はドット区切りの flat path と nested object のどちらでも渡せます。位置引数の途中が省略され、後ろの引数が指定されている場合は、位置を維持するため中間に `undefined` が挿入されます。

既存関数を直接呼び出す場合と同じく、UI helper は統計計算を行いません。型構造と選択肢を検査しますが、統計的な値域・単位・データ品質など、型宣言だけでは判断できない制約を網羅するものではありません。

簡潔に呼び出す場合は `invokeUiFunction(fn, definition, values)` を使えます。成功時は `value` と組み立て済み `args`、失敗時は control path に対応した `errors` が返ります。

## 4. Vanilla DOM Renderer

`renderUiForm` は標準的な数値・文字列・真偽値・選択肢入力と、汎用的な配列・object editor を描画します。

```ts
let values = { ...definition.initialValues };
const host = document.querySelector("#settings")!;

function update(path: string, value: unknown) {
  values = { ...values, [path]: value };
  render();
}

function render() {
  const form = renderUiForm(definition, {
    values,
    onChange: update,
    adapters,
  });
  host.replaceChildren(form);
}

render();
```

Renderer は状態管理を持ちません。アプリ側が `values` を保持し、`onChange` を受けて再描画します。条件付き control の表示・有効状態も、再描画時に現在の値から評価されます。

Renderer は必須入力を HTML の required 属性にも反映します。非表示 control と非表示 group 内の control は disabled として扱い、ブラウザー標準のフォーム検証対象から外します。最終的な呼び出し前には、必ず `buildFunctionArguments` または `invokeUiFunction` を通してください。

## 5. アプリ固有 widget adapter

データフレーム、列選択、行列、formula editor などはアプリのデータモデルに依存するため、rStats.js は特定の UI やデータ管理方式を仮定しません。必要な widget 名に adapter を渡します。

```ts
import type { UiWidgetAdapter } from "@numero-uno-jpn/rstats/ui";

const adapters: Record<string, UiWidgetAdapter> = {
  "data-frame-picker": ({ document, control, value, disabled, onChange }) => {
    const select = document.createElement("select");
    select.disabled = disabled;

    // UI では dataset ID を選ぶが、control value には DataFrame 本体を渡す。
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "データセットを選択";
    select.append(placeholder);
    for (const dataset of datasets) {
      const option = document.createElement("option");
      option.value = dataset.id;
      option.textContent = dataset.label;
      option.selected = dataset.data === value;
      select.append(option);
    }

    select.addEventListener("change", () => {
      const selected = datasets.find((dataset) => dataset.id === select.value);
      onChange(selected?.data);
    });
    return select;
  },
};
```

adapter は control の path・説明・既定値などを参照できます。値を変更したら `onChange` を呼びます。adapter が返す要素のアクセシビリティ、ラベルとの関連付け、値の型は adapter の責務です。Renderer は返された要素に ID と required / ARIA 属性を設定します。

manifest の `labelSource: "generated"` は path から作った汎用ラベルであることを示します。利用者に誤解を与える可能性がある専門用語は、アプリ側またはライブラリ側の明示 label で補ってください。

`requiresAdapter: true` は、アプリ固有 adapter が必須であることを示します。data-frame / matrix / vector-or-matrix picker、record editor、model-result picker に加え、標準 Renderer に組み込み実装がない widget も該当します。adapter が渡されない場合、標準 Renderer は入力を無効化して必要な adapter 名を表示します。

## 6. React / Vue 等への接続

別の UI フレームワークを使う場合、DOM Renderer を使う必要はありません。`ResolvedUiDefinition.controls` を描画し、次の規則を共通利用します。

- `path` を状態キーとして使用する。
- `widget` に対応するアプリ側 component を選ぶ。
- `visibleWhen` は `getVisibleUiControls` で評価する。
- `enabledWhen` は `isUiControlEnabled` で評価する。

条件式は JavaScript を実行せず、制限された DSL として評価します。比較演算子（`==` / `!=` / `>` / `>=` / `<` / `<=`）、論理演算子（`not` / `and` / `or`）、括弧に加え、次の関数を使用できます。

- `exists(path)`: 入力 path が存在し、値が `undefined` ではない場合に true。明示的な `null` は「値が設定されている」と扱います。
- `length(path)`: 文字列または配列の長さを数値として返します。object や数値などには使用できません。

例: `exists(options.weights) and length(options.weights) >= 2`。関数名・引数は固定され、任意の関数呼び出しやプロパティアクセスはできません。
- 送信時は `buildFunctionArguments` または `invokeUiFunction` を使う。

UI framework、CSS、テーマ、フォーム状態管理はアプリ側で自由に選択できます。

## 7. バージョニング

manifest の `formatVersion` は package version と独立しています。manifest には生成元 package の `name` と `version` も含まれます。

- patch: 誤記・説明・診断の修正。既存 consumer の解釈を変えない。
- minor: optional field、widget、summary 指標などの追加。既存フィールドの意味は変えない。
- major: 必須 field の削除・改名、既存 field の意味変更、既存 widget contract の非互換変更。

consumer は manifest の `formatVersion` を確認し、未知の widget は安全な fallback またはアプリ側 adapter で扱ってください。未知の field を無条件に必須と解釈しないでください。package version と manifest format version を混同しないでください。

## 7. 安全性と互換性の境界

- manifest は TypeScript の API 形状と UI 構築用 metadata です。統計的な正しさを保証するものではありません。
- widget suggestion は構造に基づく初期候補であり、最終的な入力方法は adapter や追加 metadata で決めます。
- unknown / opaque type を推測で具体的な統計入力に変換しません。
- UI で非表示にしたことを理由に、既存関数の統計的制約や計算仕様を変更しません。
- 関数の引数・既定値・戻り値は既存 rStats.js API が正本です。
- `ui-metadata` は追加 subpath であり、既存の計算 API を変更しません。


## 8. Matrix と model-result adapter の実例

`examples/ui-generated-app/` には、行列入力と解析結果の再利用を示す例もあります。

- `matrix-adapters.ts` の `matrixInputAdapter` は JSON 数値行列を編集する共通 adapter です。analysis role の matrix controls を持つ cov2cor (`V`)、covWt (`x`)、glm (`x`)、mahalanobis (`cov`)、mauchlyTest (`y`)、mvrnorm (`Sigma`)、promax (`x`)、rWishart (`sigma`)、princomp (`x`)、varimax (`x`) の10関数に同じ adapter を接続できます。`princomp` と `varimax` は sample app の実例です。adapter は空行列、行ごとの列数不一致、数値以外、NaN / Infinity を拒否し、検証済みの `number[][]` を control value として渡します。`vector-or-matrix-picker` はさらに有限な `number[]` も受け付け、入力がベクトルか行列かを変換せず保持します。
- `princompPredict` の `model-result-picker` には、アプリが保持する PCA fit の候補を表示します。選択時には UI 用 ID ではなく `PrincompResult` オブジェクト本体を `onChange` に渡します。
- 新しい観測値は vector-or-matrix adapter を通し、`number[]` / `number[][]` のどちらも既存の `princompPredict` に渡せます。

model-result はアプリの状態管理に属するため、rStats.js は fit の保存場所や識別子を決めません。アプリ側が型の合う結果オブジェクトを保持し、対象関数が要求する値を adapter から返してください。


## 9. Adapter 対応の優先順位付け

`npm run spec:ui-gaps` は通常の metadata gap に加え、adapter が必要な control を API role / widget 別に優先順位付けします。`spec/rstats-cs/generated/ui-metadata-gaps.json` の `adapterPriorities` を参照してください。

- P0: unknown widget。型・入力方法を先に調査する。
- P1: analysis API の DataFrame / matrix / vector-or-matrix / model-result / record 入力。
- P2: その他の analysis API。
- P3: support API。
- P4: developer / unclassified API。

この優先順位は作業順を決めるための診断情報です。adapter の実装が存在することや、入力値の統計的妥当性を保証するものではありません。特に DataFrame と model-result はアプリ固有のデータ管理に依存するため、ライブラリ側で特定の保存形式を強制しません。


## 10. JSON-compatible record input adapter

`record-input` controls can often share a JSON object editor, provided the target API's declared record shape is JSON-compatible. The adapter should reject `null`, arrays, and non-object JSON values, then pass the parsed object itself to `onChange`. The normal argument builder still validates the declared record value shape before invocation.

The sample app includes this reusable adapter. It is not a universal semantic editor: options such as contrasts, factor levels, or model-specific maps still need domain-aware labels and validation when a generic JSON object would be ambiguous.


### データセット / fit の共通 picker factory

sample app の `createValuePickerAdapter` は、`id` と表示 label から候補を描画しつつ、選択時には対応する value object 本体を `onChange` に返します。候補配列だけでなく関数を渡せるため、解析実行後に追加される fit result も次回の描画時に選択肢へ反映できます。

この factory は選択 UI の共通部分だけを共有します。DataFrame と PCA fit のように異なる型を混ぜず、adapter ごとに型の合う候補だけを渡してください。


### emmeans の fit kind registry

sample app の `model-registry.ts` は fit kind を明示した app-side registry です。対応 kind は `lm` / `aov` / `glm` / `manova` / `lmer` / `glmer` / `clm` / `clmm` / `polr` / `coxph` / `coxme` と、既存 API が受け取る `emmprep` / `emmGrid` result です。registry は kind を記録するだけで fit を生成しません。アプリが実際に生成・保持した object だけを登録します。

lmer の fit は内部状態を持つため、adapter は JSON 化・structured clone した値ではなく、元の fit object をそのまま渡します。これにより fit の内部情報を失わず後続解析へ接続できます。


matrix adapter の共通化例として、PCA の `princomp` と因子負荷量の `varimax` に同じ JSON 数値行列 adapter を接続しています。adapter は有限値・矩形性を確認し、行列が正方・対称・正定値であるべきかといった関数固有の条件は既存の rStats.js 関数に委譲します。共通 adapter に関数ごとの統計制約を重複実装しないでください。


### emmeans model kind registry の利用

```ts
import {
  createModelResultRegistry,
  EMMEANS_MODEL_RESULT_KINDS,
} from "./model-registry.js";

const models = createModelResultRegistry();

// fit は既存の rStats.js 関数から得た object 本体を登録する。
models.register({ id: "fit-1", label: "Mixed model", kind: "lmer", value: fit });

// emmeans 用 picker は consumer の許可 kind で候補を絞る。
// list は毎回現在の registry を読むため、後から追加した fit も表示される。
const choices = models.list(EMMEANS_MODEL_RESULT_KINDS);
```

`emmeans` の model-result registry は複数の fit kind を扱いますが、別 consumer が同じ全 kind を受け入れると仮定してはいけません。特に `emtrends` は fitted model を要求し、EmmGrid は受け付けません。consumer ごとに公開シグネチャ・実装契約を確認した allowlist を用意してください。`emmipData` の plot data は fitted-model registry とは別の value kind として管理します。

### record-input の用途別 adapter

sample の `record-adapters.ts` は、record を単一の汎用 JSON editor に押し込まず、値の形が確定している用途に専用 adapter factory を提供します。

| 対象 | adapter | 入力規則 |
|---|---|---|
| `aggregate.by` | `groupingLabelsAdapter` | 名前付き grouping map。意味上の解釈は推測せず、argument builder に委譲 |
| `distSummary.params` | `numericRecordAdapter()` | 有限数値の名前付き map |
| `btm.options.contestCovariates` | `stringPairRecordAdapter` | 値は文字列2個の配列 |
| `mediate.options.covariates` | `numericRecordAdapter()` | 有限数値の名前付き map |
| `nls.options.start` | `numericRecordAdapter()` | 初期パラメータ値の有限数値 map |
| `pivotLonger.options.namesTransform` | `namesTransformAdapter(callbacks)` | JSON の callback ID をアプリ側の関数本体へ解決 |
| `rmaMv.options.R` | `namedMatrixRecordAdapter` | names と同じ次数の有限数値正方行列 map |
| `tmerge.options.ops` | `timeOperationRegistryAdapter(operations)` | operation ID をアプリ側 registry の value へ解決 |

callback と operation は JSON 化できないため、UI では registry key を編集し、adapter が元の関数・object に戻します。登録されていない ID は拒否します。各 adapter は入力形式を検査するもので、関数固有の統計的制約を代替しません。最終的な shape check は `buildFunctionArguments` / `invokeUiFunction` と既存 API に委ねます。


matrix control を関数単位で結び付ける場合は、sample の `createAnalysisMatrixAdapters` を利用できます。

```ts
import { createAnalysisMatrixAdapters } from "../examples/ui-generated-app/matrix-adapters.js";

const adapters = createAnalysisMatrixAdapters("mvrnorm", {
  Sigma: covarianceMatrix,
});
const form = renderUiForm(definition, { values, adapters, onChange });
```

関数名ごとの許可 path と初期行列を渡すため、誤った path に同じ matrix adapter を誤接続した場合は明示的に失敗します。adapter は有限値・矩形性を検査しますが、共分散行列の対称性・正定値性など関数固有の条件は既存 API に委譲します。


用途が決まっている record control は、関数名から adapter map を選べます。

```ts
import { createRecordInputAdapters } from "../examples/ui-generated-app/record-adapters.js";

const adapters = createRecordInputAdapters("rmaMv");
const form = renderUiForm(definition, { values, adapters, onChange });
```

`pivotLonger` には `namesTransformCallbacks`、`tmerge` には `timeOperations` をアプリ側から渡してください。登録済み ID 以外は拒否されます。
