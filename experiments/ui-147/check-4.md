# check-4 (土台 25f8ffa)

Claude がこのブランチの先端で流した検査の結果です (rStats.js の experiments/w147/tools/check-ui-branch.sh)。

| 検査 | 結果 |
|---|---|
| `npm run typecheck` | エラー 2 件 (`check-4-typecheck.txt`) |
| 試験 (vitest) | 196 件のうち失敗 1 件 (`check-4-failures.json`) |
| ブラウザの試験 | passed |

失敗があれば、それぞれのファイルを読んで直し、push してください。
