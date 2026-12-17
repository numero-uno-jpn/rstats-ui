# UI-146 実装報告

## 区切り 1: 型・役割と尺度・列の尺度の推定
- 答えた check: なし (check-1.md は未作成)。
- 変更ファイル: `src/types.ts`, `src/resolve.ts`, `src/index.ts`, `src/columnScales.ts`, `test/column-scales146.test.ts`。
- 公開 API: `inferColumnScales` は boolean / string / finite number の観測値から尺度候補と根拠を返す。明示 override を優先し、ordinal は値の並びだけから推定しない。`columnCandidates` は control の `acceptedScales` と照合し、尺度不明の列を除外せず unknown として返す。
- 型: semantic role / accepted scales、column-role selector / rule、contract argument、preflight condition の型を追加し、resolved definition に overload の契約情報を保持する。
- Choice W1: string の 2 値を binary と断定せず、nominal と低確度の binary hint を返す。event direction を語から推測しない。順序尺度は明示 override を必要とする。
- 検査: ユーザー実行の typecheck / test 待ち。ChatGPT は試験を実行していない。
- クリーンルーム確認: R・R パッケージ・GPL ソースや関数本体は読まず、使用していない。参照したのは rstats-ui の既存コードと rStats.js の設計文書・スキーマのみ。

## 区切り 2: levels の部品 (③)
- 答えた check: check-1.md は未作成。区切り 1 の試験結果は未受領。
- 変更ファイル: src/types.ts, src/resolve.ts, src/levels.ts, src/domRenderer.ts, src/arguments.ts, src/errors.ts, src/index.ts, test/levels-ui146.test.ts。
- 公開 API: distinctLevelValues, levelValueKey, defaultBinaryLevels, validateLevelListValue。contract argument / option の keys / typeParameters から control の level-list 設定を解決し、標準 DOM renderer が pair / order picker を描画する。
- 値: 選択値は元の string / number / boolean を保持する。比較時のみ文字上の同一性を使う。0/1 と FALSE/TRUE だけを既定にし、任意の 2 値文字列は未選択にする。
- 入力検査: 個数・重複・欠測・候補外を buildFunctionArguments で検査。エラー文はソース内で 8 言語に対応し、既存 locale ファイルは変更していない。
- Choice W2: roc / rocTest の鍵なし levels は keyless level-list control として扱う。root argument が level-list の場合も descriptor を解決する。
- 検査: 単体試験を追加したが ChatGPT は実行していない。ブラウザ試験もユーザー実行待ち。
- クリーンルーム確認: R・R パッケージ・GPL ソースや関数本体は読まず、使用していない。参照したのは rstats-ui の既存コードと rStats.js の設計文書・契約・スキーマのみ。

## 区切り 3: preflight (判定式を除く)
- 答えた check: check-1.md / check-2.md / check-3.md は未作成。
- 変更ファイル: src/types.ts, src/preflight.ts, src/index.ts, src/domRenderer.ts, test/preflight-ui146.test.ts。
- 公開 API: preflightUiFunction, formatPreflightFinding。入力検証は buildFunctionArguments を再利用し、統計関数を呼ばない。adapter が直接選択列を読める場合に尺度の警告と missing 行数を見積もる。includeRows は既定 false。
- dataUsageEstimate: row 単位で missing / nonFinite の観測パターンを集計する。関数ごとの除外規則を知らないため certainty は estimated とし、nExpectedUsed は返さない。未読列・行数不明は limitation とする。
- 制限: formula selector に対応する列の特定は未実装で limitation として返す。preflightConditions は評価器移植前のため実行せず limitation とする。任意式・統計関数・trigger は実行しない。
- Choice W3: 初期実装の dataUsage estimate は、フォームで列名が直接選択された control のみを対象とする。式の列は formula parser と evaluator の確定が必要なため、推定値を作らず unknown / limitation とする。
- 検査: 単体試験を追加したが ChatGPT は実行していない。ユーザーによる typecheck / unit / browser test 待ち。
- クリーンルーム確認: R・R パッケージ・GPL ソースや関数本体は読まず、使用していない。参照したのは rstats-ui の既存コードと rStats.js の設計文書・契約・スキーマのみ。

