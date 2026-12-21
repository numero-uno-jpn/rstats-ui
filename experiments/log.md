# rstats-ui 0.1.0 の作業記録

計画: `~/.claude/plans/expressive-splashing-quilt.md` (B: 新しいパッケージ rstats-ui)。この記録はエージェント 1 体 (2026-12-16) が、計画の 1〜5 と 6 の手元の部分を行った時系列の記録。外れた試みも残す。費用のかかるモデル・API は使っていない。push・GitHub・npm には触れていない。

## 2026-12-16 00:15 — 始める前の確かめ

- rStats.js の origin/main は 7c36d6b2 (1.45.0 公開後の HANDOFF)。作業ブランチ `dev/ui-meta` を worktree `.claude/worktrees/uimeta` に origin/main から作った。
- 取り込み元: `origin/docs/rstats-common-spec-plan` の 8cc0727b。`src/ui` 7 ファイル (約 1450 行)、試験 6 本 + ブラウザーの試験 1 本、サンプル、案内 (日本語)、スキーマ 2 つ。
- 1.45.0 の `npm run spec:ui-metadata` を worktree で流して測った。
  - `ui-api-metadata.json` は 33.6 MB (整形あり)、整形なしで約 14 MB。内訳は型の形 (parameters の shape) 7.2 MB、仕様の引数の写し 2.5 MB、hint の写し 2.1 MB、説明 0.4 MB、documentationTags 0.4 MB。
  - 不足 (分析 + 補助の関数): 表示名が生成のもの 1086、説明なし 332。全体では 1240 と 414。
  - 原因: 表示名は options の入れ物 571 + maybeOptions 2 + 入れ物でない options 62、仕様と overload が対応しない 87 overload の欄 372、入れ子の欄 79。overload の不対応は、引数の名前と位置が同じ overload が複数あり一意に決まらないため (emmeans sig-01〜03、cor、chol、lda、glmnet など)。

## 00:20 — repo の土台と取り込み

- `git init -b main`。取り込みのコミット 68baa98 (元のブランチとコミットを本文に)。src/ui → src/、試験は test/、サンプルは examples/、案内は docs/、スキーマは schema/。
- package.json (0.1.0、MIT、ESM、Node >= 22、peer `@numero-uno-jpn/rstats` ^1.45.0、dev に公開済みの 1.45.0)、TypeScript 7.0.2 / vitest 5 / esbuild 0.28 (rStats.js にそろえた)。
- 試験の import を rStats.js の src から公開パッケージに替えた (`test/helpers/rstats.ts` に全 entry を名前で)。glm と lm は `/regression` でなく `/tests` (と root) にある。移した試験 82 件はそのまま通った。1 件 (prototype 汚染の試験) は既定値と同じ値を渡して args に残ることを見ていたので、既定と違う値に替えた (4 節の変更で既定値は渡らないため)。

## 00:25 — 抽出の直し (rStats.js dev/ui-meta、build-ui-metadata.mjs)

詳しくは rStats.js の `experiments/cs145-log.md` の同じ日の節。ここでは試行錯誤だけ。

- overload の対応を「名前と位置 → 宣言の文 → ID → 順番」にした。87 → 0。
- 外れ 1: 仕様の適用条件の識別子 (`mode`) をそのまま写すと、UI の評価器は欄の path (`options.mode`) で値を探すので見つからない (ReferenceError)。→ path に直す。
- 外れ 2: LLM が `overload == "formula"` と overload を語で書いた条件 (aov・kruskalTest)。UI では overload は `sig-02` なので常に偽になり、欄が隠れたままになる。→ 生成時に決める (仕様の overload ID でない語は真)。
- 外れ 3: rma・regtest は同じ名前の option が viOrOptions と maybeOptions の両方にあり、`method` が曖昧。→ この overload で欄がある方を使う。他の overload の引数 (ansariTest の x, y の overload での `formula`) は「ない」= null として決める。`formula != null` は偽 → 欄を隠す (17 件)。
- 外れ 4: 仕様の入力欄の条件 (glm の `overload == formula`) も、評価器が `formula` を欄の値 (式の文字列) として読み、formula の欄を隠していた。→ 同じく生成時に決める。
- 外れ 5: 先に条件を変換すると、まだ作っていない欄の path が分からない (rma の曖昧さを解けない)。→ 欄を全部作ってから変換する 2 段にした。
- 日本語: 仕様の `localized.ja` だけでは、TSDoc から取った説明 (1711 欄) に日本語がない。rStats.js の日本語版 API の訳 (`docs/ja/api/*.json`、英文と和文の組) を英文で引くと 306 まで減った。先頭の "- " と `{@link X }` の空白をそろえないと引けなかった。手書きの hint の英語の表示名 94 語は、私が表を書いて日本語を足した (費用なし)。
- 当てはめ結果の型の option (balTab の match・weightit、predictRmaMv の robust) は、欄の入れ物に展開されて 40 近い意味のない欄になっていた。→ model-result-picker。

## 00:31 — 基本の呼び出しの書き出し (export-base-calls.mjs)

- verify-claims の記録器と同じく、TSDoc の @example を、対象の関数を記録器に替えて流す。ライブラリの関数が返した object には「作った呼び出し」を覚えさせ、当てはめ結果を引数にとる呼び出しは `{ $call, args }` で書く。
- examples だけで 673 関数・916 呼び出し、10 秒。`--fuzz` (fuzz1351 の試験を vitest で流して最初の呼び出しを記録) で 815 関数・1230 呼び出し、約 16 分。
- JSON から戻して同じ結果にならない呼び出しは捨てる (作った後に書き換えた object など、2 件)。乱数を使う関数は 2 回の結果が違うので `deterministic: false` (結果は比べない)。

## 00:36 — 実行部分 (rstats-ui src)

- 4 節: `buildFunctionArguments` は、省略できる欄の値が文書の既定値と `Object.is` で等しければ渡さない。空になった options も渡さない。
- `fitClass` を条件の識別子に足した (アプリが渡す。渡さないとき、それを使う条件は欄を隠さない)。値のない欄は既定値として条件を評価する。`undefined == null`。rStats-CS の述語 5 つ。
- `argumentsToFormValues(definition, args)`、`combineUiMetadata`、`createUiLocalizationCatalog`、`localizeUiControl` は (関数, overload) から安定したメッセージ ID を作る。
- 範囲: verified のものだけ `buildFunctionArguments` が検査 (code `range`)。llm のものは入力欄の min/max だけ。
- レンダラーの日本語の固定文を英語の既定 + メッセージ ID にした (locales に日英)。

## 00:38 — メタデータの書き出し (scripts/build-metadata.mjs)

