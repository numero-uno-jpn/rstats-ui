// splitUiInlineCode: the inline code of the help texts (backticks) as segments, for renderers that show code as code.
import { describe, expect, it } from "vitest";
import { splitUiInlineCode } from "../src/index.js";
import { uiPlainText } from "../src/text.js";

describe("splitUiInlineCode", () => {
  it("splits plain text and inline code, without the backticks", () => {
    expect(splitUiInlineCode("Result returned by `lm`.")).toEqual([
      { text: "Result returned by ", code: false },
      { text: "lm", code: true },
      { text: ".", code: false },
    ]);
    expect(splitUiInlineCode('`"weibull"` or `"lognormal"`')).toEqual([
      { text: '"weibull"', code: true },
      { text: " or ", code: false },
      { text: '"lognormal"', code: true },
    ]);
  });

  it("keeps text without code as one segment, and the empty text as none", () => {
    expect(splitUiInlineCode("Remove missing values")).toEqual([{ text: "Remove missing values", code: false }]);
    expect(splitUiInlineCode("")).toEqual([]);
  });

  it("leaves an unpaired backtick, an empty pair and a run of backticks as plain text", () => {
    expect(splitUiInlineCode("a ` b")).toEqual([{ text: "a ` b", code: false }]);
    expect(splitUiInlineCode("a `` b `c`")).toEqual([{ text: "a `` b ", code: false }, { text: "c", code: true }]);
    expect(splitUiInlineCode("`x` and ` y")).toEqual([{ text: "x", code: true }, { text: " and ` y", code: false }]);
  });

  it("keeps placeholders, other languages and a line break inside code", () => {
    expect(splitUiInlineCode("{widget} の `NaN` は除きます。")).toEqual([
      { text: "{widget} の ", code: false },
      { text: "NaN", code: true },
      { text: " は除きます。", code: false },
    ]);
    expect(splitUiInlineCode("`[0.9,\n0.99]`")).toEqual([{ text: "[0.9,\n0.99]", code: true }]);
  });

  it("gives the plain text of an attribute without the marks", () => {
    expect(uiPlainText("See `BetaregOptions`; a ` stays.")).toBe("See BetaregOptions; a ` stays.");
  });
});
