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
EOF
echo written  - 3 回目の前に、ブランチ dev/ui-meta の HEAD (ac8977da) から `scripts/build-metadata.mjs --calls-fuzz` で作り直した (約 17 分、うち fuzz の記録 935 秒)。メタデータ 2965 kB (17 分野、index 150 kB、最大 tests 1057 kB)、locales en 1715 kB / ja 1793 kB。一時 worktree は消えた。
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
