# ChatGPT への指示書: rstats-ui 0.2.0 (rStats.js 1.46.0 の段階 (c)・③・(d) の UI の側)

この文書は、ChatGPT に rstats-ui の実装を頼むための入口です。土台のコミットの SHA は、依頼文の側に書いてあります。区切りごとに push すれば、私が型の検査と試験を流して結果をブランチに書き、それを読んで直す、という往復になります (あなたは試験を実行できないので、試験の実行は私がします)。

## 0. 書き込んでよい場所 (これ以外には書かない)

- **リポジトリ:** `numero-uno-jpn/rstats-ui` (rStats.js とは別の repo)
- **ブランチ:** `chatgpt/ui-146` だけです。この文書があるブランチに、コミットを足してください。
- **書き込んでよいファイル**
  - `src/` の下
  - `test/` の下の新しいファイル (`test/*146*.test.ts`)。既存の試験は、私の check で頼んだときだけ直します
  - `examples/ui-generated-app/` の下 (サンプルの画面)
  - `docs/guide.md`・`docs/guide.ja.md`、`README.md`・`README.ja.md`、`CHANGELOG.md` (0.2.0、Unreleased)
  - `experiments/ui-146/chatgpt-report.md` (報告。区切りごとに節を足す)
- **書き込まないもの**
  - `metadata/`・`locales/`・`translations/` (生成物です。rStats.js 1.46.0 の公開の後に、私がスクリプトで作り直します)
  - `package.json`・`.github/`・`scripts/`、ほかのブランチ、`numero-uno-jpn/rStats.js` (読むだけ)
  - PR (作ると CI が動きます)、タグ・Issue・Release
- **push の後:** ブランチの HEAD の SHA を確かめ、チャットにはその SHA だけを書いてください。報告はファイルに書きます。

## 1. クリーンルームの規則 (必ず守る)

- R・R のパッケージ・GPL のソースは、読まない・思い出して書かない・写さないでください。関数の本体の表示、ミラー、引用も同じです。
- 使ってよいのは、公開のヘルプ・論文・rstats-ui と rStats.js の repo の中身だけです。
- ウェブ検索を関数名だけで行わないでください。ソースの抜粋が目に入ったら使わず、報告に書いてください。
- 報告の各節の最後に、クリーンルームを守ったことの確認を書いてください。

## 2. 背景と、決まっていること

- rstats-ui は、rStats.js の仕様 (rStats-CS) から関数の入力フォームを作るパッケージです (今は 0.1.1)。0.2.0 は rStats.js 1.46.0 と一緒に公開します。
- **設計書** (rStats.js の repo、ブランチ `dev/levels-1.46` は手元だけなので、`chatgpt/levels-146-spec` で読む)
  - `briefs/levels/design-a-levels.ja.md`: `levels` (2 値・多値の水準の指定) と UI の部品 `level-pair-picker`・`level-order-picker` (6 節)
  - `briefs/levels/design-c-roles.ja.md`: 入力の役割と尺度 (6 節が rstats-ui での使い方)
  - `briefs/levels/design-d-preflight.ja.md`: preflight (3 節が API の形、6 節が rstats-ui での使い方)
  - `briefs/levels/design-b-datausage.ja.md`: 除いた行の報告 `dataUsage` (5 節: preflight が同じ理由の種類で見積もる)
- **ユーザーの決定** (rStats.js の `experiments/levels146-log.md` にも記録)
  - (a)-2: `level-pair-picker` の既定は、候補が 0/1 か TRUE/FALSE のときだけ出す。それ以外は未選択のまま、利用者に選ばせる
  - R1〜R8・P1〜P9: 設計書の推奨どおり
  - **R9: 列の尺度は、rstats-ui に推定の補助を置き、アプリが列ごとに上書きできる形にする。** 推定できない列は「未確認」として、候補から外さない (R6)
  - P10: 仕様のすべてのエラーの条件に、判定式か判定できない理由を書く (仕様の側は別の ChatGPT が作業中)
- **メタデータの新しい欄** (rStats.js の `chatgpt/levels-146-spec` の `spec/rstats-cs/schema/ui-api-metadata.schema.json`): 欄の `semanticRole`・`acceptedScales`、overload の `columnRoles`・`preflightConditions`、`contractArguments` の levels の鍵 (`key`/`keysFrom`・`role`・`valuesFrom`・`typeParameters`)
- **判定式の評価器:** rStats.js の `chatgpt/levels-146-spec` の `scripts/rstats-cs/lib/preflight-expr.mjs` と、その自己試験 `test-preflight-expr.mjs`。仕様の側の作業でまだ変わっています (四則演算 Q4 と述語 Q3 を足している途中)。**移植は区切り 4 で、私が「確定した」と check に書いてから**にしてください。
- 今の `metadata/` は rStats.js 1.45.0 から作ったもので、新しい欄がありません。試験は、新しい欄を持つ小さな定義を試験の中で手で作って確かめてください。

