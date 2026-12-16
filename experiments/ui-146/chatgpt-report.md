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
- 公開 API: distinctLevelValues, levelValueKey, defaultBinaryLevels, validateLevelListValue。contract option の keys / typeParameters から control の level-list 設定を解決し、標準 DOM renderer が pair / order picker を描画する。
- 値: 選択値は元の string / number / boolean を保持する。比較時のみ文字上の同一性を使う。0/1 と FALSE/TRUE だけを既定にし、任意の 2 値文字列は未選択にする。
- 入力検査: 個数・重複・欠測・候補外を buildFunctionArguments で検査。エラー文はソース内で 8 言語に対応し、既存 locale ファイルは変更していない。
- Choice W2: roc / rocTest の鍵なし levels は keyless level-list control を推奨。該当 overload metadata の形が未確認のため、今回の自動解決は map keys と option-level list に限定した。
- 検査: 単体試験を追加したが ChatGPT は実行していない。ブラウザ試験もユーザー実行待ち。
- クリーンルーム確認: R・R パッケージ・GPL ソースや関数本体は読まず、使用していない。参照したのは rstats-ui の既存コードと rStats.js の設計文書・契約・スキーマのみ。

## 区切り 3: preflight (判定式を除く)
- 答えた check: check-1.md / check-2.md は未作成。
- 変更ファイル: src/types.ts, src/preflight.ts, src/index.ts, src/domRenderer.ts, test/preflight-ui146.test.ts。
- 公開 API: preflightUiFunction, formatPreflightFinding。入力検証は buildFunctionArguments を再利用し、統計関数を呼ばない。adapter が直接選択列を読める場合に尺度の警告と missing 行数を見積もる。includeRows は既定 false。
- dataUsageEstimate: row 単位で missing を集計し、exact / unknown を区別する。未読列・行数不明は unknown とし、重複する欠測行は nExpectedUsed の計算で一度だけ数える。
- 制限: formula selector に対応する列の特定は未実装で limitation として返す。preflightConditions は評価器移植前のため実行せず limitation とする。任意式・統計関数・trigger は実行しない。
- Choice W3: 初期実装の dataUsage estimate は、フォームで列名が直接選択された control のみを対象とする。式の列は formula parser と evaluator の確定が必要なため、推定値を作らず unknown / limitation とする。
- 検査: 単体試験を追加したが ChatGPT は実行していない。ユーザーによる typecheck / unit / browser test 待ち。
- クリーンルーム確認: R・R パッケージ・GPL ソースや関数本体は読まず、使用していない。参照したのは rstats-ui の既存コードと rStats.js の設計文書・契約・スキーマのみ。