- rStats.js の ref を一時ディレクトリ (両 repo の外) に `git worktree add --detach` し、`npm ci`・`npm run spec:ui-metadata`、終わったら worktree を消す。`git diff v1.45.0 <commit> -- src` が空でなければ止まる。
- 軽くする: 説明は最初の段落 (300 字まで)、documentationTags・宣言の位置・仕様の写し・hint の写しを落とす。型の形は深さ 6 まで、ライブラリの結果の型は中を落とす (検査は object かどうかだけなので)。
- 結果: 17 分野、合計 2977 kB (index 150 kB、最大は tests の 1062 kB)。locales: en 12456 件 1715 kB、ja 12134 件 1793 kB。メッセージ ID が長い (関数 ID が `src/models/emmeans.ts#emmeans::emmeans` を URL 符号化したもの) ため、言語のファイルはメタデータの半分以上ある。

## 00:39 — サンプルとブラウザーの試験

- サンプルは `metadata/index.json` で必要な分野のファイルだけ読み、`combineUiMetadata` でまとめる。rStats.js は import map で jsDelivr から (`scripts/build-example.mjs` が版をメタデータから取って書く)。
- ブラウザーの試験は jsDelivr への要求を `node_modules` の同じファイルで返す (オフラインで流れる)。インストールした版とメタデータの版が違えば止まる。
- 外れ 1: `npm install` で playwright 1.66 が入り、Chromium 1259 がなかった (キャッシュは rStats.js の 1.64.1 用の 1248)。→ `~1.64.1` に固定。
- 外れ 2: 表示名が仕様の表示名に変わり ("Fits" → "Models to compare")、`aria-label='Fits'` で探す部分が落ちた。→ `data-path` で探す。
- 外れ 3: emmeans の specs の欄が仕様の hint の `union-input` (JSON) になり、試験が入れる `f` が JSON でないため値が変わらず、GLMM の emmeans が前の specs (`treatment`) で失敗した。→ union-input は JSON でない文字を文字列として受ける。配列・object は JSON で表示する (前は "1, 2" と表示して読み戻せなかった)。
- 18 の確かめ (emmeans で lmer の当てはめを選ぶと mode が隠れ、lmerDf が出る、を足した) が全部通った。

## 00:42 — 往復の試験 (test/roundtrip.test.ts)

