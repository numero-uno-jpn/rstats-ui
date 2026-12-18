# check-3 (土台 278903a)

Claude がこのブランチの先端で流した検査の結果です (rStats.js の experiments/w147/tools/check-ui-branch.sh)。

| 検査 | 結果 |
|---|---|
| `npm run typecheck` | エラー 10 件 (`check-3-typecheck.txt`) |
| 試験 (vitest) | 196 件のうち失敗 2 件 (`check-3-failures.json`) |
| ブラウザの試験 | passed |

失敗があれば、それぞれのファイルを読んで直し、push してください。
