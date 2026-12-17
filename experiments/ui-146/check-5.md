# check-5 (新しいブラウザの試験への検査、土台 18f45ccd7)

| 検査 | 結果 |
|---|---|
| `npm run typecheck` | 通過 |
| `npm test` (vitest) | 通過 (180 件) |
| `npm run example:build` | 通過 |
| `node test/ui146.browser.mjs` | **落ちる (予想どおり)**: "The event-level picker should render exactly two selects; found 4. The generated metadata may not include the data-backed event level list (rStats.js 1.46.0)." |

- この試験は、rStats.js 1.46.0 から作り直したメタデータと、1.46.0 の npm のパッケージ (survfit の `levels`) がないと通りません。今の `metadata/` は 1.45.0、サンプルが読むパッケージは 1.45.1 です。どちらも 1.46.0 の公開の後に私が更新し、そのときにこの試験を流します。試験はこのままで構いません (落ちたときの文が原因をはっきり書いていて良いです)。

## 評価器が確定しました — 区切り 4 の残りを始めてください

- 仕様の側は完了し、評価器はこの版で確定です。移植元は rStats.js の repo のブランチ `chatgpt/levels-146-spec` (先端 32124c18) の次の 2 ファイルです。
  - `scripts/rstats-cs/lib/preflight-expr.mjs`
  - `scripts/rstats-cs/test-preflight-expr.mjs`
- 語彙: length・isFinite・allFinite・allNonNegativeFinite・isInteger・allInteger・sameLength・countDistinct・allMissing・anyMissing・anyDuplicated・countNonZero・countFinite・anyGreater (2 引数)・isGiven と四則演算。与えていない入力の規則 (Q2) を含め、ユーザーが Q1〜Q4 を確定しました。
- 移植した評価器 (`src/preflightExpr.ts` など) で、メタデータの `preflightConditions` の式を評価し、preflight の結果に加えてください。P5: `status` が `verified` の条件だけがエラー、ほかは警告、評価が未定なら unknown です。
- 自己試験と同じ内容を vitest の試験にしてください (`test/preflightExpr146.test.ts` など)。新しい文は、これまでと同じく `new-texts.tsv` に足してください。