## 独立再点検: 区切り 1〜3 の修正
- 再点検で見つけた問題と修正: map 型の levels が argument 直下にある場合の keys 解決漏れ、formula の keysFrom を未対応のまま complete と誤認し得る点、columnRole selector の cbind 欠落、option の dataRole / acceptedScales 型欠落を修正。
- UI: 複数の levels key を同じ control で編集すると古い値で上書きする問題を修正。pair/order picker の文言を 8 言語 fallback にし、アプリ adapter が標準 picker を上書きできる順に変更。複合 picker のラベル・エラー説明を内部の操作要素にも関連付けた。
- 尺度: 大規模列の異なる値の集計を二次時間から Set の線形走査に変更。低確度の尺度推定で候補を incompatible として除外しない。override の prototype 継承値を誤読しない。
- preflight: input finding に labelMessageId を保持し、欄名も翻訳できるようにした。locale の地域タグを含む場合の言語 fallback を補強。scaleOverrides と、尺度 mismatch / unknown の 8 言語 remedy を追加。
- dataUsage: NaN/null と Infinity を missing / nonFinite に分離。空文字は levels 専用の欠測扱いとし、一般の missing にはしない。除外方針が関数ごとに異なるため、観測パターンは estimated とし nExpectedUsed を断定しない。未読列・行数不明・関数側の除外規則未確定は limitation として返す。reason 型に rStats.js 側の unmatched を追加。
- 残る制限: formula の列抽出、keysFrom の候補値取得、preflightConditions の評価、missingWeight / zeroWeight / notInLevels 等の関数固有の理由の見積もりは未実装。stage 4 の評価器移植は開始していない。
- 手順上の注意: check-1.md が無いまま区切り 2、check-2.md が無いまま区切り 3 に進んでいた。これは指示書の往復手順に反するため、区切り 1〜3 はユーザー検査・受入れ前の未確定状態とする。check-1〜3 の結果を受け取るまで追加の区切りへ進まない。
- 検査: GitHub 上の差分・設計書・型の整合を静的に再点検し、型・levels・尺度・preflight の境界条件の試験を追加した。ChatGPT は typecheck / unit / browser tests を実行していない。check-1.md〜check-3.md は現ブランチに見当たらず、ユーザー側の検査結果は未受領。
- クリーンルーム確認: R・R パッケージ・GPL ソースや関数本体は読まず、使用していない。参照したのは rstats-ui の既存コードと rStats.js の設計文書・契約・スキーマのみ。

## check-1 への対応 (区切り 1〜3 の修正)

- `check-1.md` の 1〜5 を反映した。`UiControlMetadata.levelLists` を `UiLevelListMetadata[]` として型定義し、`DataUsageEstimateDrop` の import を追加した。preflight から `formatUiInputError` を呼ぶ際は `labelMessageId` が存在するときだけプロパティを渡すようにした。
- `test/preflight-ui146.test.ts` の未定義 `finding` を明示的な `PreflightFinding` fixture に置き換えた。
- `scripts/build-metadata.mjs` は、許可された入力エラー文の表だけを変更し、`ui.error.levels.invalid` の英語・日本語を追加した。`locales/` は変更していない。
- `experiments/ui-146/new-texts.tsv` に、追加した入力エラー、preflight の警告・対処文・制限説明、および levels picker の新しい文言を、指定された 9 列 (message ID・en・ja・zh-Hans・ko・es・de・fr・pt-BR) で記載した。
- 検査: ChatGPT は `npm run typecheck`、`npm test`、`npm run test:browser` を実行していない。ユーザーによる再検査待ち。今回の修正は型エラーと報告された失敗に対応するが、検査通過を主張しない。
- 区切り 4: 開始していない。判定式の移植・評価器の実装には触れていない。
- クリーンルーム確認: R・R パッケージ・GPL ソースや関数本体は読まず、使用していない。参照したのは rstats-ui の既存コード、ユーザー提供の check-1、および rStats.js の既存設計文書・契約・スキーマのみ。

