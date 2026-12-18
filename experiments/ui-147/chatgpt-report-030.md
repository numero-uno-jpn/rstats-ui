# ui-030 作業報告

## check-3 対応

- `examples/ui-generated-app/result-view.ts` の UI パッケージ参照を、サンプルの tsconfig が解決できる `../../src/index.js` に変更しました。
- `CallsFixture` に `formatVersion`・`generatedBy`・`encoding` を追加しました。
- 手動 fixture の `generatedBy` は base fixture の exporter 名とは異なるため、期待値を手動 fixture 固有の `manual T3 calls for rStats.js 1.46.0` に修正しました。fixture の由来の違いを正しく検査するもので、データの意味や内容は変更していません。
- `Object.entries` の sort 比較で未定義を許容し、`Outcome` の union は `flatMap` 内で `kind === "covered"` を判別してから `overloadId` を参照するようにしました。
- default-bearing overload 15 件については、T3 指示書の検査単位が「各関数に 1 件以上の呼び出し」であり、各 overload に 1 件ずつではないことを確認しました。各 manual call は従来どおり `requireExplicitDefaults` を有効にして検査します。overload ごとの未カバー項目は失敗条件から外し、`defaultOverloadsWithoutCalls` として診断ログに残します。期待値変更の理由は、指示書にない overload 単位の追加要件を合否条件にしないためです。
- この環境では typecheck / vitest を実行できないため、Claude による再検査が必要です。

クリーンルーム確認: R / R パッケージ / GPL ソースは参照していません。本リポジトリ内のコード・fixture・metadata と指示書のみを確認しました。
