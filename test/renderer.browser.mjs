import { chromium } from "playwright";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The reference DOM renderer in Chromium, on a blank page: src/index.ts bundled with esbuild (or the entry given as the
// first argument), with the metadata files of this package. Findings R1, R2 and R14 of experiments/review-0.1.0.md, and
// the input errors shown at their controls in the translator's language (0.1.1).
const entry = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("../src/index.ts", import.meta.url));
const bundle = await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "browser", target: "es2022", write: false });
const origin = "http://rstats-ui.test";
const files = {
  "/": { type: "text/html; charset=utf-8", body: "<!doctype html><html lang=\"en\"><body></body></html>" },
  "/ui.js": { type: "text/javascript; charset=utf-8", body: bundle.outputFiles[0].text },
};
for (const path of ["metadata/distributions.json", "metadata/linalg.json", "metadata/descriptive.json", "metadata/tests.json", "locales/ja/distributions.json",
  "locales/ja/renderer.json"]) {
  files["/" + path] = { type: "application/json; charset=utf-8", body: readFileSync(new URL("../" + path, import.meta.url), "utf8") };
}

const browser = await chromium.launch();
let failures = 0;
function check(name, condition, detail = "") {
  if (!condition) {
    failures++;
    console.error("FAIL " + name + (detail ? ": " + detail : ""));
  } else {
    console.log("PASS " + name);
  }
}

