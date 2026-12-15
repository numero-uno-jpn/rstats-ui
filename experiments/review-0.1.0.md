# Review of rstats-ui 0.1.0 runtime (src/*.ts)

Scripts: `/Users/umetaninaoyuki/.claude/jobs/e76da9c2/tmp/review-ui/` (run against `dist/` built with node 24).
Sweeps that found nothing: every one of the 1036 overloads resolves, evaluates its conditions (with/without fitClass) and builds from its
initial values without throwing; a seeded fuzz (6216 value sets, flat and nested, 4 fitClass) found no dropped, misplaced, hidden-leaking or
default-passed value and `argumentsToFormValues` inverts `buildFunctionArguments` (up to key order); no message-ID collisions
(14086 IDs); locale files validate; the DOM renderer (Chromium) put hostile label/help/choice/path/className text only into text nodes
and attributes (no script ran); `__proto__`/`constructor` paths do not pollute Object.prototype.

| id | file:line | summary | status | severity |
|----|-----------|---------|--------|----------|
| R1 | conditions.ts:164 (via resolve.ts:156-161) | An ordered comparison (`options.coincident >= 3`, `options.frequency > 1`) throws when the control is cleared (the renderer's number input emits `undefined`; `null`, `""`, arrays too): a control with a default is never "unknown", so `getVisibleUiControls`, `renderUiForm`, `buildFunctionArguments` all throw (pbirthday, qbirthday, forecastArima) | confirmed | medium |
| R2 | domRenderer.ts:83-109 | `vector-or-matrix-input` (10 controls without `requiresAdapter`, e.g. crossprod x/y, qrSolve b) renders a textarea whose text is returned as a string; the build then rejects it (`type`), so no valid value can be entered without an adapter; a matrix shown as `1, 2, 3, 4` loses its shape | confirmed | medium |
| R3 | arguments.ts:394-405 (+ metadata select-or-object) | `glm`/`glm` sig-01, sig-02 `options.link` accepts `{ power }` per its TS type but the `acceptedValues` check rejects any non-string (`code: "choice"`) | confirmed | medium |
| R4 | arguments.ts:217, 253-256 | A required parameter whose controls are all optional (tabulate sig-02 `options`) is `required`-rejected when every option is left at its default (they are omitted, so the parameter is absent); the form cannot express `{}` | confirmed | medium |
| R5 | metadata quantile sig-01 | `probs: number` with widget `numeric-vector-input` and array default `[0,.25,.5,.75,1]`: the default fails its own shape check, and a vector can never be built | confirmed | medium |
| R6 | arguments.ts:394-405 | The choice check sits inside the per-parameter loop, so each choice error is reported once per parameter (3 identical errors for glm) | confirmed | low |
| R7 | arguments.ts:131-135, 371-385 | A control cleared to `undefined` (renderer emits it) is passed as an explicit `{trim: undefined}` key instead of being omitted; `{options: undefined}` and a cleared required `x` give `type` errors, not omitted / `required` | confirmed | low |
| R8 | arguments.ts:381-385 | Form keys that match no control (`bogus`, `options.__proto__.p`) are passed on unvalidated; the function receives an own `__proto__` key (no global pollution found) | confirmed | low |
| R9 | conditions.ts:249 | `==` uses `Object.is`: `-0 == 0` is false | confirmed | low |
| R10 | conditions.ts:223 | `length(x)` throws for typed arrays / array-likes and for `null` | confirmed | low |
| R11 | conditions.ts:72 | A single-quoted literal does not decode `\n` (double-quoted does, via JSON.parse) | confirmed | low |
| R12 | conditions.ts:239-246 | With fitClass not given, `fitClass != null` is false (hides the control), against the documented "does not hide" (types.ts); not in current metadata | confirmed (engine) | low |
| R13 | i18n.ts:181 | `translate("constructor" / "toString" / "__proto__")` returns an inherited function/object; with params it throws (`message.replace is not a function`); a `labelMessageId` from metadata with such a name would show it | confirmed | low |
| R14 | domRenderer.ts:287 | Element IDs `rstats-ui-<path>` repeat when two forms are on one page (label `for` points at the first) | suspected | low |

## Confirmed findings (script and output)

R1 `cond.mjs` / `dom2.mjs`
```
ui.getVisibleUiControls(d, {"options.coincident": undefined}, {fitClass:"lm"})   // d = pbirthday sig-01
-> TypeError: Ordered UI condition comparisons require two values of the same number or string type.
Chromium: clear the field -> 'change options.coincident=undefined', 'RENDER THROWS: Ordered UI condition comparisons ...'
15 throws over (control x {undefined,null,NaN-free "",[],Float64Array}); NaN does not throw.
```
R2 `vm.mjs`
```
d = resolveUiDefinition(man,"crossprod","sig-01")                 // x: VectorOrMatrix
buildFunctionArguments(d,{x:"1, 2, 3"}) -> {"ok":false,"errors":[{"path":"x","code":"type", "...expected array, got string)."}]}
w2.mjs: vector-or-matrix-input without requiresAdapter: 10, formula-input 3, formula-editor 1
```
R3 `link.mjs`
```
buildFunctionArguments(glm sig-01, {formula:"y~x",data:{},"options.link":{power:0.5}}) -> ok:false, 3 errors, distinct 1 (choice)
same with options:{link:{power:0.5}} -> ok:false
link type: union of 9 strings and {"kind":"object","text":"{ power: number; }",...}
```
R4 `t2.mjs`
```
tabulate sig-02: {"bin":[1,2,2]} -> {"ok":false,"errors":[{"path":"options","code":"required",...}]}
{"bin":[1,2,2],"options":{}} -> ok:true args [[1,2,2],{}]     (12 such parameters: reqopt.mjs)
```
R5 `q.mjs`, `defaults.mjs`
```
sig-01 (x: Sample, probs: number, ...): number   numeric-vector-input [0,0.25,0.5,0.75,1]
buildFunctionArguments(d,{x:[1,2,3],probs:[0,.25,.5,.75,1]}) -> probs type error; {x:[1,2,3]} -> required
numeric-vector widget on a scalar number parameter: 1 (quantile/sig-01)
```
R6 `link.mjs`: 3 errors, 1 distinct. R7 `undef.mjs`
```
{x:[1,2],"options.trim":undefined} -> {"ok":true,"args":[[1,2],{"trim":undefined}]}
{x:[1,2],options:undefined} -> type error ; {x:undefined} -> type error (not "required")
```
R8 `proto.mjs`
```
{"x":[1,2],"options.__proto__.polluted":1,...} -> args [[1,2],{"__proto__":{"polluted":1},"constructor":{"prototype":{...}}}]; ({}).polluted -> undefined
{x:[1],options:{trim:0.1,bogus:1}} -> ok, bogus passed
```
R9-R13 `c2.mjs`, `i18n.mjs`
```
-0 == 0: false | length(Float64Array): THROW TypeError | length(null): THROW TypeError
'a\nb' (single quotes) == "a<LF>b": false, double quotes: true
fitClass != null with unknown fitClass: false
inherited ids: function function object function ; translate("constructor",{x:1}) throws: message.replace is not a function
```

Also noted (not findings): errors for a missing required nested option of a required options object (mediate, emtrends ...) are
reported as `type` as well as `required` once any default is present; `fallbackLocales` that omit "en" do not get English appended
(the metadata's English text still shows).

Count of confirmed findings: 13 (R1-R13); suspected: 1 (R14).