- 1 回目 (examples の 916 呼び出し): 900 通過。
  - format: 任意の group (`options.locale`) の中の必須の欄が、group がないのに必須として止まった。→ group が与えられたときだけ必須。
  - clogit・coxph・factanal・rmaMv・survreg・tobit・smoothSpline: 入れ子の group の既定値を除いた後に `control: {}` が残った。→ 空になった任意の group も除く (深い方から)。
  - rmaMh: 結果が options を写す (`mhTables.options.measure`) ので、既定値を除くと構造が違う。数値は同じ。→ 構造が違っても、除いた option の名の欄を除いた数値が同じなら同じとみなす (rmaMh・rmaMv の 2 件)。
  - survregPredict: 文書の既定値を "response" と読んでいた (TSDoc は `"lp"` (default) … R's default "response")。→ rStats.js の inventory で R の既定の句を除く。
- 2 回目 (fuzz 込みの 1230 呼び出し): 1212 通過。
  - readDelim・readDelim2・readCsv2: header の既定値を false と読んでいた (共有の型の TSDoc「readTable's default false, readCsv's and readDelim's true」)。header を除くと 1 行目が列名になり、rowNames "V1" が通らない。→ inventory で、既定が 2 つ以上、または他の関数の既定の句がある説明は「既定なし」(header・fill・commentChar・rlm の c・clogit の control・mcreg の methodCi)。
  - mqcc・ldaPredict: inventory が深さで切った型 (`truncated`) が、中身のない union として検査され、どの値も通らなかった。→ メタデータでは不透明 (何でも通す) にする。
  - tamhaneT2Test: fuzz の呼び出しが群のラベルに undefined を含む。宣言の型 (GroupLabel[]) の外なのでフォームでは作れない。ライブラリは受け付ける。→ 既知として試験に書いた。
  - 条件が隠す option を呼び出しが与える 10 件 (qcc・rocTest・dist・invBoxCox・predictHoltWinters・tsFilter): フォームはその値を渡さないので引数が違う。→ 隠した値を除いた呼び出しと結果を比べる。同じなら条件は正しい (その option は効いていない)。
- 3 回目の前に、ブランチ dev/ui-meta の HEAD (ac8977da) から `scripts/build-metadata.mjs --calls-fuzz` で作り直した (約 17 分、うち fuzz の記録 935 秒)。メタデータ 2965 kB (17 分野、index 150 kB、最大 tests 1057 kB)、locales en 1715 kB / ja 1793 kB。一時 worktree は消えた。
  - tsFilter: `options.sides` の条件 `options.method == "convolution"` は正しい (verified) が、method に文書の既定値がない (TSDoc に書かれていない) ため、method を与えない呼び出しで偽になり sides が隠れ、結果が変わった。→ 条件を 3 値で評価する: 与えられず既定値もない欄と、アプリが渡さない fitClass は「不明」。null との比較は「与えられていない」、それ以外は不明。and は偽が勝ち、or は真が勝ち、最後まで不明なら欄を残す。これで fitClass がないときの `(fitClass が順序モデル) and mode == "latent"` も、mode が "prob" なら隠れるようになった。
  - r2dtable: 乱数の関数だが、ほぼ決まった表の呼び出しは 2 回の結果が偶然一致して deterministic とされた。→ ある呼び出しで結果が揺れた関数は、全部の呼び出しで結果を比べない。

## 01:40 — 結果

- 往復: 1230 呼び出しのうち 1229 が通った。結果を比べた 1176 (乱数の 53 は両方が成功することだけ)。options の写しだけが違う 3 関数 (qcc・rmaMh・rmaMv) は数値で同じ。条件が隠した option を与える呼び出し 7 件は、隠した値を除いても結果が同じ (条件は正しい)。通らない 1 件は tamhaneT2Test (宣言の型の外、既知)。記録のある 815 関数は全部、少なくとも 1 つの呼び出しが通った。
- 記録のない 108 関数の理由 (重複あり): 例がなく fuzz1351 の記録もない 33、例がなく fuzz の最初の呼び出しが投げる (誤りの場合の試験) 31、関数を引数にとる 17、例がなく fuzz の記録がない 11、例が関数を呼ばない・Buffer の引数など 16。
- 不足 (分析 + 補助): 表示名なし 0 (前 1086)、日本語の表示名なし 0、説明なし 149 (前 332)、日本語の説明なし 306 (英語を出す)。アダプターが要る欄 415 (model-result-picker 222、data-frame-picker 91、record-input 59 ほか 13 種)。developer の関数は対象外で、日本語の表示名なし 16、説明なし 64。
- 試験: 型検査 (src・test・サンプル) 通過。vitest 11 ファイル 108 件、Node 24.19.0 と Node 22.24.0 (`npx --yes node@22 node_modules/vitest/vitest.mjs run`) で通過。ブラウザーの試験 (Chromium、playwright 1.64.1) 18 件通過。
- 手元の配信: `site/` を `/usr/bin/python3 -m http.server 8767 --bind 127.0.0.1` で配り、playwright で開いた。rStats.js は jsDelivr から本当に読まれ (82 ファイル、すべて 200)、lmer の当てはめで emmeans の mode が隠れ、emmeans の結果が出た。ページのエラー 0。ポート 8767 は port-assignments.md に未登録 (rStats.js のデモの 8766 の隣)。
- `npm pack --dry-run`: dist・metadata・locales・README.md・README.ja.md・LICENSE・package.json の 38 ファイル、818 kB (展開 6.7 MB)。

## 残したこと・判断を仰ぐこと

- 説明のない 149 欄は、rStats.js の TSDoc (src) か仕様の help を書かないと埋まらない (この作業では src と仕様の中身に触れない)。一覧は `npm run metadata:gaps -- --json <file>` の missingHelp。
- 日本語の説明のない 306 欄は、最初の UI 案の手書きの hint の英文。訳すかどうか (LLM を使うなら費用の確認が要る)。
- 言語のファイルが 1.7〜1.8 MB と大きい (メッセージ ID が長い)。分野ごとに分けるか、ID を短くするかは未決 (計画どおり en.json・ja.json の 2 つにした)。
- 文書の既定値を渡さない規則は、文書の既定値が実装と違うと結果を変える。往復の試験で見つけた 3 種は rStats.js の抽出で直したが、記録のない 108 関数は確かめていない。
- rStats.js の scaffold --check は、既定値の読みの直しで 9 契約の tsdoc 由来の default が消える差を示す (仕様は書き換えていない)。
- サンプルの画面の文は日本語のまま (元のブランチどおり)。mean 以外のフォームは translator なしで英語。

# 続き: 短い ID、分野ごとの言語ファイル、6 言語の訳 (2026-12-16、エージェント 1 体)

依頼: 言語のファイルが大きい (ID に URL 符号化した関数の位置が入る) のを直し、rStats.js の `/locales` の 6 言語と日本語の欠け (説明 306) を OpenRouter の `anthropic/claude-haiku-5.5` だけで訳す (予算 US$6)。push・タグ・npm はしない。

## 01:10 — メタデータを rStats.js dev/ui-meta 33d92919 から作り直す

- 主セッションの指示: 33d92919 (build-ui-metadata.mjs: 日本語の表示名を API の用語集に合わせて パラメーター → パラメータ) から作る。
- `scripts/build-metadata.mjs` に `--save-manifest <file>` (手順 2 の manifest を残す) と `--manifest <file>` (一時 worktree・npm ci を省き、残した manifest から手順 3 だけ) を足した。以後の作り直しは tmp の manifest から。
- 結果: メタデータは header (ref・commit) 以外同じ。en は同じ。ja は 15 件が パラメーター → パラメータ (形状パラメータ 1 など)。一時 worktree は消えた (rStats.js の worktree の一覧は元のまま)。コミット 082e0b8。
- 前の記録の 74〜75 行目に紛れ込んでいた heredoc の残り (`EOF`、`echo written`) を消した。

## 01:15 — 短いメッセージ ID と分野ごとのファイル

- ID: `<関数名>:<overload>:<path>:<field>`、選択肢は `<path>=<値の JSON>` (`emmeans:sig-01:options.lmerDf="asymptotic":help`、数は `=1`、文字列の "1" は `="1"`)。`rstats-ui:` と URL 符号化した関数 ID (`src%2Fcausal%2Fbalance.ts%23balTab%3A%3AbalTab`) をやめた。関数名は 923 関数で一意 (`anova`/`Anova`、`icc`/`ICC` は大文字小文字だけ違う。JSON の鍵としては別)。部分の中の "%"・":"・"=" は符号化する (実データにはない)。メッセージの数は 12456 のまま (ID が衝突していない)。
- `UiMessageScope` は `{ functionName, overloadId }` に (0.1.0 は未公開なので互換は考えない)。
- ファイル: `locales/<言語>/<分野>.json` (メタデータと同じ 17 分野 + `renderer.json`) と `locales/index.json` (言語・出どころ・数、分野)。メッセージのない分野 (`locales`: 引数のない関数) も空のファイルを置く (アプリが分野名だけで読める)。1 行 1 メッセージで書く (訳の差分を git で読める。1 件 1 バイト増える)。
- 大きさ (英語・日本語、生): en 1715 kB → 1056 kB、ja 1793 kB → 1151 kB (最大は en の tests 412 kB)。gzip では en 200 kB → 187 kB、ja 217 kB → 203 kB と小さくしか変わらない (長い接頭辞は gzip がほぼ消していた)。効くのは生のまま読む場合と、分野ごとに分けたこと。
- 重複の判断: overload をまたいで同じ文は 852 組・1190 メッセージ (約 10 %)。ID から overload を外し「overload の ID → 関数の ID」の 2 段で探す案は、ID の衝突の考え (path が overload ID に見える場合など)、差し替えの範囲 (1 つで全 overload が変わる) の説明、実行部分の分岐に比べ、生で 10 %・gzip でほぼ 0 の得しかないので、しない。
- 実行部分: 探す順に、求めた言語の `Intl.Locale.maximize()` の「言語-文字」「言語-地域」を足した (`zh-CN`・`zh` → `zh-Hans`、`pt` → `pt-BR`)。`pt-BR` → `pt` → `en` は前からの親の順。`pt-PT` は `pt-BR` に届かず英語 (判断を仰ぐ)。どこにもない文はメタデータの英文 (前から)。
- 生成: 言語のファイルの書き出しを `scripts/lib/locales.mjs` に分けた。英語と日本語は rStats.js から、他の言語と日本語の欠けは翻訳メモリー `translations/<言語>.json` (英文 → 訳) から。`translations/ja-gaps.json` に日本語をメモリーからとった ID を残す (rStats.js なしで作り直せるように)。
- 試験: ID の形・符号化・型の区別、`pt-BR` → `pt` → `en` と likely subtags、言語ごとのファイルの中身 (分野と関数の対応、数が index と一致)。サンプルは表示する分野だけ、選んだ言語を選んだときに 1 回だけ読み、全部のフォームを translator で描き直す (値はそのまま)。言語の選択は 8 言語。
- 外れ: 1 回目の試験で、分野の一覧に `locales` がない (メッセージがないのでファイルがなかった) → 空のファイルを書く。コミット ec24f31。

## 01:20 — 訳の仕組み (scripts/translate-locales.mjs)

- `scripts/lib/openrouter.mjs` は rStats.js の `scripts/rstats-cs/lib/openrouter.mjs` の写し (鍵は `~/.config/openrouter/key` の # で始まらない最初の行、表示・記録しない、エラーから消す、答えたモデルの確かめ、ledger と予算で止める、出力上限は最大)。モデルの一覧を `anthropic/claude-haiku-5.5` だけにした。
- 同じ英文は 1 回だけ訳す (6385 文。ラベル 2053、説明 4335 ほか)。60 文ずつ (9000 字で区切る)、言語を交互に並べて 8 本並行。system prompt (キャッシュ) は規則と、rStats.js の出力用の辞書 (公開版 1.45.0 の `localeDe()` などの labels・messages・terms・explain を英語と対にしたもの、約 540 語) を用語の例として。日本語には rStats.js の API の訳の文体 (TRANSLATING.md の 3 節の要点) と `docs/ja/api-glossary.md` を足した。
- 機械的な検査: 空でない、`{@link ...}`・インラインコード・`{name}` が英文と同じ、英文の数が残る、文字 (ko はハングル、zh-Hans は漢字、ja は仮名か漢字、他はラテン文字で CJK を含まない)、英語のまま (2 語以上のラベル・3 語以上の説明が英文と同じ)、英語の機能語 (the・of・and など) の残り、極端な長さ、ja の全角括弧、zh の半角の , ;、先頭の "- "。落ちた文は問題を添えて 1 回だけ訳し直し、それでも落ちた文は書かない (英語が出る)。メモリーの訳も毎回今の検査で確かめ、落ちるものは訳し直す。
- 試し (各言語 40 文、$0.026): 全部通った。読んで見つけた外れ: zh が文中に半角の ", " を使う (rStats.js の zh の辞書は文中で全角の，) → 規則と検査を足した (15 文が訳し直しに)。ja が先頭の "- " を 1 件落とした → 検査を足した。

## 01:21 — 訳の本番

- 1 回目 (8 本並行、647 呼び出し、約 21 分、$1.6168): ja 182・他 6 言語 各約 6350 文。1 回目で落ちたのは zh 92・ko 37・es 23・de 44・fr 27・pt 58、訳し直し後も残ったのは zh 11・ko 15・es 13・de 15・fr 3・pt 3 文 (メッセージでは最大 es の 34)。
- 残りを読んだ。多くは検査の側の誤り。
  - 英文の行の折り返しがインラインコードの中にある (`` `[0.9, 0.95,⏎0.99]` ``) のを、規則どおり 1 行にした訳がトークンの違いで落ちた → トークンの中の空白は 1 つにまとめて比べる。
  - モデルが英文の素の語をバッククォートで囲む (`true`、`false`、`"weibull"` を囲む) → 英文の語を囲んで足したコードだけは許す (英文のトークンは全部残っていること、他のトークンは足さないこと、は今までどおり)。
  - JavaScript の `\b` は ASCII だけを語の文字とみなすので、pt の "Orçamento" の "Or" が英語の "or" に数えられた → 前後を `\p{L}` で見る。
  - de の "Parameter a"・"Matrix x"・"Argument x" は英文と同じで正しい → 1 文字の語とコードの語を語数に数えない (依頼の「1 語より長いラベル、コードの名前は除く」に合わせた)。
  - zh の "[成功数, 失败数]" は配列の書き方なので半角の , でよい → [ ] の中は除いて見る。
  - 本当に落ちるべきもの: zh が `"nrd0"` のバッククォートを外す、ko が `"weibull"` のバッククォートを外す、など。
- 検査を直した後、メモリーにない文だけを 2 回流した (2 回目 $0.0189 で 6 文を除き通過、3 回目 $0.0066 で全部通過)。依頼の「1 回だけ訳し直し」は各回の中で守り、回を重ねたのは検査の誤りを直したため。
- 結果: どの言語も 12456 メッセージ全部 (ja は rStats.js の 12134 + メモリーの 322)。欠け 0。
- 費用: 674 呼び出し、ledger の合計 US$1.6683 (試し $0.026 を含む。予算 $6)。入力 11.75M token (うちキャッシュ 10.02M)、出力 2.78M token。答えたモデルは全部 `anthropic/claude-haiku-5.5`、finish は全部 stop、再試行 0。
- 大きさ (生): en 1056 kB、ja 1189 kB、zh-Hans 1039 kB、ko 1139 kB、es 1152 kB、de 1143 kB、fr 1177 kB、pt-BR 1127 kB。`npm pack --dry-run`: 181 ファイル、2.0 MB (展開 12.4 MB)。前は 38 ファイル 818 kB (展開 6.7 MB)。

## 01:45 — 訳を読む (各言語 20 組、種 20261216)

- 読み方: 表示名と説明のある欄を種つきで 20 選び、英文と並べた (ja はメモリーの説明のある欄から)。6 言語は同じ 20 欄で、言語の間でも比べた。加えて、CJK の訳に残った英語の語を機械で探した。
- 直した明らかな誤り (メモリーを直して `--apply-only`):
  - ja glm の naAction の説明: "exclude also pads per-row extractor outputs" を「出力も詰め」(反対の意味) → 「行を除いたうえで行ごとの値を取り出す関数の出力をその行で NaN に埋め」。
  - ko makeArima の options: "See" が英語のまま → 「{@link MakeArimaOptions}를 참조하세요.」。
  - de の "The residual degrees of freedom." が「Die Residuen-df.」(略語の文) → 「Die Freiheitsgrade der Residuen.」。
  - 手元の確かめで見つけた: emmeans 系の "By variables" (`by` の欄、11 か所) が ko「변수별」(変数ごと)・pt「Por variáveis」(直訳) → 「그룹화 변수」「Variáveis de agrupamento」(他の言語の「群分けの変数」に合わせた)。
- 全体の質: 20 組の範囲では、用語は rStats.js の辞書に沿い、コード・既定値・数は保たれ、文は自然。ja は です・ます、半角括弧、パラメータ。
- 迷う用語 (直していない):
  - ja: rStats.js の表示名に「欠損値」が 27 か所 (用語集は「欠測値」。機械翻訳ではなく rStats.js の build-ui-metadata の表示名)。
  - zh-Hans: 括弧とコロンが全角 （）：の訳が多い (rStats.js の zh の辞書は半角 ( ) :)。混在。deviance =「偏差」(辞書どおりだが bias と同じ語)。
  - ko: shape parameter が「형상 모수」18・「형상 매개변수」5・「모양 모수」3 と揺れる。
  - de: response =「Antwort(variable)」(辞書どおり。統計の文書では Zielvariable も多い)。
  - fr: df =「ddl」、offset =「décalage」(辞書どおり)。ラベルが小文字の「ddl ...」で始まる。
  - es・pt-BR: df =「gl」の略語のラベル。es の hang =「Fracción de desplazamiento de las hojas」はぎこちない。
  - pt-BR: 一部の説明に英文の改行が残る (HTML では空白になる)。
  - 全言語: pkumar・qkumar の英語の表示名が "logP"・"lowerTail" (コードの名前) なので訳もそのまま。

## 01:47 — 試験と手元の確かめ

- 型検査 (src・test・サンプル) 通過。vitest 11 ファイル 112 件、Node 24.19.0 と Node 22 (`npx --yes node@22 node_modules/vitest/vitest.mjs run`) で通過。試験を足した: ID の形、likely subtags と `pt-BR` → `pt` → `en`、言語のファイルの中身、機械翻訳のトークンと文字、欠けが 1 % 以下、全 8 言語で catalog が正しい。
- ブラウザーの試験 25 件通過 (前の 18 件 + 7 言語: emmeans のフォームの表示名が 8 割以上その言語になり、lmer の当てはめで emmeans が数を返す)。
- 手元の配信: `site/` を `/usr/bin/python3 -m http.server 8767 --bind 127.0.0.1` で配り、playwright で開いた。rStats.js は jsDelivr から本当に読まれ (82 件、全部 200)、8 言語それぞれで、lmer の当てはめを選んだ emmeans が結果を返し、mode は隠れたまま、表示名はその言語 (19 欄)。ページのエラー 0。この確かめで "By variables" の ko・pt の訳を見つけて直した。

## 残したこと・判断を仰ぐこと (この続きの分)

- 重複は除かない (上の 01:15)。overload の ID を残す。
- `pt-PT` は `pt-BR` に戻らず英語、`zh-TW` は `zh-Hans` に戻らず英語 (likely subtags は「言語-文字」「言語-地域」だけ)。広げるならアプリの `fallbackLocales` で。
- 6 言語と日本語の 322 文は機械翻訳 (下訳)。各言語 20 組しか読んでいない。母語話者の確かめはしていない。
- 説明の文は rStats.js の TSDoc の書き方 (`{@link lm }`、バッククォート) のまま、DOM レンダラーもそのまま出す。表示用に整えるかは未決 (前からの課題)。
- サンプルの画面の文 (見出し・ボタン・アダプターの文) は日本語のまま。言語の選択はフォームだけを替える。
- パッケージが 2.0 MB (展開 12.4 MB) になった。言語を npm の別パッケージに分けるかは未決。
- 翻訳の ledger・report・system prompt は `~/.claude/jobs/e76da9c2/tmp/b2/translate/` (版の管理の外)。

## 01:50 — 用語の統一と TSDoc の書き方の表示 (書き出しのときに当てる)

- 置き場所: `scripts/lib/locales.mjs` に `presentMarkup` (リンク → インラインコード)・`TERM_REPLACEMENTS` (言語ごとの置き換えの表、理由と確かめた日つき)・`presentText` (両方)・`presentMemory` (メモリーを表示の形の英文で引く) を置いた。`writeLocaleFiles` がすべての言語のすべての文に当てる。メモリー (`translations/*.json`) は訳したときの文のまま残し、書き出しのたびに当て直す (`build-metadata.mjs` と `translate-locales.mjs --apply-only` のどちらでも同じ結果になることを確かめた)。
- 作り直しは rStats.js を触らず、保存した manifest (`tmp/b2/manifest-33d92919.json`) から `build-metadata.mjs --manifest` で。変更前の HEAD で作り直すと差分 0 (再現できる) を先に確かめた。
- 日本語 (出現の数、言語のファイル全体):
  - 欠損 → 欠測: 27 か所 (うち 欠損値 20)。全部が欠測の意味 (「欠損値を除く」11、「欠損のある行の扱い」6、「欠損値の扱い」8、「欠損値の位置」1、「欠損の重み」1)。どれも rStats.js の表示名・説明から来たもの (メモリーには 0)。前後: 欠損 27 → 0、欠測値 310 → 330、欠測 364 → 391。
  - パラメーター → パラメータ: 前から 0 (パラメータ 232)。表には置いた (今後の再生成のため)。
- 韓国語:
  - shape parameter: 형상 모수 36・형상 매개변수 12・모양 모수 3 → 最多の 형상 모수 に (後 51・0・0)。英文と並べて 3 つとも shape parameter の訳と確かめた。助詞は 수 で終わる語どうしなので変えなくてよい。
  - scale parameter: 척도 모수 5・척도모수 2 (分かち書きの揺れ) → 척도 모수 (後 7・0)。
  - rate parameter: 비율 모수 2 だけで揺れなし (触らない)。
- リンク: 英語の 823 か所はすべて `{@link X}` の形 (`{@link roc }` のような後ろの空白を含む)、`{@link X | text}` は 0。`{@link X}` → `` `X` ``、`{@link X | text}` → `text` にした。プレースホルダー (`{widget}` など) は対象外。後: 全言語で `{@link` 0、バッククォートの対は en 4438 → 5261。
  - メタデータにも当てた: 欄と選択肢の表示名・説明、関数の説明 (説明は 300 字で切る前に当てる)。メタデータの `{@link` 982 → 0。関数の説明は「説明の文」ではないが、同じメタデータの表示用の文なので揃えた。
  - メモリーで表示の形が同じになる鍵が各言語 2 組 (`A curve from {@link roc }.` と `...{@link roc}.`、rmaMv も同じ)。訳が違うのは ko 2・es 1・pt 1 (語尾の違いだけ)。表示の形の鍵があればそれ、なければ鍵の順で先のものを使う (どちらの経路でも同じ結果)。
  - `translate-locales.mjs` はメモリーを表示の形で引く・`--prune` も表示の形で比べる・新しい文は表示の形の英文で送る、に直した (モデルは呼んでいない)。
- 大きさ: en 1056 → 1051 kB、ja 1189 → 1184 kB (他も約 5 kB 減)。

## 01:56 — インラインコードの表示 (`splitUiInlineCode`)

- 判断: ビルドでリンクをインラインコードに直し、実行時はバッククォートだけを扱う。`src/text.ts` の `splitUiInlineCode(text)` が `{ text, code }` の切れを返す (対のないバッククォートと 2 つ以上続くバッククォートは普通の文字、隣の普通の文字はつなぐ、コードの中の改行は残す)。index から export (型 `UiTextSegment` も)。
- DOM レンダラー: 欄の説明と選択肢の説明を、文字の節点と `<code>` (textContent) で組む。innerHTML は使わない。`label`・`option` の `title` は記号を除いた文 (`uiPlainText`、export しない)。
- 試験: `test/ui-text.test.ts` (5 件)、`test/metadata.test.ts` に「リンクなし・避ける語なし・betaregConfint の説明が全言語で `` `betareg` ``」。ブラウザーの試験に「説明に `<code>` があり、`{@link`・バッククォートが残らない (title も)」。
- 文書: README (en, ja) の「できること」、手引き (en, ja) の 4 節 (レンダラー)・7 節 (「表示の整え」を足し、「TSDoc の書き方のまま」の文を消した、訳し直しの検査の説明)・9 節 (他のフレームワーク、React の例)。

## 02:01 — サンプルの画面の文を英語と日本語に

- `examples/ui-generated-app/sample-texts.ts`: 画面自体の文 (見出し・説明・ボタン・出力の案内・アダプターのエラーと aria の後ろの語・モデルとデータの表示名) を英語と日本語の辞書にし、`sample.<id>` のロケールリソースとして同じ catalog に入れる。`sampleText(id, params)` は今の translator から引き、無ければ英語 (Node の試験は英語)。他の 6 言語は translator の既定のとおり英語に戻る。日本語は元の文をそのまま移した (全角括弧も)。
- `index.html`: `lang="en"`、英語の文に `data-text` で ID を付け、選択肢は English を先頭・既定に。`applyPageTexts()` が言語を替えるたびに書き直す (インラインコードは `splitUiInlineCode`)。出力の案内は ID を持ち言語に従い、結果を書いたら ID を外して残す。モデルの表示名は当てはめの時の言語で registry に入るので、選ぶ部品には今の言語で付け直して渡す。
- 電話の幅: `fieldset { min-width: 0 }`、出力・説明・コードを折り返す、480 px 以下で余白を詰めボタンを全幅に。360 px で横に溢れない (en, ja)。
- 試験: アダプターの試験の日本語の正規表現を英語に、サンプルの文の試験 (en と ja の ID とプレースホルダーが同じ、ja の translator で日本語、ko で英語) を足した。ブラウザーの試験は既定が英語、ja で画面の文が日本語、出力の案内が言語に従い結果は残る、ko は英語、360 px で溢れない、を足した。

## 02:04 — 試験と手元の確かめ

- 型検査 (src・test・サンプル) 通過。vitest 12 ファイル 119 件、Node 24.19.0 と Node 22 (`npx --yes node@22 node_modules/vitest/vitest.mjs run`) で通過。
- ブラウザーの試験 32 件通過 (前の 25 件 + 7 件)。
- `npm pack --dry-run`: 183 ファイル、2.0 MB (展開 12.3 MB)。`dist/text.js` が増えた。
- 手元の配信: `site/` を `/usr/bin/python3 -m http.server 8767 --bind 127.0.0.1` で配り、playwright で en と ja を開いた。rStats.js は jsDelivr から読まれ (82 件、全部 200)、lmer の当てはめを選んだ emmeans が数 (10 個) を返し、emmeans のフォームの説明 26 のうち 20 に `<code>`、`{@link`・バッククォートの残り 0、選ぶ部品のモデル名は en "Treatment model 1"・ja「処置のモデル 1」、360 px で横の溢れなし、ページのエラー 0。

## 残したこと (この続きの分)

- 前の「残したこと」のうち、説明の文の TSDoc の書き方 (表示はインラインコードに決めた) と、サンプルの画面の文が日本語だけ (英語が既定・日本語に切り替え) は済んだ。
- 用語の表は今の 2 言語 5 項目だけ。zh-Hans の全角括弧・コロンの混在、deviance =「偏差」などは触っていない (表に足すかは未決)。
- 他の 6 言語のサンプルの画面の文は英語のまま (依頼どおり)。
- 「欠損」→「欠測」は全部の文に当てる単純な置き換え。今の文はすべて欠測の意味だが、rStats.js の新しい版で別の意味の「欠損」が出たら表を見直す (表の注に書いた)。

## 02:25 — 独立レビュー (0.1.0) の指摘 R1〜R14 の修正

レビューの報告は `experiments/review-0.1.0.md` (確かな指摘 13、疑い 1)。方針は主のセッションの決定 (R1〜R14) どおり。試験は指摘ごとに `test/review-0.1.0.test.ts` (R1・R3〜R13 と全メタデータの確かめ) と `test/renderer.browser.mjs` (R1・R2・R14、Chromium) に置き、直す前の src で落ち、直した後で通ることを 1 回ずつ確かめた (vitest 20 件すべて失敗 → 通過。ブラウザーは HEAD の src を `git archive` で取り出して束ね、12 件失敗 → 13 件通過)。

- R1 (指摘): 空にした欄 (`undefined`・`null`・`""`) との大小比較 (`options.coincident >= 3`) が例外を投げ、pbirthday・qbirthday・forecastArima の描画と組み立てが止まる。→ 修正: 条件の評価で、大小比較の片方が欠けていれば「決まらない」(三値)。既定値のある欄でも空にしたら欠けたとみなす。型の違う 2 つの値 (数と文字列) の比較はメタデータの誤りとして例外のまま。決まらない条件は欄を残す。
- R2: `vector-or-matrix-input` の text area が文字列をそのまま返し、組み立てで必ず `type` になる。→ 参照用 DOM レンダラーで読む: JSON の配列 (ベクトルか行の配列)、またはカンマか空白で区切った数 (1 行ならベクトル、行列は 1 行ずつ改行)。それ以外・長さの違う行は欄の入力エラー (`setCustomValidity`、値は渡さない)。空は `undefined`。行列は 1 行ずつ改行で表示 (読み戻せる)。
- R3: glm の `link: { power }` (型が許す) を受ける値の検査が `choice` で落とす。→ 受ける値の検査はプリミティブの値だけ。object の値は型の検査に任せる。
- R4: 必須の options (欄はすべて省略可) を既定値のままにすると `required` (tabulate sig-02 など 12 個)。→ 欄がすべて省かれた必須の options は `{}` を渡す。合わせて、足りない必須の欄は `required` で 1 回だけ示し、その object の `type` を重ねない (`{}` で新たに重複を作らないため。レビューの「Also noted」の重複もこれで消えた)。
- R5: quantile sig-01 の `probs: number` に、ベクトルの部品と配列の既定値。→ 原因はメタデータの抜き出し: overload の対応は正しい (sig-01 ↔ single-probability)。部品は契約のヒント (関数全体に 1 つ) を overload の型を見ずに当てたため、既定値は TSDoc の「Default `[0, 0.25, 0.5, 0.75, 1]`」(2 つの overload で共有の文) を sig-01 にも当てたため。rStats.js の worktree (dev/ui-meta) の `build-ui-metadata.mjs` で、既定値はその欄の型の値であるものだけ (静的・契約・TSDoc の順で、型に合うものを使う。合わないものは `default-not-in-type` の診断)、ヒントの部品は型の値を持てる場合だけ (スカラーの型にベクトルの部品は使わず `hint-widget-not-in-type`)、引数と property の `documentedDefaultValue` も型に合うものだけ、にした。全メタデータの走査 (各欄の既定値をその欄の型で検査) は直す前 26 件 → 0 件。消えた既定値は quantile の 1 件と、要素ごとの既定値を書いた TSDoc の 25 件 (weights `1`、contrasts `"contr.treatment"`、names `"MODEL1"`、init `0`、xregNames など。どれも配列か record の型で、既定値なしの欄になり、関数は自分の既定値を使う)。メタデータの差分はこの 26 欄と対応する property の `documentedDefaultValue` だけ、ロケールは見出しの ref だけ。
- R6: 選択肢のエラーが引数の数だけ繰り返される (glm で 3 回)。→ 検査を引数のループの外へ出し、1 欄 1 回。
- R7: 空にした欄が `{ trim: undefined }` として渡り、`{ options: undefined }`・空の必須 `x` は `type`。→ 値が `undefined` の鍵は組み立ての前に除く (グループの中も)。空の必須の欄は `required`。
- R8: どの欄にも当たらない鍵 (`bogus`、`options.__proto__.p`) がそのまま関数に渡る。→ `unknown-control` のエラー (path つき)。鍵のどの区切りでも `__proto__`・`constructor`・`prototype` は必ず拒む。グループでない欄の値 (データフレーム、`link: { power }`) は中を見ない。既存の試験の手書きの定義 3 つ (欄のない引数) に欄を足し、`options.__proto__.polluted` を普通の欄として通す試験は「必ず拒む」に書き換えた。
- R9: `-0 == 0` が偽。→ 等しさは `===` に、`NaN` どうしも等しい。
- R10: `length()` が型付き配列と `null` で例外。→ 配列・型付き配列・文字列を受け、`null`・値なしは「決まらない」。
- R11: 単引用符の文字列が `\n` を読まない (二重引用符は JSON.parse)。→ 両方を同じ解読 (JSON のエスケープと `\'`・`\v`・`\0`、それ以外の `\x` などは構文エラー)。
- R12: fitClass を渡さないとき `fitClass != null` が偽で欄を隠す (文書は「隠さない」)。→ fitClass が分からない値は、null との比較も含めすべて「決まらない」。既定値のない値なしの欄は従来どおり null と等しい (`y != null` は偽)。
- R13: `translate("constructor")` などが継承した関数を返し、引数つきで例外。→ 自分の鍵だけ引く (`Object.hasOwn`)。
- R14 (疑い): 2 つのフォームで要素 ID が重なる。→ 確かめて本当だった (16 個中 8 種)。`renderUiForm` に `idPrefix` を足し、既定はフォームごとに番号の違う `rstats-ui-<n>-`。
- 文書: README (en, ja) の「できること」、手引き (en, ja) の 3 節 (`unknown-control`・空にした欄・受ける値・必須の options)、4 節 (ベクトルと行列の文字の入力・`idPrefix`)、5 節 (欠けた値の大小比較・`-0`・`length`・引用符・fitClass)。`npm run test:browser` にレンダラーの試験を足した。
- rStats.js 側のコミット (dev/ui-meta、手元だけ): cd88620f8 (抜き出し)、d4f2c20e1 (診断の 2 つの code をスキーマに。最初の作り直しはスキーマ検査で止まった)。`npm run metadata -- --ref d4f2c20e1` で作り直し (src は v1.45.0 と同じ。`--ref v1.44.7 --tag v1.45.0` では「refused」で止まることも確かめた)。manifest は `/tmp/manifest-d4f2c20e.json`。`test/fixtures/calls.json` は作り直していない (抜き出しの変更は呼び出しの記録に関係しない)。
- 確かめ: 型検査、vitest 13 ファイル 139 件 (Node 24.19.0 と Node 22)、ブラウザー 45 件 (サンプル 32 + レンダラー 13)。全メタデータの確かめ (1036 overload が解決・評価・初期値から組み立て、省略できる欄をすべて空にしても `required` 以外のエラーなし) は vitest の 1 件。レビューの道具 (dist を作り直して) も流し直した: R1〜R13 の再現はすべて期待どおり。

残したこと

- cond.mjs の 6 件 (数の欄に配列 `[]`・`Float64Array` を入れた大小比較) は例外のまま。決定 R1 で「欠けた値」は `undefined`・`null`・`""` だけ、型の違う値は誤り。数の欄の部品が配列を出すことはない。
- vm.mjs の `buildFunctionArguments(d, { x: "1, 2, 3" })` は `type` のまま (決定 R2 でレンダラーが読む。アプリの部品は配列を渡す)。
- prop.mjs の往復の違い 1 件 (cohenES sig-02: `test` を省いて組み立てた `[undefined, {}]` が、フォームの値に戻すと既定値 `"p"` を持ち `["p", {}]`)。R4 で `{}` が通るようになって見えたもの。`test` は必須だが既定値 `"p"` があり、`undefined` と `"p"` は同じ呼び出し。直していない。
- quantile sig-01 の `probs` の説明は契約のヒントのまま ("defaults to minimum, quartiles, median, and maximum")。スカラーの overload には合わない文だが、ヒントの文は関数全体に 1 つで、今回は部品と既定値だけ直した。

## 2026-12-16 — main のセッション: 公開の準備

- release.yml (0.1.1 から、npm の trusted publishing で stage → 承認) と CHANGELOG 0.1.0 を足した (d620be0)。0.1.0 は手で公開する。
- rStats.js の dev/ui-meta に scaffold の作り直し (既定値の読み違いの修正が仕様 34 件に反映) と README の行を足し 100fc15e3 に。
  そのコミットからメタデータと言語ファイルを作り直した: 中身の差 0 (ヘッダーの ref・commit だけ)。

## 2026-12-16 — 0.1.1 の準備 (公開中のサンプルの確認で見つかった 4 件)

公開中のサンプル (en・ja・de、13 個のボタン全部) の確認で見つかった 4 件を直した。

1. 最初のクリックで失敗する 3 つのフォーム (平均値・2 群比較・NLS の要約。どれも空で始まっていた)。→ どのフォームも例の値で始め、最初のクリックで動くようにした。平均値は 6 個の数、2 群比較は `outcome ~ group` と例のデータセット (ピッカーの選択肢と同じ object なので選ばれて見える)。当てはめ結果を受けるフォーム (emmeans・lmerAnova・glmerAnova・nlsAnova・nlsSummary・princompPredict) のために、読み込み時に lmer 2 つ・glmer 2 つ・nls 2 つ (簡単なモデルと入れ子のモデル)・princomp 1 つを当てはめて登録し、選んでおく (当てはめのボタンはさらに登録する)。出力の最初の文は「例の当てはめを選んであります」の形に直した (en・ja)。
2. 入力エラーがどの言語でも英語 (`x: A value is required for x.`)。→ ライブラリで訳せるようにした。`UiInputError` は `code`・`path`・英語の `message` をそのまま持ち、`messageId`・`params` (`label`・`path`・`interval`)・`labelMessageId` (欄の labelMessageId か createUiControlMessageId) を足した (互換のため省略可能)。`formatUiInputError(error, translator?)` は、表示名を translator で訳し (なければ定義の表示名、それもなければ path)、文を translator → パッケージの英語 → `message` の順に探す。DOM レンダラーに `errors` を足した (欄の下に `small.rstats-ui-error`、入力に `aria-invalid`。どの欄でもないものはフォームの先頭の `div.rstats-ui-errors`)。
   - src/ を全部見て、出るエラーは 9 種: required、type (型の不一致、rest 引数が配列でない)、choice、range (範囲、範囲のある整数、整数だけ)、unknown-control (欄にない鍵、`__proto__` などの予約名)。型にある `shape` はどこからも出ない (予約と文書に書いた)。条件式は例外で、UiInputError にはならない。レンダラー自身の入力の文 (`ui.input.invalid` など) は前から 8 言語にある。
   - 範囲は区間の記法 (`[0, 1]`・`(0, ∞)`・`(−∞, 1)`) で、言語によらない。
   - 文は `locales/<言語>/renderer.json` (ID `ui.error.*`)。en・ja は `scripts/build-metadata.mjs` の RENDERER_MESSAGES と en・ja のファイルに、他の 6 言語は私が訳して `translations/<言語>.json` に入れ、`translate-locales.mjs --apply-only` で作り直した (API は呼んでいない)。各言語 12,456 → 12,465 件。index.json ではこの 6 言語の 54 件も「memory から」(機械翻訳) に数えられる。ja は欄の名前を「」で囲む (語の後の助詞が自然になる)。ko は助詞を避けて「'{label}' 항목」の形。
3. チェックボックス (「欠測値を除く」など) が行の中央に置かれていた (サンプルの CSS の `width: 100%` が当たっていた)。→ サンプルの CSS で `:has(> input[type="checkbox"])` の欄を 2 列にし、チェックボックスを左端、表示名をその右、説明を下に。レンダラーは変えていない。1280 px と 360 px で、チェックボックスの左端が他の欄の入力と揃い、表示名が同じ行にあることを試験で確かめた (CSS を外すと落ちることも確かめた)。
4. 結果が JSON のまま。→ rStats.js の `toBlocks` と `resolveText` (`@numero-uno-jpn/rstats/format`、jsDelivr から) で表にした。ja は `localeJa()`、他の言語は英語 (サンプルの他の文と同じ)。見出しと行は段落、fields と table は `<table>` (幅が足りなければ横に動く枠の中)、list は `<ul>`、プログラマー向けの注は出さない。平均値は 1 行の表 (format で数を整える)。nlsSummary は係数の行列を toBlocks が名前だけ並べるので、行列から表を組んだ。emmeans は emmSummary (信頼区間つき)。全体の JSON は `<details>` に (型付き配列は配列に)。出力の要素は `<output>` から `div.result` に (表と details を入れるため)。
   - 1 回の実行の入力エラーは、欄の下 (レンダラーの `errors`) と出力に、ページの言語と欄の表示名で出す。

試験

- `test/errors.test.ts` (18 件): 9 個の ID と code・path・params・labelMessageId、ドイツ語の translator で訳した表示名、英語への戻り (translator なし・文のない言語・ko の表示名だけ)、messageId のないエラー、本物のメタデータ (mean) の日本語、全 8 言語に文があり placeholder が英語と同じ、src の英語と en の renderer.json と build-metadata.mjs が同じ。
- `test/renderer.browser.mjs` に 2 件 (欄の下の日本語の文と aria-invalid、欄でないエラーは先頭)。
- `test/sample-first-click.browser.mjs` (新規、test:browser に入れた): en・ja・de で、新しいページで 13 個のボタンを 1 回ずつ、ページの順と逆の順 (当てはめを受けるフォームが先) で押し、どの結果にも表があり、エラーの文もページのエラーもないこと。en・ja では 2 群比較のデータを外して実行し、欄と出力に「「<表示名>」を指定してください。」(en は「<label> is required.」) が出ること。`BASE_URL` で手元のサーバー (jsDelivr から rStats.js)、`SCREENSHOTS` で画面写真。
- サンプルの経路づけ (site/ と node_modules の rStats.js) を `test/helpers/sample-routes.mjs` に出し、`ui-generated-app.browser.mjs` もそれを使う。その試験は結果の JSON を `<pre>` から読むように、最初の文の変更に合わせて直した。
- 確かめ: 型検査、vitest 14 ファイル 157 件 (Node 24.19.0 と Node 22.24.0)、ブラウザー 61 件 (サンプル 32 + レンダラー 15 + 最初のクリック 14)、`npm pack --dry-run` (185 ファイル、2.0 MB)。127.0.0.1:8767 で site/ を出し (`/usr/bin/python3 -m http.server`)、rStats.js は jsDelivr から、en・ja・de で最初のクリックの試験 14 件すべて通過。画面写真は `/Users/umetaninaoyuki/.claude/jobs/e76da9c2/tmp/b/011/` (en・ja の 1280 px と 360 px のページ全体、平均値のフォーム)。

版と文書

- package.json (と package-lock.json の自分の版) を 0.1.1 に。CHANGELOG 0.1.1 (Fixed・Changed)。README (en, ja) に入力エラーの項と例、手引き (en, ja) の 3 節 (エラーの文と表)・4 節 (`errors`)・7 節 (renderer.json にエラーの文、件数 12,465)、版の表記を 0.1.1 に。サンプルの README に例の値・表・エラーの段落。

残したこと

- CHANGELOG の 0.1.0 の見出しは「Unreleased」のまま (npm では 2026-12-15 19:56 UTC に公開済み。触っていない)。
- 他の 6 言語のサンプルの画面の文と結果の表の語は英語のまま (依頼どおり)。rStats.js の `/locales` には de などの format の辞書があるので、使えば表の語も訳せる。
- 例の当てはめは読み込み時に 7 回の当てはめをする (手元では数十 ms)。

## 2026-12-16 — 公開中のサンプルの日本語の残り (ユーザーの依頼)

- モデルの比較の `options.names` を英語の固定から sampleText (言語に合わせる) に。NLS の要約の係数の表の列名 (Estimate・Std. Error・t value・
  z value) を rStats.js の format の辞書の語 (label estimate・stdError、term "t value"・"z value") に。日本語で「推定値 標準誤差 t 値」。
- 比較の表の 1 行目の NaN (lmerAnova・glmerAnova) と NA (nlsAnova) は rStats.js の /format の表示 (R の print.anova は空欄) → rStats.js 1.45.1 で直す。
- 試験: typecheck、ブラウザ 61 件、手元の配信で日本語の全ボタン (ページのエラー 0)。サンプルだけの変更なので npm の版は上げない (Pages だけ)。
- W6-8: `test` を省略した呼び出しと既定値 `"p"` を明示した呼び出しは同一のため、コード変更なしで終了 (ユーザー判断)。
