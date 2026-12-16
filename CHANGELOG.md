# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). While the version is 0.x, a minor release may contain
breaking changes.

## 0.2.0 - Unreleased

### Added

- Preflight checks before invocation: `preflightUiFunction` reuses form validation and checks metadata-backed
  levels, roles and scales that can be inspected through an application's read-only data adapter.
  `formatPreflightFinding` formats findings and remedies in the selected language.
- The sample includes a formula `survfit` workflow with a data-backed event-level pair picker and a visible preflight
  report before the survival function is called.

### Changed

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
