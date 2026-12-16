# rstats-ui 0.2.0 独立コードレビュー

- 対象ブランチ: `chatgpt/ui-146-review`
- レビュー対象 HEAD: `c414c2839377484c4cde97f989dfa290b4a319e3`
- 比較対象: `experiments/ui-146/review.diff`（0.1.1 の `main` `48e2992` から対象 HEAD までの `src/` 差分）
- 方法: ソースと設計文書の静的読解。コード変更・実行試験は行っていない。

## 所見

### R1 — high — 型の異なる levels 値を同一視している

- **場所:** `src/levels.ts:2-6, 12-18, 21-25, 32-42`
- **要約:** `levelValueKey` が型タグを付けず文字列化するため、数値・文字列・論理値の異なる水準を重複として潰し、誤った値を受理する。
- **再現:**
  ```ts
  distinctLevelValues([1, "1", true, "TRUE"])
  // 実際: [1, true]（"1" と "TRUE" が消える）

  defaultBinaryLevels(["0", "1"])
  // 実際: ["0", "1"]（文字列なのに 0/1 の既定値になる）

  validateLevelListValue(
    { count: 2, meaning: "binary" },
    ["1", "2"],
    [1, 2]
  )
  // 実際: undefined（文字列値が数値候補と一致した扱い）
  ```
- **期待と、起きると考える結果:** 水準値の同一性は型を含めて判定し、数値 `1` と文字列 `"1"`、論理値 `true` と文字列 `"TRUE"` は別値として保持すべき。現状は候補が消失し、誤った levels が検証を通過する。また `toPrecision(15)` による数値キーの丸めも、異なる Number 値を同一視し得る。
- **確かさ:** 確実。

### R2 — high — verified 条件の certainty を無視して blocking error にする

- **場所:** `src/preflight.ts:279-301`（特に 290-292 行）
- **要約:** `status === "verified"` だけで error にしており、`certainty: "estimated"` の条件も実行停止相当になる。
- **再現:** `definition.preflightConditions` に次を含め、`values = { x: 1 }` とする。
  ```ts
  {
    when: "estimated condition",
    overloads: ["target-overload"],
    expression: "x < 2",
    requires: ["x"],
    status: "verified",
    certainty: "estimated"
  }
  ```
- **期待と、起きると考える結果:** 設計書は verified かつ deterministic な条件だけを blocking error とし、推定的な条件は warning / unknown に留める方針。現状は上記条件を severity=`error` として返すため、確定していない条件で利用者の実行を止め得る。`UiPreflightConditionMetadata` に certainty が定義されているのに、判定に使われていない。
- **確かさ:** 確実。

### R3 — medium — isGiven が unreadable sentinel を「与えられた」と判定する

- **場所:** `src/preflightExpr.ts:133-135`
- **要約:** `isGiven` の特別処理が `PREFLIGHT_UNKNOWN` を検査せず、読み取り不能な値を given と誤判定する。
- **再現:**
  ```ts
  evaluatePreflightExpression("isGiven(x)", {
    x: PREFLIGHT_UNKNOWN
  })
  // 実際: true
  ```
- **期待と、起きると考える結果:** 値が `PREFLIGHT_UNKNOWN` なら未定義ではなく「アプリが値を読めない」状態なので、結果は `undefined`（unknown）であるべき。現在は `true` となり、isGiven を含む条件が誤って成立し得る。移植元の `scripts/rstats-cs/lib/preflight-expr.mjs` にも同じ分岐があり、移植差分ではないが、今回の要件「未定はアプリが値を読めないときだけ」と食い違う。移植元の自己試験は sentinel を通常の述語で検査しているが、`isGiven` との組合せは検査していない。
- **確かさ:** 確実。

### R4 — medium — binary picker が作れる値を validator が拒否する場合がある

- **場所:** `src/levels.ts:39-43`、`src/domRenderer.ts:242-262`
- **要約:** 候補が 3 水準以上ある場合、binary picker はその中から 2 値を選べる一方、validator は候補全件を選ばない限り invalid とする。
- **再現:** `meaning: "binary"`, `count: 2`、候補 `["A", "B", "C"]` で、UI から `["A", "B"]` を選ぶ。
- **期待と、起きると考える結果:** picker の変更処理は 2 値を保存するが、`validateLevelListValue` は 42 行目の条件により `"unlisted"` を返す。binary の意味が「候補から 2 値を選ぶ」なら validator が誤り。「入力全体が厳密に 2 水準でなければならない」なら picker 側で選択不能・理由表示にすべきで、現状は UI 操作で検証エラーを作れる。
- **確かさ:** たぶん（binary の契約意味の解釈に依存するが、UI と validator の挙動の不整合は確実）。

