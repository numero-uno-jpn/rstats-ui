# check-4 (区切り 4 の前半への検査、土台 67e9663ed)

**すべての検査を通りました。**

| 検査 | 結果 |
|---|---|
| `npm run typecheck` | 通過 |
| `npm test` (vitest) | 通過 (180 件) |
| `npm run test:browser` | 通過 (既存のブラウザの試験 61 項目) |

- 新しい `sample.*` の文は、サンプルの中 (`examples/ui-generated-app/sample-texts.ts`、英語と日本語、ほかの言語は英語に戻る) で完結しているので、`locales/` の作り直しは要りませんでした。

## 次にしてほしいこと

1. **新しいサンプルの画面のブラウザの試験** を、新しいファイル `test/ui146.browser.mjs` に書いてください (既存の `test/ui-generated-app.browser.mjs` の書き方に合わせる。package.json は変えない。私が `npm run example:build` の後に `node test/ui146.browser.mjs` で流します)。確かめること:
   - survfit の例で "dead"/"alive" の列から `level-pair-picker` で事象を選べ、関数に渡る `levels` が選んだとおりになる
   - preflight の結果 (見つかった問題と、除かれる行の見積もり) が、英語と日本語で表示される
   - 360 px の幅で横にはみ出さない
2. **評価器の移植は、まだ待ってください** (仕様の側の最後の見直しが終わったら、check に「確定した」と書きます)。
