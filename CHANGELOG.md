# Changelog

All notable changes to this project are documented in this file.

## 0.6.1 - 2026-12-25

For rStats.js 1.49.2 (`@numero-uno-jpn/rstats` ^1.49.2).

### Fixed

- `options.kernel` of `smoothRoc` has its seven kernels as `choices` (left out of 0.6.0).

## 0.6.0 - 2026-12-24

For rStats.js 1.49.2 (`@numero-uno-jpn/rstats` ^1.49.2).

### Added

- Metadata of the 942 functions generated from rStats.js 1.49.2. New: `naKalman`, `powerTransform` and `yjPower`.
- `choicesOpen` on the 216 controls whose function takes the named values of `choices` and others too.
- `valueKind` (`"numbers"`, `"number-or-numbers"`) on the controls that hold lists of numbers.
- `indexOf` on the controls whose numbers are rows or columns of another argument (`partialR`, `loess`, `ca`, `mjca`),
  with the number of the first one (0 or 1).
- `solvedFor` on the 22 functions of which exactly one argument is left empty and computed, with how to pass the empty one.
- `shorthand`: `argumentsToFormValues` reads `pAdjust(p, "BH")` into `options.method`.

### Changed

- The options of 70 functions (51 of them distribution functions) and of `pAdjust` were one control; each option now has
  its own, and `options` is a `group`.
- Lists of numbers that were an `array-input` or a `union-input` are a `numeric-vector-input`.
- The DOM renderer: open choices are suggested in a text input; a `union-input` of `"number-or-numbers"` takes `0, 5, 10`
  as a list; text that is not numbers in a `numeric-vector-input` is an input error (it was passed as NaN; write `NaN` or
  `NA` for a missing value), and an optional one that is cleared is not passed (it was `[]`).
- Clearer labels, in the eight languages: `y` of `wilcoxTest`, `rest` of `clmAnova`, `x` of `propTest`, `n` of `pwrTTest`
  and `beta` of 13 sample-size functions; in Japanese also `fit` of `netrank`.

### Fixed

- A value below an argument that is one control (`options.rate` where `options` had no fields) was dropped without an
  error; it is an `unknown-control` error now.

## 0.5.0 - 2026-12-23

For rStats.js 1.49.0 (`@numero-uno-jpn/rstats` ^1.49.0).

### Changed

- The texts of the forms come from rStats.js's `spec/rstats-cs/locales`, where English and the seven translations are
  held in the same place, form and rules. The translations this repository held (`translations/`) and
  `scripts/translate-locales.mjs` are removed. The format of the locale files, the message IDs and the API are
  unchanged.
- `locales/index.json` counts every translated message, Japanese included, as machine-translated (no entry-by-entry
  review is recorded).

### Fixed

- Statistical power was translated as the exponent of a number in Chinese, Korean and German; a few other words had the
  wrong one of an English word's meanings; the Japanese labels use one wording per English label.
- The help of 284 entries, in English and the translations, began with "- ".

## 0.4.0 - 2026-12-22

For rStats.js 1.48.0 (`@numero-uno-jpn/rstats` ^1.48.0).

### Added

- Metadata of the 939 functions generated from rStats.js v1.48.0. New: `ciSe`, `ciSp`, `ciThresholds`,
  `clmConvergence`, `clmSlice`, `concordance`, `cumulRmaMh`, `leave1outRmaMh`, `lmerStep`, `lsMeans`, `ranova`,
  `rnegbin`, `simulateGlm` and `simulateLm`, and the new options of the existing functions.
- The d, p and q functions of the distributions have a second overload whose arguments and parameters are vectors
  (recycled as in R), and `cor`, `cov`, `covWt` and `cov2cor` have overloads for data frames or named matrices. The
  first overload of these distribution functions is unchanged.
- The new texts translated into the seven languages by a Claude Sonnet agent and checked by the same mechanical checks
  as before.

## 0.3.0 - 2026-12-21

For rStats.js 1.47.0 (`@numero-uno-jpn/rstats` ^1.47.0).

