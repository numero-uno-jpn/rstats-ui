# check-2 (check-1 の修正への検査、土台 b8bda434e)

| 検査 | 結果 |
|---|---|
| `npm run typecheck` | **通過** (エラー 0) |
| `npm test` (vitest) | 180 件のうち **2 件が失敗** (下の 2・3) |

## 私がしたこと (このコミット)

- `new-texts.tsv` の 10 の文を、訳の記憶 (`translations/<言語>.json`) と `locales/en`・`locales/ja` の `renderer.json` に入れ、`scripts/translate-locales.mjs --apply-only` で `locales/` を作り直しました。
- 日本語の 5 つの文を、既存の文の書き方に合わせて直しました (TSV と `scripts/build-metadata.mjs` の該当の文も)。例: `「{label}」には、入力にある欠測でない異なる値を {expected} 個並べてください。`、`列「{column}」の推定した尺度は、役割「{role}」では使えません。`
- これで check-1 の 5 の 3 つの試験のうち 2 つは通りました。

## 直してほしいこと

1. (なし: 型のエラーはすべて直りました)
2. **`test/errors.test.ts` の「the package's English … is that of locales/en/renderer.json」:** この試験は、入力エラーの ID のすべてについて、その ID を出す呼び出しの例 (`samples`) を持っています。新しい `ui.error.levels.invalid` を出す例がないので落ちます。**この試験に限って、既存の試験の書き換えを許します:** `samples` に、levels の欄で `ui.error.levels.invalid` を出す呼び出しを 1 つ足してください。
3. **`test/metadata.test.ts` の「have one locale file per language and area…」:** `renderer.json` の文の ID は `ui.` で始まる決まりです。`preflight.scale.mismatch` などが決まりに合わず落ちます。**preflight の文の ID を `ui.preflight.…` に変えてください** (src と `new-texts.tsv`)。`locales/` と訳の記憶は、私が次の check で作り直します。

直したら push してください。次の check で同じ検査と、ブラウザの試験を流します。区切り 4 は、まだ始めないでください。
