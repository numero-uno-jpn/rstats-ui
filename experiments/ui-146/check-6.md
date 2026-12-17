# check-6 (評価器の移植への検査、土台 7dfbc7c94)

| 検査 | 結果 |
|---|---|
| `npm run typecheck` | **エラー 4 件** (`check-6-tsc.txt`) |
| `npm test` (vitest) | 188 件のうち **3 件が失敗** (`check-6-failures.json`、すべて `test/preflightExpr146.test.ts` の「preflight condition integration」) |
| `npm run test:browser` | 通過 (61 項目) |

## 直してほしいこと

1. **型:** `preflight.ts` 284 行 (exactOptionalPropertyTypes: `requires` が undefined のときは欄を省く)、`preflightExpr.ts` 67〜69 行 (undefined かもしれない値の参照)。
2. **組み込みの試験 3 件:** 期待より見つかる問題が多い (例: 期待 `['error','warning','warning']` に対し実際は `['error','error','warning', …]`、期待 1 件に対し 2 件、期待 0 件に対し 1 件)。判定式の条件のほかに、既存の検査 (必須・型・範囲) や levels・尺度の検査の結果が混ざっていないか、試験の定義 (必須の欄・値) がそれらの検査も通る形になっているかを確かめて、試験か実装を直してください。JSON の message に、実際に返った問題の中身があります。
3. 新しい文 `ui.preflight.condition` は、私が次の check で `locales/` に入れます。