### Added

- Metadata of the 925 functions generated from rStats.js v1.47.0: descriptions of every result field, of the
  overloads and of the arguments and options that 1.46.0 had without one, and the warnings each function can emit;
  the new texts translated into the seven languages with anthropic/claude-haiku-5.5. Defaults stated for some cases
  only ("default X for A, else Y") or as an expression ("2^-39", "1/2") are no longer read as values, so a form no
  longer sends a wrong value for `methodTauCi` of the meta functions, `inner` and `outer` of `stl`, `add` of
  `escalc`, `rmaMh` and `rmaPeto`, or `control.tolerChol` of `coxph` and `survfitCoxph`.
- The sample passes the selected rStats.js format locale to result formatting, so warning lists can be translated by
  rStats.js 1.47.0. Warning lists have a dedicated `result-warnings` class; the original `result.warnings` strings
  remain unchanged.
- The README documents warning localization through `toBlocks`, `format` and `translateWarning`, including the
  supported UI-language to locale mapping and the English fallback for messages outside the catalog.
- Manual round-trip calls for 81 functions across the time-series, tests, regression, mixed-model, multivariate,
  emmeans, descriptive, format, IO, plotting and special-function areas, including fitted-model inputs built with
  the fixture's `$call` encoding. The round-trip test includes the additional fixture alongside the recorded calls.

### Changed

- Simplified Chinese punctuation in the locale text is normalized to half-width punctuation.
- Numeric `0` and `1` remain available as nominal-level candidates instead of being discarded by the level picker.
- The six translated locales (Simplified Chinese, Korean, Spanish, German, French and Brazilian Portuguese) have
  revised terminology and help text.
- The W6–W8 cases are treated as one call when checking the generated form's round trip.

### Fixed

- The sample recognizes both string and localized-object warning-list titles when assigning the warning-list class.
- Locale selection in the sample accepts case-insensitive BCP 47 language tags, including regional variants.

## 0.2.1 - 2026-12-17

### Fixed

- The 28 messages in zh-Hans and 33 in fr (help texts of `levels`) that 0.2.0 showed in English are translated: the
  machine translation kept changing their inline code (`"1"`), so `scripts/translate-locales.mjs` has `--mask-code`,
  which sends the code as numbered markers and puts it back before the usual checks.

## 0.2.0 - 2026-12-17

### Added

- Metadata from rStats.js 1.46.0 (923 functions): the roles and accepted scales of the data inputs (`semanticRole`,
  `acceptedScales` of a control), the roles of a formula's columns (`columnRoles`), the preflight rules of the error
  conditions (`preflightConditions`, 906 rules, 752 verified by rStats.js) and the level lists of `levels`
  (`contractArguments`); `scripts/build-metadata.mjs` keeps them.
