# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). While the version is 0.x, a minor release may contain
breaking changes.

## 0.1.0 - Unreleased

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