## 3. 区切り (区切りごとに push し、報告に節を足す)

### 区切り 1: 型・役割と尺度・列の尺度の推定
- `src/types.ts` と `resolveUiDefinition`: 上の新しい欄を受け取り、解決した定義に持たせる (無ければ今と同じ動き)。
- **列の尺度の推定 (R9):** 例 `inferColumnScales(columns, options?)`。値の型・異なる値の数・整数か・負の値があるかなどから、尺度の候補 (`continuous`・`count`・`binary`・`nominal`・`ordinal`・`survival-time`) と確かさを返します。アプリが列ごとに上書きできるようにします。決めきれない列は「未確認」です。
- **列の絞り込み:** 例 `columnCandidates(definition, controlPath, columns, scales)`。データフレームの列を選ぶ欄で、役割と受けられる尺度から候補を並べます。合う・合わない・未確認の 3 つを区別し、未確認は外しません。

### 区切り 2: levels の部品 (③)
- DOM の描画 (`src/domRenderer.ts`) に `level-pair-picker` (2 値: どちらを「1」/事象/case とするか) と `level-order-picker` (多値: 並び) を足します。
- 候補の値は、配列の入力なら `valuesFrom` の欄から、式の列なら `keysFrom: "data"`・`role`・overload の `columnRoles` から取ります (設計書 (c) 6 節)。値の型 (数・文字・論理値) は保ち、表示の文字と関数に渡す値を混同しないでください。
- 選んだ結果は、関数の `levels` の選択肢の形 (`{ 鍵: [値, …] }`) に組み立てます (`buildFunctionArguments`)。
- roc・rocTest の `levels` (鍵のない [control, case]) は、仕様の型がまだ決まっていません (Choice L3)。`level-pair-picker` で扱える形を推奨とし、必要な仕様の形を報告に Choice として書いてください (仕様は私が直します)。
- 入力エラー (候補にない値、2 値で 2 つでない、など) は、既存の `formatUiInputError` と同じ仕組みで 8 言語にします。

### 区切り 3: preflight (判定式を除く)
- `preflightUiFunction(definition, values, options)` と `formatPreflightFinding` を、設計書 (d) 3 節の形で作ります。統計の関数は実行しません。
- 既存の `buildFunctionArguments` の検査 (必須・型・選択肢・範囲) を再利用し、levels・役割と尺度・データの欠測 (使う列ごと) を足します。
- 除かれる行の見積もり (`dataUsageEstimate`): 単位と理由の種類は rStats.js の `dataUsage` と同じにします (理由には段階 (b) で足した `unmatched` もあります)。件数ごとに確定・推定・不明を区別します。
- データは、アプリが渡す読み取り専用の adapter から読みます。読めない値は「未定」です (仕様の側の Q2 の規則: 与えていない選択肢は既定値、既定値も無ければ当てはまらない、未定は読めないときだけ)。
- 見つかった問題の文と直し方は 8 言語にします。

### 区切り 4: 判定式と仕上げ (私の「確定」の後)
- 評価器を TypeScript に移植し (`src/preflightExpr.ts` など)、rStats.js の自己試験と同じ内容の試験を付けます。`preflightConditions` の式を評価して、preflight の結果に加えます (P5: verified だけがエラー、ほかは警告か未定)。
- サンプルの画面 (`examples/ui-generated-app/`): survfit で "dead"/"alive" の列から `level-pair-picker` で事象を選び、preflight の結果を表示する例を足します。
- `docs/guide.md`・`guide.ja.md`・README・CHANGELOG (0.2.0) を書きます。できないこと (preflight は全部のエラーを拾えない) も書きます。

## 4. 私の側の検査 (往復のしかた)

あなたが push したら、私が次を流します。

- `npm run typecheck`
- `npm test` (vitest)
- 区切り 2 以降は `npm run test:browser` (サンプルと描画のブラウザの試験)

結果は、同じブランチの `experiments/ui-146/check-<番号>.md` に書いて push します。あなたは最新の check を読んで直し、報告に「どの check に答えたか」を書いてください。

## 5. 報告 (`experiments/ui-146/chatgpt-report.md`)

区切りごとに、次の節を足してください (1 節 30 行ほどまで)。

- 区切りの名前と、答えた check の番号
- 変えたファイルと、公開の API の追加
- 決めきれなかったこと (Choice。番号は W1, W2…。推奨・他の案・理由)
- クリーンルームの確認
