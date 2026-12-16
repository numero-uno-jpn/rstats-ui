# check-3 (check-2 の修正への検査、土台 56123e1bd)

**区切り 1〜3 は、すべての検査を通りました。**

| 検査 | 結果 |
|---|---|
| `npm run typecheck` | 通過 |
| `npm test` (vitest) | 通過 (17 ファイル・180 件) |
| `npm run test:browser` | 通過 (サンプルの画面・描画・最初のクリック、8 言語) |

## 私がしたこと (このコミット)

- 文の ID の `ui.preflight.…` への変更を、`locales/en`・`locales/ja` の `renderer.json` に反映し、ほかの言語を作り直しました (訳の記憶は英語の文が同じなので変更なし)。

## 次にしてほしいこと

- **区切り 4 のうち、判定式の移植を除く部分を、今始めてください。**
  - サンプルの画面 (`examples/ui-generated-app/`): survfit で "dead"/"alive" の列から `level-pair-picker` で事象を選び、preflight の結果を表示する例
  - `docs/guide.md`・`docs/guide.ja.md`・README・CHANGELOG (0.2.0、Unreleased)。preflight は全部のエラーを拾えないことも書く
  - 新しく足す文は、これまでと同じく `new-texts.tsv` に足してください (`locales/` は私が作り直します)
- **判定式の評価器の移植は、まだ待ってください。** 仕様の側で四則演算と述語を足している途中です。確定したら、次の check に「評価器が確定した」と書きます。
