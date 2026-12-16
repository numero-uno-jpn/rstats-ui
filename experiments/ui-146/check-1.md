# check-1 (区切り 1〜3 への検査、土台 396c472ab)

区切り 1〜3 をまとめて確かめました。細かい内容は同じフォルダの 2 つのファイルにあります。

- `check-1-tsc.txt`: `npm run typecheck` のエラー 11 件
- `check-1-failures.json`: 落ちた試験 4 件 (試験の名前と、期待と実際の値)

| 検査 | 結果 |
|---|---|
| `npm run typecheck` | **エラー 11 件** |
| `npm test` (vitest) | 180 件のうち **4 件が失敗** |
| `npm run test:browser` | まだ流していません (型のエラーが直ってから) |

## 直してほしいこと

1. **`levelLists` が型にない:** `UiControlMetadata` に `levelLists` がないのに、`arguments.ts`・`domRenderer.ts`・試験が使っています (TS2339)。`src/types.ts` に足すか、すでに足した別の名前に合わせてください。
2. **`DataUsageEstimateDrop` が定義されていない** (`preflight.ts` 93 行)。
3. **exactOptionalPropertyTypes** (`preflight.ts` 170 行): 任意の欄 `labelMessageId` に `undefined` を入れています。値がないときは欄そのものを省いてください。
4. **試験の誤り:** `test/preflight-ui146.test.ts` 72 行の `finding` が定義されていません。
5. **入力エラーの文を足した後の、3 つの既存の試験** (`test/errors.test.ts`)
   - 新しい入力エラー (`ui.error.levels.invalid` など) の文は、次の 3 か所にそろっている必要があります。
     - `src/errors.ts`
     - `scripts/build-metadata.mjs` の文の表 (250 行あたり、英語と日本語の組)
     - 生成物の `locales/<言語>/renderer.json`
   - **`scripts/build-metadata.mjs` の、この入力エラーの文の表に限って、書き込みを許します** (英語と日本語の組を足す)。ほかの所は変えないでください。
   - `locales/` は生成物なので、あなたは書きません。代わりに、新しく足したすべての文 (入力エラー・preflight の文と直し方・限界の説明) について、英語以外の 7 言語の訳を TSV で `experiments/ui-146/new-texts.tsv` に書いてください (列は message ID・en・ja・zh-Hans・ko・es・de・fr・pt-BR)。私が訳の記憶に入れて、`locales/` を作り直します。それまで、この 3 つの試験は落ちたままで構いません。

直したら push してください。次の check で同じ検査と、ブラウザの試験を流します。区切り 4 (判定式の移植) は、まだ始めないでください (評価器は仕様の側で、四則演算を足している途中です)。
