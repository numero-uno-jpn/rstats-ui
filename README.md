# rstats-ui

Framework-neutral helpers that generate settings forms for the statistical functions of
[rStats.js](https://github.com/numero-uno-jpn/rStats.js) (`@numero-uno-jpn/rstats`, a TypeScript statistics library
whose results match R).

**0.4.0 is experimental.** Its metadata is generated from rStats.js 1.48.0 (every result field and overload described, the warnings each function can emit), and the sample shows the warnings of results in the chosen language. The API and the metadata format may change between 0.x versions.

[日本語](README.ja.md) · [Guide](docs/guide.md) · [Sample app](https://numero-uno-jpn.github.io/rstats-ui/)

## What it does

- **Metadata for every public function** of rStats.js 1.48.0: one entry per argument
  and option with its widget, label, help, default, choices, value range, and the condition under which it applies
  (`visibleWhen`, including the class of the fitted model). Generated from rStats.js's TypeScript declarations and its
  machine-readable specification (rStats-CS); split by area (`metadata/<area>.json`, about 3 MB in all).
- **Texts in eight languages** under short, stable message IDs (`emmeans:sig-01:options.lmerDf:label`): English and
  Japanese from rStats.js; Simplified Chinese, Korean, Spanish, German, French and Brazilian Portuguese (the languages
  and tags of rStats.js's `/locales`) machine-translated. One file per language and area
  (`locales/<locale>/<area>.json`), so an application loads only the texts of the forms it shows. The texts are
  written as a form shows them: rStats.js's TSDoc links become inline code (`{@link lm}` is `` `lm` ``), drawn as
  `<code>` by the DOM renderer and split by `splitUiInlineCode` for other frameworks; one term per concept in each
  language (docs/guide.md, section 7).
- **A small runtime**: resolve a function's form, render it in the DOM (or with your own components), turn the form
  values into the function's arguments (checking required values, choices, verified ranges and the TypeScript shapes;
  a key that matches no control is an `unknown-control` error) and back (`argumentsToFormValues`, to edit an existing
  call). A value equal to a documented default, or cleared to `undefined`, is not passed, so the call is the one a
  person would write. The DOM renderer reads vectors and matrices typed as text (one row per line) and gives each
  rendered form element IDs of its own (`idPrefix`).
- **Input errors in every language**: each error keeps its `code`, `path` and an English `message`, and carries a
  message ID and parameters, so `formatUiInputError(error, translator)` gives its text in the form's language with
  the control's translated label (English when the translator has none); the DOM renderer shows them at their
  controls (`errors`).
- **Preflight checks**: `preflightUiFunction` checks form values and the available role/scale/levels metadata before
  a function is called. A read-only data adapter lets it inspect columns; `formatPreflightFinding` localizes findings
  and remedies. Incomplete checks are reported as incomplete, not as proof that the call is valid.

The functions are rStats.js's; this package does no statistics.

## Install

```sh
npm install @numero-uno-jpn/rstats @numero-uno-jpn/rstats-ui
```

ESM only, Node.js 22 or later, or any current browser. `@numero-uno-jpn/rstats` is a peer dependency: use the version
the metadata describes (`metadata/index.json`, `rstats.version`: 1.48.0).

## Example

```ts
import { emmeans } from "@numero-uno-jpn/rstats/emmeans";
import { lmer } from "@numero-uno-jpn/rstats/mixed";
import metadata from "@numero-uno-jpn/rstats-ui/metadata/emmeans.json" with { type: "json" };
import { formatUiInputError, invokeUiFunction, renderUiForm, resolveUiDefinition } from "@numero-uno-jpn/rstats-ui";

const fit = lmer("y ~ treatment + (1 | subject)", data);
const definition = resolveUiDefinition(metadata, "emmeans", "sig-01");
let values = { ...definition.initialValues, object: fit, specs: ["treatment"] };
const context = { fitClass: "lmer" }; // which function made the fit: hides the options for other models

function render() {
  host.replaceChildren(renderUiForm(definition, {
    values,
    context,
    onChange: (path, value) => { values = { ...values, [path]: value }; render(); },
  }));
}
render();

const result = invokeUiFunction(emmeans, definition, values, context);
if (result.ok) console.log(result.value);
else console.log(result.errors.map((error) => formatUiInputError(error))); // "Means variables is required." ...
```

Fitted models, data frames, matrices and records need an adapter from the application (a picker of its own objects);
the [guide](docs/guide.md) shows how, lists the controls that need one, and covers conditions, value ranges and
language switching.

## Result warnings in the user's language (rStats.js 1.47.0+)

Pass an rStats.js format locale to `toBlocks(result, { locale })` or `format(result, { locale })` to translate the warning list. Individual warning messages can be translated with `translateWarning(message, locale)`; the original strings in `result.warnings` are not changed. Messages absent from the warning catalog are returned in English.

| UI language | rStats.js locale |
|---|---|
| en | none (`undefined`) |
| ja | `localeJa` from `/format` |
| zh-Hans | `localeZh` from `/locales` |
| ko | `localeKo` from `/locales` |
| es | `localeEs` from `/locales` |
| de | `localeDe` from `/locales` |
| fr | `localeFr` from `/locales` |
| pt-BR | `localePt` from `/locales` |

## Sample app

`examples/ui-generated-app/` builds forms for mean, tTest, lmer, glmer, emmeans, nls, princomp and varimax, with
adapters for data frames, matrices, records and fitted models, and a language selector (the eight languages). The
page is in English by default; its own texts (headings, buttons, messages) are in English and Japanese, and the other
six languages show them in English (the forms are translated). It loads rStats.js from jsDelivr.

```sh
npm ci
npm run example:build   # site/
npx playwright install chromium && npm run test:browser
```

## Development

```sh
npm run typecheck
npm test                # unit tests, metadata checks, and the round trip over every recorded rStats.js call
npm run test:browser    # the sample app and the DOM renderer in Chromium
npm run metadata:gaps   # what the metadata still lacks
node scripts/build-metadata.mjs --rstats ../rStats.js --ref <ref> --calls   # remake metadata/, locales/ and the fixture
node scripts/translate-locales.mjs   # translate English texts not yet in translations/ (OpenRouter; see the guide)
```

## License

MIT. See [LICENSE](LICENSE).