### R5 — medium — preflight が列データを複数回読み、全列を複製する

- **場所:** `src/preflight.ts:225-239, 265-277, 305-309`
- **要約:** role 推定、condition 評価用データ構築、data-usage 見積もりが列を別々に読み、condition があると全列を `Array.from` で複製する。
- **再現:** adapter に多数・大容量の列を持たせ、semanticRole / acceptedScales のある選択列と `preflightConditions` を持つ definition で `preflightUiFunction` を呼ぶ。選択列は role 判定で読み、条件データ構築でも読み、data-usage でも再読される。条件データ構築は条件が参照する列に限定せず全列を読む。
- **期待と、起きると考える結果:** 設計書は 1 回の全データ走査を基本に、同じ列の値を呼び出し中にキャッシュする方針。現状は adapter の実装次第で I/O・計算量が増え、全列の配列コピーによりピークメモリも増える。大規模データでは UI 停止やメモリ圧迫につながり得る。
- **確かさ:** 確実。

### R6 — low — 空文字を欠測として候補から黙って除外する

- **場所:** `src/levels.ts:2-3, 9-18`、`src/columnScales.ts:7-10, 24-27`
- **要約:** 空文字 `""` を `null` / `undefined` と同じ扱いにし、levels 候補と尺度推定の観測値から除外する。
- **再現:**
  ```ts
  distinctLevelValues(["", "A"])
  // 実際: ["A"]
  ```
- **期待と、起きると考える結果:** 空文字をデータ上の有効なカテゴリとして扱う契約では、候補が欠落し、空文字を含む levels は検証不能になる。空文字を欠測扱いにする設計なら動作は一貫しているが、今回の設計・レビュー項目では欠測値と空文字を区別して確認することになっているため、契約上どちらなのかを明文化し、少なくとも黙って同一視しない方がよい。
- **確かさ:** 疑い（空文字を欠測と定義するかが契約で明確でない）。

## 依頼項目ごとの確認

1. **評価器の移植:** 演算子優先順位、単項 `not` / 負号、算術、0 除算、非数値、述語の引数数、配列・typed array の扱い、prototype 系パス拒否を移植元と照合した。移植元と TypeScript 版の間に、これらの実装差は見つからなかった。R3 は移植差ではなく、移植元にもある sentinel と `isGiven` の意味上の問題。
2. **levels:** R1、R4、R6 を確認。
3. **preflight:** R2、R3、R5 を確認。入力エラーの再利用、unknown の扱い、warning 非表示時も `ok` が全 findings を基に計算される点は意図どおり。
4. **列の尺度推定と絞り込み:** すべて欠測の列は unknown となり候補から除外されない。低・中確度の不一致も incompatible にせず unknown とする実装を確認した。一方、数値の distinct が厳密に `[0, 1]` の場合だけ high certainty の `binary/count` とする規則は、数値コードが nominal の意味を持つケースを値だけでは区別できない。acceptedScales が nominal の control では、その列を incompatible と判定し得る（`src/columnScales.ts:65-72, 106-120`）。尺度が値だけで確定できないデータを扱う場合は、certainty を下げるか、nominal も候補に残す必要がある。確度は medium。
5. **安全:** 差分内の DOM 表示は `textContent` / `value` / DOM node の組み立てを使用し、`innerHTML` 等の HTML 解釈 sink は見つからなかった。評価器は固定関数 allowlist と path の予約名拒否を持ち、`eval` / `Function` / 任意関数呼び出し経路は見つからなかった。追加処理が入力の配列・オブジェクトを直接変更する箇所も見つからなかった。
6. **型と互換:** `resolveUiDefinition` / `buildFunctionArguments` / `invokeUiFunction` / `formatUiInputError` / `renderUiForm` の差分を確認。追加 metadata がない従来定義では、新しい levels 検証ループは実行されず、既存 API の明白な後方互換性破壊は見つからなかった。`UiInputError.code` への `levels` 追加など、型の拡張はある。
7. **そのほか:** R5 の走査・メモリ負荷以外に、呼び出しをまたいで状態が残る明白な箇所は見つからなかった。評価器の AST と preflight の局所データは呼び出し内で生成される。DOM renderer の form ID counter は既存のフォーム一意化用途であり、新規のデータ状態保持とは見なさなかった。

## クリーンルーム確認

レビューでは、公開ヘルプ・論文の検索や R / R パッケージ / GPL ソースの閲覧・引用・記憶からの再現を行っていない。参照したのは、指定された rstats-ui のブランチ内の指示書・差分・ソース、および指定された rStats.js リポジトリ内の設計文書・評価器・自己試験だけである。ウェブ検索は行っていない。R の関数本体・パッケージ実装・GPL ソースは参照していない。