try {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.route(origin + "/**", (route) => {
    const file = files[new URL(route.request().url()).pathname];
    return file ? route.fulfill({ status: 200, contentType: file.type, body: file.body })
      : route.fulfill({ status: 404, contentType: "text/plain", body: "not found" });
  });
  await page.goto(origin + "/");
  const result = await page.evaluate(async () => {
    const ui = await import("/ui.js");
    const load = async (area) => (await fetch(`/metadata/${area}.json`)).json();
    const [distributions, linalg] = await Promise.all([load("distributions"), load("linalg")]);
    const out = {};
    const attempt = (fn) => { try { return fn(); } catch (error) { return "THROWS " + error.message; } };

    // R14: two forms on one page never share an element ID; idPrefix sets the start of the IDs
    const pbirthday = ui.resolveUiDefinition(distributions, "pbirthday", "sig-01");
    const forms = [0, 1].map(() => ui.renderUiForm(pbirthday, { onChange: () => {} }));
    document.body.append(...forms);
    const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
    out.ids = { count: ids.length, unique: new Set(ids).size };
    out.labelsInOwnForm = forms.every((form) => [...form.querySelectorAll("label[for]")]
      .every((label) => form.contains(document.getElementById(label.htmlFor))));
    const prefixed = ui.renderUiForm(pbirthday, { onChange: () => {}, idPrefix: "first-" });
    out.prefixed = prefixed.querySelector('[data-path="n"] input')?.id;
    document.body.replaceChildren();

    // 0.6.0: suggestions beside free text, and lists of numbers as typed
    const typed = (definition, path, text) => {
      let got = "NO CHANGE";
      const form = ui.renderUiForm(definition, { onChange: (at, value) => { if (at === path) got = value === undefined ? "UNDEFINED" : value; } });
      document.body.replaceChildren(form);
      const input = form.querySelector(`[data-path="${path}"] :is(input, textarea)`);
      input.value = text;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      const list = input.getAttribute("list");
      return { got, valid: input.validity.valid, suggestions: list ? [...document.getElementById(list).options].map((item) => item.value) : null };
    };
    const load6 = await Promise.all(["descriptive", "tests"].map(load));
    const find = (name) => ui.resolveUiDefinition(load6.find((item) => item.functions.some((fn) => fn.name === name)), name, "sig-01");
    const dexp = ui.resolveUiDefinition(distributions, "dexp", "sig-01");
    out.v6 = {
      one: typed(find("cut"), "breaks", "5"), many: typed(find("cut"), "breaks", "0, 5, 10"), bad: typed(find("cut"), "breaks", "0, a"),
      vector: typed(dexp, "x", "1 2,3"), vectorBad: typed(dexp, "x", "1 b"),
    };
    out.v6open = [];
    for (const manifest of [distributions, linalg, ...load6]) for (const fn of manifest.functions) for (const overload of fn.overloads) {
      const control = overload.controls.find((item) => item.choicesOpen && !item.visibleWhen && ["union-input", "text-input"].includes(item.widget));
      if (control) out.v6open.push({ at: fn.name + " " + control.path, want: control.choices.map((item) => String(item.value)),
        ...typed(ui.resolveUiDefinition(manifest, fn.name, overload.id), control.path, "other") });
    }
    document.body.replaceChildren();

    // R1: clearing a number input with a default (options.coincident, which options.exact depends on) keeps rendering
    let values = { ...pbirthday.initialValues };
    const log = [];
    const render = () => {
      try {
        document.body.replaceChildren(ui.renderUiForm(pbirthday, {
          values,
          onChange: (path, value) => { values = { ...values, [path]: value }; log.push(path + "=" + String(value)); render(); },
        }));
      } catch (error) {
        log.push("RENDER THROWS " + error.message);
      }
    };
    render();
    const coincident = document.querySelector('[data-path="options.coincident"] input');
    coincident.value = "";
    coincident.dispatchEvent(new Event("input", { bubbles: true }));
    out.cleared = {
      log,
      exactShown: document.querySelector('[data-path="options.exact"]')?.hidden === false,
      build: attempt(() => ui.buildFunctionArguments(pbirthday, { ...values, n: 23 })),
    };
    document.body.replaceChildren();

    // R2: the vector-or-matrix input reads a vector, a matrix (one row per line, or JSON) and rejects other text
    const crossprod = ui.resolveUiDefinition(linalg, "crossprod", "sig-01");
    const changes = [];
    const form = ui.renderUiForm(crossprod, { values: {}, onChange: (path, value) => changes.push([path, value]) });
    document.body.append(form);
    const textarea = form.querySelector('[data-path="x"] textarea');
    const enter = (text) => {
      const before = changes.length;
      textarea.value = text;
      textarea.dispatchEvent(new Event("change", { bubbles: true }));
      const value = changes.length > before ? changes.at(-1)[1] : "NO CHANGE";
      return {
        value,
        valid: textarea.validity.valid,
        message: textarea.validationMessage,
        build: value === "NO CHANGE" ? null : ui.buildFunctionArguments(crossprod, value === undefined ? {} : { x: value }),
      };
    };
    out.vector = enter("1, 2, 3");
    out.matrix = enter("1 2\n3 4\n");
    out.json = enter("[[1, 2], [3, 4]]");
    out.invalid = enter("1, x");
    out.ragged = enter("1 2\n3");
    out.validAgain = enter("5 6");
    out.empty = enter("");
    const shown = ui.renderUiForm(crossprod, { values: { x: [[1, 2], [3, 4]] }, onChange: () => {} });
    out.shownMatrix = shown.querySelector('[data-path="x"] textarea').value;

    // 0.1.1: the errors of buildFunctionArguments at their controls, in the translator's language
    const japanese = ui.createUiTranslator(ui.createUiLocalizationCatalog(
      ...await Promise.all(["distributions", "renderer"].map(async (area) => (await fetch(`/locales/ja/${area}.json`)).json())),
    ), "ja");
    const built = ui.buildFunctionArguments(pbirthday, { bogus: 1 });
    const withErrors = ui.renderUiForm(pbirthday, { values: {}, errors: built.ok ? [] : built.errors, translator: japanese,
      onChange: () => {} });
    const nInput = withErrors.querySelector('[data-path="n"] input');
    const nError = withErrors.querySelector('[data-path="n"] .rstats-ui-error');
    out.errors = {
      codes: built.ok ? [] : built.errors.map((error) => error.code),
      field: nError?.textContent,
      invalid: nInput?.getAttribute("aria-invalid"),
      describedBy: (nInput?.getAttribute("aria-describedby") ?? "").split(" ").includes(nError?.id),
      top: withErrors.firstElementChild?.className === "rstats-ui-errors" ? withErrors.firstElementChild.textContent : null,
      others: withErrors.querySelectorAll(".rstats-ui-error").length,
    };
    return out;
  });

  check("R14: two forms on one page have unique element IDs", result.ids.count > 0 && result.ids.count === result.ids.unique,
    JSON.stringify(result.ids));
  check("R14: each label points at the control of its own form", result.labelsInOwnForm);
  check("R14: idPrefix sets the start of the IDs", result.prefixed === "first-n", String(result.prefixed));
  check("R1: clearing a number input with a default does not throw, the dependent control stays shown",
    !result.cleared.log.some((line) => line.startsWith("RENDER THROWS")) && result.cleared.exactShown &&
      result.cleared.build?.ok === true, JSON.stringify(result.cleared));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  check("R2: a vector as numbers separated by commas", same(result.vector.value, [1, 2, 3]) && result.vector.valid &&
    result.vector.build?.ok === true, JSON.stringify(result.vector));
  check("R2: a matrix as one row per line", same(result.matrix.value, [[1, 2], [3, 4]]) && result.matrix.build?.ok === true,
    JSON.stringify(result.matrix));
  check("R2: a matrix as a JSON array of rows", same(result.json.value, [[1, 2], [3, 4]]) && result.json.build?.ok === true,
    JSON.stringify(result.json));
  check("R2: text that is not numbers is an input error at the control (no value passed)",
    result.invalid.value === "NO CHANGE" && !result.invalid.valid && result.invalid.message === "Check the format of the input.",
    JSON.stringify(result.invalid));
  check("R2: rows of different lengths are an input error", result.ragged.value === "NO CHANGE" && !result.ragged.valid,
    JSON.stringify(result.ragged));
  check("R2: a valid text clears the input error", same(result.validAgain.value, [5, 6]) && result.validAgain.valid,
    JSON.stringify(result.validAgain));
  check("R2: empty text clears the control (required)", result.empty.value === undefined &&
    result.empty.build?.ok === false && result.empty.build.errors[0]?.code === "required", JSON.stringify(result.empty));
  check("R2: a matrix value is shown one row per line", result.shownMatrix === "1, 2\n3, 4", JSON.stringify(result.shownMatrix));
  check("0.1.1: an input error is shown at its control in the translator's language",
    result.errors.field === "「人数」を指定してください。" && result.errors.invalid === "true" && result.errors.describedBy &&
      result.errors.others === 1, JSON.stringify(result.errors));
  check("0.1.1: an error of no control is listed at the top of the form",
    result.errors.top === "「bogus」はこのフォームの設定項目ではありません。", JSON.stringify(result.errors));
  check("0.6.0: one number is the number, several are the list", result.v6.one.got === 5 && same(result.v6.many.got, [0, 5, 10]) &&
    same(result.v6.vector.got, [1, 2, 3]), JSON.stringify(result.v6));
  check("0.6.0: text that is not numbers is an input error", [result.v6.bad, result.v6.vectorBad].every((item) => item.got === "NO CHANGE" && !item.valid),
    JSON.stringify(result.v6));
  check("0.6.0: open choices are suggested and other text is passed (" + result.v6open.length + " controls)", result.v6open.length > 0 &&
    result.v6open.every((item) => item.got === "other" && same(item.suggestions, item.want)), JSON.stringify(result.v6open.slice(0, 3)));
  check("no uncaught browser errors", pageErrors.length === 0, pageErrors.join(" | "));
} finally {
  await browser.close();
}

process.exitCode = failures > 0 ? 1 : 0;
