# rstats-ui

[rStats.js](https://github.com/numero-uno-jpn/rStats.js) (`@numero-uno-jpn/rstats`。結果が R と一致する TypeScript の統計ライブラリ) の統計関数の設定画面を生成する、特定の UI フレームワークに依存しない部品です。

**0.3.0 は試験的な版です。** メタデータは rStats.js 1.47.0 から生成しました (結果の欄と overload のすべてに説明、関数ごとに出しうる警告)。サンプルは結果の警告を選んだ言語で表示します。 0.x の間は API とメタデータの形式が変わることがあります。

[English](README.md) · [案内](docs/guide.ja.md) · [サンプルアプリ](https://numero-uno-jpn.github.io/rstats-ui/)

## できること

- **rStats.js 1.47.0 の全公開関数のメタデータ**: 引数と option の欄ごとに、部品の種類・表示名・説明・既定値・選択肢・値の範囲・当てはまる条件 (`visibleWhen`。当てはめ結果の種類による条件を含む)。rStats.js の TypeScript の宣言と機械可読な仕様 (rStats-CS) から生成し、分野ごとのファイル (`metadata/<分野>.json`、合計約 3 MB) に分けています。
- **8 言語の文**。鍵は短く安定したメッセージ ID です (`emmeans:sig-01:options.lmerDf:label`)。英語と日本語は rStats.js から、簡体字中国語・韓国語・スペイン語・ドイツ語・フランス語・ブラジルのポルトガル語 (rStats.js の `/locales` と同じ言語とタグ) は機械翻訳です。言語と分野ごとのファイル (`locales/<言語>/<分野>.json`) なので、アプリは表示するフォームの文だけを読みます。文はフォームに出す形で書き出します。rStats.js の TSDoc のリンクはインラインコードにし (`{@link lm}` は `` `lm` ``)、DOM レンダラーは `<code>` で描き、他のフレームワークには `splitUiInlineCode` で分けて渡せます。言語ごとに 1 つの概念に 1 つの語を当てます (docs/guide.ja.md の 7 節)。
- **小さな実行部分**: 関数のフォームを解決し、DOM に描き (自前の部品でも描けます)、フォームの値を関数の引数に直します (必須・選択肢・確かめ済みの範囲・TypeScript の型を検査。どの欄にも当たらない鍵は `unknown-control` のエラー)。逆向き (`argumentsToFormValues`、既存の呼び出しの編集用) もあります。文書の既定値と同じ値や、空にした (`undefined` の) 値は渡さないので、人が書くのと同じ呼び出しになります。DOM レンダラーは文字で打ったベクトルと行列 (1 行ずつ改行) を読み、描いたフォームごとに別の要素 ID を付けます (`idPrefix`)。
- **入力エラーもどの言語でも**: エラーは `code`・`path`・英語の `message` に加えてメッセージ ID と引数を持ち、`formatUiInputError(error, translator)` がフォームの言語の文にします (欄の名前は訳した表示名。訳がなければ英語)。DOM レンダラーは欄の下に出します (`errors`)。
- **事前確認 (preflight)**: `preflightUiFunction` が、関数を呼ぶ前にフォーム値と、メタデータにある levels・役割・尺度を確認します。読み取り専用 data adapter で列を調べ、`formatPreflightFinding` が finding と直し方を翻訳します。確認できない条件は未確認として示し、呼び出しの妥当性を保証したようには扱いません。

計算は rStats.js の関数が行います。このパッケージは統計の計算をしません。

## 入れ方

```sh
npm install @numero-uno-jpn/rstats @numero-uno-jpn/rstats-ui
```

ESM のみ。Node.js 22 以上、または現行のブラウザー。`@numero-uno-jpn/rstats` は peer dependency です。メタデータが表す版 (`metadata/index.json` の `rstats.version`: 1.47.0) を使ってください。

## 例

```ts
import { emmeans } from "@numero-uno-jpn/rstats/emmeans";
import { lmer } from "@numero-uno-jpn/rstats/mixed";
import metadata from "@numero-uno-jpn/rstats-ui/metadata/emmeans.json" with { type: "json" };
import { formatUiInputError, invokeUiFunction, renderUiForm, resolveUiDefinition } from "@numero-uno-jpn/rstats-ui";

const fit = lmer("y ~ treatment + (1 | subject)", data);
const definition = resolveUiDefinition(metadata, "emmeans", "sig-01");
let values = { ...definition.initialValues, object: fit, specs: ["treatment"] };
const context = { fitClass: "lmer" }; // 当てはめ結果を作った関数。他のモデル用の option を隠す

function render() {
  host.replaceChildren(renderUiForm(definition, {
    values,
    context,
    onChange: (path, value) => { values = { ...values, [path]: value }; render(); },
  }));
}
render();

const result = invokeUiFunction(emmeans, definition, values, context);
if (result.ok) console.log(result.value);
else console.log(result.errors.map((error) => formatUiInputError(error))); // 第 2 引数に translator を渡すとその言語 (案内の 7 節)
```

当てはめ結果・データフレーム・行列・record の欄には、アプリのアダプター (アプリが持つ object を選ぶ部品) が要ります。書き方、アダプターが要る欄の一覧、条件、値の範囲、言語の切り替えは [案内](docs/guide.ja.md) にあります。

## 結果の警告を利用者の言語で (rStats.js 1.47.0 から)

`toBlocks(result, { locale })` または `format(result, { locale })` に rStats.js の locale を渡すと、警告一覧がその言語に訳されます。個々の文は `translateWarning(message, locale)` で訳せます。カタログにない文は英語のまま返ります。`result.warnings` に入っている原文は変更されません。

| UI の言語 | rStats.js の locale |
|---|---|
| en | なし (`undefined`) |
| ja | `/format` の `localeJa` |
| zh-Hans | `/locales` の `localeZh` |
| ko | `/locales` の `localeKo` |
| es | `/locales` の `localeEs` |
| de | `/locales` の `localeDe` |
| fr | `/locales` の `localeFr` |
| pt-BR | `/locales` の `localePt` |

## サンプルアプリ

`examples/ui-generated-app/` は mean・tTest・lmer・glmer・emmeans・nls・princomp・varimax のフォームを、データフレーム・行列・record・当てはめ結果のアダプターと言語の選択 (8 言語) つきで作ります。画面は既定で英語です。画面自体の文 (見出し・ボタン・メッセージ) は英語と日本語があり、他の 6 言語では英語で出ます (フォームは訳されます)。rStats.js は jsDelivr から読みます。

```sh
npm ci
npm run example:build   # site/ に出力
npx playwright install chromium && npm run test:browser
```

## 開発

```sh
npm run typecheck
npm test                # 単体の試験、メタデータの検査、記録された rStats.js の全呼び出しの往復
npm run test:browser    # サンプルアプリと DOM レンダラーを Chromium で
npm run metadata:gaps   # メタデータにまだ足りないもの
node scripts/build-metadata.mjs --rstats ../rStats.js --ref <ref> --calls   # metadata/、locales/、試験のデータを作り直す
node scripts/translate-locales.mjs   # translations/ にまだない英文を訳す (OpenRouter。案内を参照)
```

## ライセンス

MIT。[LICENSE](LICENSE) を見てください。
