# ChatGPT への指示書 ui-030: rstats-ui 0.3.0 の残り (rStats.js 1.47.0 の完成の W6)

rstats-ui (rStats.js の関数の入力フォームを作るライブラリ) の 0.3.0 は、rStats.js 1.47.0 と一緒に公開します。
あなたが読む必要があるのは、この指示書と、このブランチの中のファイルだけです。

## 0. 書き込んでよい場所

- リポジトリ `numero-uno-jpn/rstats-ui` のブランチ `chatgpt/ui-030` だけ。PR・タグ・Issue・Release は作らない。ほかのブランチには push しない。
- 書き込んでよいもの:
  - `examples/ui-generated-app/**` (サンプル。言語ごとの文 `examples/ui-generated-app/locales/` も含む)
  - `test/**` (新しい fixture `test/fixtures/calls-extra.json` も含む)
  - `src/**` (必要なときだけ。公開の API の形は変えない)
  - `README.md`・`README.ja.md`、`CHANGELOG.md` (先頭の Unreleased の節だけ)
  - 報告 `experiments/ui-147/chatgpt-report-030.md`
- 書き込まないもの: `metadata/`・`locales/` (生成物)、`package.json` (版と依存の版は Claude が公開のときに上げる)、`scripts/`、`dist/`。
- push の後、チャットには **`chatgpt/ui-030` の HEAD の SHA だけ**を書く。

## 1. クリーンルームの規則 (必ず守る)

- R・R のパッケージ・GPL のソースは、読まない・思い出して書かない・写さない (関数の本体の表示・ミラー・引用も)。
- 使ってよいのは、公開のヘルプ・論文・rstats-ui と rStats.js (MIT) のリポジトリの中身だけ。R の関数の説明の文を写さない。
- ソースの抜粋が目に入ったら使わず、報告に書く。報告の各節の最後にクリーンルームの確認を書く。

## 2. 仕事 (この順に。区切りごとに push)

### T1. サンプルの結果の表を 8 言語に (小)

`examples/ui-generated-app/result-view.ts` の `formatLocaleFor` は、日本語だけ rStats.js の `localeJa()` を返し、ほかは英語です。
rStats.js には `@numero-uno-jpn/rstats/locales` に `localeZh`・`localeKo`・`localeEs`・`localeDe`・`localeFr`・`localePt` があります
(1.40.0 から。いま入っている 1.46.0 にもある)。UI の言語 zh-Hans・ko・es・de・fr・pt-BR をそれぞれに対応させ、初めて使うときに作って
覚えておく形にしてください (`ja-*`・`zh-*` などの地域つきの言語名も、いまの `ja-` と同じ扱いで)。英語は `undefined` のまま。

背景: rStats.js 1.47.0 では、`toBlocks(result, { locale })` が警告の一覧 (`list` のブロック、題が `warnings`) の各項目を警告の
カタログで訳します (`translateWarning(message, locale)` も `/format` から公開)。サンプルはすでに `toBlocks` の `list` を描くので、
言語を渡せば 1.47.0 で警告が訳されます。**1.46.0 にない名前 (`translateWarning`) を import しない** (型検査は 1.46.0 で行う)。
警告の一覧の要素に class `result-warnings` を付けて、ほかの一覧と見分けられるようにしてください。

### T2. README の節 (小)

`README.md` と `README.ja.md` に短い節「結果の警告を利用者の言語で (rStats.js 1.47.0 から)」を足す: `toBlocks` / `format` に
`locale` を渡すと警告の一覧が訳されること、個々の文は `translateWarning`、UI の言語と rStats.js の locale の関数の対応表
(en → なし、ja → `localeJa` (`/format`)、zh-Hans → `localeZh`、ko → `localeKo`、es → `localeEs`、de → `localeDe`、fr → `localeFr`、
pt-BR → `localePt` (`/locales`))、カタログにない文は英語のまま返ること。`result.warnings` の中身 (原文) は変わらないこと。

### T3. 文書の既定値を渡さない規則の確認 (中心。分野ごとに区切って push)

フォームは、利用者が変えなかった任意の欄 (メタデータの `defaultValue` と同じ値) を呼び出しに入れません。文書の既定値が実装の既定値と
違うと結果が変わるので、往復の試験 `test/roundtrip.test.ts` が、記録された呼び出しを「そのまま」と「既定値と同じ値を除いたもの」で
実行して結果を比べています。ところが `test/fixtures/calls.json` の `skipped` の **109 関数** は呼び出しの記録がなく、確かめていません
(理由は各項目の `reasons`)。

1. `test/fixtures/calls-extra.json` を、`calls.json` と同じ形と符号化 (`encoding` の欄の説明のとおり) で作る。各関数に 1 つ以上の
   呼び出し: `{ "args": [...], "source": "manual", "deterministic": true|false }`。**任意の欄のうち `defaultValue` があるものは、
   その値を明示して渡す** (そうしないと規則を確かめられない)。必須の入力は小さく正しいデータで (数行〜十数行)。
2. 引数の型・欄・既定値は `metadata/<分野>.json` (いまの rStats.js 1.46.0 から生成) と、rStats.js の公開の TSDoc
   (`https://github.com/numero-uno-jpn/rStats.js` の `main` = 1.46.x の `src/`) で調べる。呼び出しは 1.46.0 で正しく動くこと。
3. JSON で表せない入力 (関数を受ける引数、Buffer などのバイト列、ほかの呼び出しの結果で `$call` で作れないもの) は無理に作らず、
   報告に関数名と理由を書く。乱数の関数は `deterministic: false` (試験は両方が成功することだけを見る)。
4. `test/roundtrip.test.ts` が `calls-extra.json` も読むように、最小の変更で足す (今の期待と例外の扱いは変えない)。
5. 区切りは `metadata/` の分野ごと (数の多い分野から)。

### T4. CHANGELOG (小、最後に)

`CHANGELOG.md` の先頭に `## Unreleased (0.3.0)` を作り、このブランチの元 (`chatgpt/ui-147`) の変更 (zh-Hans の句読点を半角に
そろえた、数の 0/1 の列を名義の候補に残す、6 言語の訳の見直し、W6-8 を同じ呼び出しとして閉じた) と T1〜T3 を、既存の節と同じ
文体の英語で書く。版の番号と依存の版 (1.47.0) は Claude が公開のときに書く。

## 3. 往復のしかた (あなたは試験を実行できない)

- 区切りごとに push する。Claude が型検査・試験 (T1 の後はブラウザの試験も) を流し、結果 `experiments/ui-147/check-<番号>.md`
  (と `-failures.json`・`-typecheck.txt`) を同じブランチに push する。次の作業は、その check のコミットの上から (pull してから) 始める。
- 失敗があれば、`-failures.json` を読んで直す。試験の期待値を変えるときは、理由を報告に書く。

## 4. 報告 `experiments/ui-147/chatgpt-report-030.md` (区切りごとに節を足す、1 節 20 行ほどまで)

区切りの名前と答えた check の番号、書いた数 (T3 は関数の数と呼び出しの数、作れなかった関数と理由)、判断に迷ったもの、
クリーンルームの確認。
