# check-8 (独立レビューの所見の仕分けと修正、Claude)

独立レビュー (別の会話の ChatGPT、`experiments/ui-146/review-chatgpt.md`、chatgpt/ui-146-review 59031aae) の 6 件を、設計の決定と rStats.js 本体の規則に照らして仕分けました。修正はユーザーの決定で Claude がしました。

## 仕分け

| ID | 判定 | 理由・扱い |
|---|---|---|
| R1 (1 と "1"、true と "TRUE" を同じ水準) | 誤りではない | rStats.js の levels の照合は R の as.character の規則 (levelKey: 数は 15 桁、論理値は "TRUE"/"FALSE") で、本体も同じに扱う (段階 (a) の決定) |
| R2 (確認済みでも推定の条件で止める) | **本物、修正** | 設計 P5: 止めるのは verified かつ deterministic だけ。certainty がない条件は deterministic として扱う |
| R3 (`isGiven` が読めない値を真) | 誤りではない | 与えたかどうかの述語なので、値が読めなくても与えたのは真 |
| R4 (2 値の選択で値が 3 種類以上) | **本物、修正** (ユーザーの決定: 本体と同じに) | 配列の入力 (valuesFrom) は今までどおり「並びにない値」のエラー (本体も止まる)。式の列 (keysFrom: "data") は止めず、preflight が警告 `ui.preflight.levels.notListed` と除かれる行の見積もり (`notInLevels`、確定) を出す (本体の式の形はその行を除く) |
| R5 (列を何度も読み、全列を複製) | **本物、修正** | 呼び出しの中で列を 1 回だけ読む (キャッシュ)。判定式には、条件の requires にある `data.<列>` だけを渡す |
| R6 (空文字を欠測) | 誤りではない | ユーザーの決定 (a)-1: 空文字は欠測 |

## そのほかに見つけて直したこと

- **サンプルの式の列の levels の部品が出ない:** `resolveUiDefinition` は、鍵が式の列 (`keysFrom: "data"`) の levels を欄の `levelLists` に入れません (アプリに任せる方針、`test/levels-ui146.test.ts` の試験どおり)。ところがサンプルは `levelLists` から探していたので、1.46.0 のメタデータでも部品が出ませんでした。サンプルが契約 (`contractArguments`) から式の列の levels を読み、levels の鍵を Surv() の事象の列名にするよう直しました。
- `src/preflight.ts` の日本語の予備の文 5 つを、`locales/` の文 (check-2 で直したもの) にそろえ、試験 (`test/preflight-ui146.test.ts`) の期待も合わせました。

## 試験

- `test/review146.test.ts` (新しい、3 件: R2・R4・R5)。typecheck・vitest 191 件・`npm run test:browser` は通過。`test/ui146.browser.mjs` は 1.46.0 の公開の後に流す。
