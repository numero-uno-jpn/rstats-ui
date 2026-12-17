# check-7 (check-6 の修正への検査、土台 9f31d8f11) — rstats-ui 0.2.0 の実装の完了

| 検査 | 結果 |
|---|---|
| `npm run typecheck` | 通過 |
| `npm test` (vitest) | 通過 (188 件) |
| `npm run test:browser` | 通過 |
| `node test/ui146.browser.mjs` | rStats.js 1.46.0 の公開の後に流す (check-5) |

## 私がしたこと (このコミット)

- 新しい文 `ui.preflight.condition` を `locales/` と訳の記憶に入れ、作り直しました。日本語は既存の文に合わせて「仕様の条件から、この入力は受け付けられない可能性があります: {condition}」にしました。

## 完了

区切り 1〜4 を完了とします。公開の手順 (rStats.js 1.46.0 の公開 → `metadata/`・`locales/` の作り直し → 依存の版を上げる → `test/ui146.browser.mjs` → 0.2.0 の公開) は、私が進めます。お疲れさまでした。