- `levels` inputs: `level-pair-picker` (which value is the event, the case, the 1) and `level-order-picker` (the order of
  the levels) in the DOM renderer, their candidates from the input they code (`valuesFrom`), the values' types kept;
  a list that does not fit (count, duplicates, a value not among the input's) is the input error `ui.error.levels.invalid`
  (8 languages). The default pair is offered only for 0/1 and FALSE/TRUE. A level list whose keys are a formula's
  columns (`keysFrom: "data"`) is left to the application, which knows the formula (the sample shows how).
- Column scales: `inferColumnScales` suggests the scales of a data column with a certainty (the application may
  override them), and `columnCandidates` marks each column compatible, incompatible (only on high-certainty evidence)
  or unknown for a control; an unknown column stays selectable.
- Preflight checks before invocation: `preflightUiFunction` reuses form validation and checks metadata-backed
  levels, roles and scales that can be inspected through an application's read-only data adapter.
  `formatPreflightFinding` formats findings and remedies in the selected language. The preflight rules are evaluated
  by a port of rStats-CS's expression evaluator (`evaluatePreflightExpression`, no `eval`); only verified deterministic
  rules block. Values of a formula column outside its chosen levels give a warning and the estimate's `notInLevels`
  (rStats.js's formula forms leave those rows out). Each data column is read once per call.
- The sample includes a formula `survfit` workflow with a data-backed event-level pair picker and a visible preflight
  report before the survival function is called.

### Changed

- Requires `@numero-uno-jpn/rstats` 1.46.0 (peer `^1.46.0`).
- 28 messages (help texts of `levels`) in zh-Hans and 33 in fr fall back to English (their machine translation failed the checks
  of inline code).
- The guide and README document preflight's result semantics and limits: `ok` means no blocking issue was found by
  the checks that ran; `complete` distinguishes an incomplete check. Preflight cannot predict every runtime or
  statistical error and does not replace the function's own validation.

## 0.1.1 - 2026-12-16

### Fixed

- The sample: three forms failed on a first click because they started empty ("Compute a mean", "Two-group
  comparison", "Summarize the chosen NLS model"). Every form now starts with example values and runs on a first click:
  the mean's numbers, the comparison's formula (`outcome ~ group`) with the sample data set chosen, and a fitted model
  in each form that takes one (two lmer, two glmer and two nls fits and a PCA, fitted and registered when the page
  loads). The values stay editable.
- The input errors were English in every language (`x: A value is required for x.`). They can now be shown in the
  form's language with the control's translated label (`formatUiInputError`, below); the sample does so.
- The sample's check boxes ("Remove missing values") were stretched across their row and centred; they now sit at the
  start of the row, beside their label, at any width.

### Changed

- `UiInputError` keeps `code`, `path` and the English `message`, and gains `messageId`, `params` (`label`, `path`,
  `interval`) and `labelMessageId`. `formatUiInputError(error, translator?)` gives its text in the translator's
  language with the control's translated label, and English when the translator has none; `UI_INPUT_ERROR_MESSAGES`
  lists the 9 message IDs (`required`, `type` and a rest parameter's, `choice`, three of `range`, two of
  `unknown-control`). Their texts are in `locales/<locale>/renderer.json` in all eight languages (12,465 messages per
  language).
- `renderUiForm` takes `errors`: each shown under its control (`small.rstats-ui-error`, the input `aria-invalid`), or
  at the top of the form when its path is no visible control (`div.rstats-ui-errors`).
- The sample shows a result's main numbers as tables (rStats.js's `toBlocks` and `resolveText`: Japanese for `ja`,
  English for the other languages), with the whole result as JSON in a collapsed `<details>`; its outputs are
  `div.result` elements. Input errors are shown at the controls and in the output.
- `npm run test:browser` also runs `test/sample-first-click.browser.mjs`: every button of the sample clicked once on a
  fresh page, in English, Japanese and German, in the page's order and in reverse.

## 0.1.0 - 2026-12-16

The first, experimental release: settings forms for the functions of
[rStats.js](https://github.com/numero-uno-jpn/rStats.js) 1.45.0, generated from its machine-readable specification
(rStats-CS).

### Added

- Metadata of every public function of rStats.js 1.45.0 (923 functions, 1036 overloads), one file per area
  (`metadata/<area>.json`, `metadata/index.json`): controls with widgets, labels, help, defaults, choices, value
  ranges and visibility conditions (including the kind of a fitted model), and which controls need an application
  adapter (data frames, matrices, fitted models, records).
- Labels and help in eight languages (English, Japanese, Chinese (Simplified), Korean, Spanish, German, French,
  Portuguese (Brazil)), one file per language and area (`locales/<locale>/<area>.json`), with short stable message IDs
  and a fallback chain to English.
- The runtime: `listUiFunctions`, `resolveUiDefinition`, `getVisibleUiControls`, `evaluateUiCondition` (three-valued),
  `buildFunctionArguments` (a value equal to the documented default of an optional control is not passed; unknown
  keys are an error), `argumentsToFormValues`, `invokeUiFunction`, `createUiTranslator`, `splitUiInlineCode`, and a
  framework-neutral reference DOM renderer `renderUiForm` with adapters for application-specific inputs.
- A sample application (also on GitHub Pages) that loads rStats.js from jsDelivr.