## check-2 への対応 (区切り 1〜3 の修正)

- `test/errors.test.ts` の fallback 同等性試験に、level-list の不正値から `ui.error.levels.invalid` を発生させるケースを追加し、全入力エラー ID を実際の呼び出し例で網羅するようにした。
- preflight の翻訳 message ID を規約どおり `ui.preflight.…` に統一した。対象は `ui.preflight.scale.mismatch`、`ui.preflight.scale.mismatch.remedy`、`ui.preflight.scale.unknown.remedy`、`ui.preflight.unknown`。ソース内の fallback 表、試験の期待値、`new-texts.tsv` の ID を合わせた。`locales/` と `translations/` は変更していない (ユーザー側で再生成する前提)。
- 検査: ChatGPT は typecheck / unit / browser tests を実行していない。ユーザーによる次の検査待ち。
- 区切り 4: 開始していない。評価器・判定式の移植には触れていない。
- クリーンルーム確認: R・R パッケージ・GPL ソースや関数本体は読まず、使用していない。参照したのは rstats-ui の既存コード、ユーザー提供の check-2、および既存の設計文書・契約・スキーマのみ。

## 区切り 4 (評価器の移植を除く): サンプルと文書
- 答えた check: `check-3.md`。指示どおり判定式の評価器・`preflightConditions` の式評価には着手していない。
- 変更ファイル: `src/preflight.ts`、`examples/ui-generated-app/index.html`、`examples/ui-generated-app/main.ts`、`examples/ui-generated-app/sample-texts.ts`、`docs/guide.md`、`docs/guide.ja.md`、`README.md`、`README.ja.md`、`CHANGELOG.md`、`experiments/ui-146/new-texts.tsv`。
- サンプル: formula overload の `survfit` に `Surv(time, status) ~ 1` と `alive` / `dead` の status 列を用意。overload の `columnRoles` と `keysFrom: "data"` の metadata から事象列を特定し、元の scalar 値を保持する `level-pair-picker` を app adapter で描画する。文字列の `alive` / `dead` は初期選択しない。`defaultBinaryLevels` により 0/1 または TRUE/FALSE だけを既定選択し、それ以外は利用者に 0 と 1 の値を選ばせる。
- サンプルは `preflightUiFunction` を関数呼び出し前に実行し、findings・remedies・limitations・dataUsage estimate を返された範囲で表示する。blocking error があれば呼び出しを止める。`ok` は「実行した検査で blocking error がない」、`complete` は網羅性の別指標として表示する。rStats.js 1.46.0 のメタデータが未生成の環境では、その要件を明示して例の実行を止める。
- API / 制限: ガイドと README に使い方、read-only adapter、estimated な除外件数、preflight がすべてのエラーを検出できないこと、関数自身の検査が引き続き必要なことを記載。
- 修正: `formatPreflightFinding` の scale mismatch remedy message ID の二重 `ui.` prefix を修正。翻訳シートにある正しい ID と一致させた。
- 翻訳: 新しい sample text ID を `new-texts.tsv` に 8 言語で追加。ユーザー側で `locales/` を再生成する。
- 検査: ChatGPT は `npm run typecheck`、`npm test`、`npm run test:browser` を実行していない。ユーザー側の check を待つ。特に、rStats.js 1.46.0 の metadata / locale 再生成後に、survfit の picker と browser test を確認する。
- Choice W4: formula の `Surv(...)` にある列の抽出は、sample app 内で overload の有限な `columnRoles` selector を使い、bare column reference だけを扱う。複雑な式・変換式は推測せず picker を空にする。汎用 formula parser の代替にはしない。
- クリーンルーム確認: R・R パッケージ・GPL ソース・関数本体は参照していない。rStats.js の公開 TypeScript 型・TSDoc・契約設計文書と rstats-ui の既存実装のみを参照した。
