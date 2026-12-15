import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { routeSample, SAMPLE_ORIGIN } from "./helpers/sample-routes.mjs";

// Every form of the sample works on a first click (0.1.1): on a fresh page, in English, Japanese and German, each of
// the 13 buttons is clicked once, in the order of the page and in the reverse order (the forms that take a fitted model
// before the ones that fit), and every result has a table, no error message, and the page no uncaught error. Then an
// input error in the language of the page, with the control's label, and the check box beside its label.
//
//   node test/sample-first-click.browser.mjs                 the built site/ with rStats.js from node_modules (offline)
//   BASE_URL=http://127.0.0.1:8767 node test/...             a server of site/, rStats.js from jsDelivr
//   SCREENSHOTS=<dir> ...                                    also screenshots at 1280 px and 360 px, en and ja
const base = process.env.BASE_URL?.replace(/\/$/, "");
const screenshots = process.env.SCREENSHOTS;
if (screenshots) mkdirSync(screenshots, { recursive: true });
const BUTTONS = [
  ["run", "result"], ["run-ttest", "ttest-result"], ["run-mixed", "mixed-result"],
  ["run-lmer-anova", "lmer-anova-result"], ["run-glmer", "glmer-result"], ["run-glmer-anova", "glmer-anova-result"],
  ["run-nls", "nls-result"], ["run-nls-anova", "nls-anova-result"], ["run-nls-summary", "nls-summary-result"],
  ["run-emmeans", "emmeans-result"], ["run-pca", "pca-result"], ["run-predict", "predict-result"],
  ["run-rotation", "rotation-result"],
];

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

async function freshPage(locale, width = 1280) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  if (!base) await routeSample(page);
  await page.goto((base ?? SAMPLE_ORIGIN) + "/index.html");
  await page.waitForFunction(() => document.querySelector("#rotation-settings")?.children.length > 0, null, { timeout: 60000 });
  if (locale !== "en") {
    await page.selectOption("#locale", locale);
    await page.waitForFunction((tag) => document.documentElement.lang === tag &&
      document.querySelector("#settings label") !== null, locale);
  }
  return { page, pageErrors };
}

/** The state of each result: tables, error messages, and the text when it is still a message of the page. */
const results = (page) => page.evaluate((ids) => Object.fromEntries(ids.map((id) => {
  const output = document.getElementById(id);
  return [id, {
    tables: output?.querySelectorAll("table").length ?? 0,
    errors: [...output?.querySelectorAll(".result-error") ?? []].map((item) => item.textContent),
    message: output?.dataset.text ? output.textContent : null,
  }];
})), BUTTONS.map(([, id]) => id));

/** The check box of "Remove missing values" (mean's options.naRm) beside its label, at the start of the field. */
const checkboxLayout = (page) => page.evaluate(() => {
  const field = document.querySelector('#settings [data-path="options.naRm"]');
  const box = field?.querySelector('input[type="checkbox"]')?.getBoundingClientRect();
  const label = field?.querySelector("label")?.getBoundingClientRect();
  const other = document.querySelector('#settings [data-path="options.trim"] input')?.getBoundingClientRect();
  if (!box || !label || !other) return { found: false };
  return {
    found: true,
    boxAtStart: Math.abs(box.left - other.left) <= 1,
    labelBeside: label.left >= box.right && Math.abs((label.top + label.bottom) / 2 - (box.top + box.bottom) / 2) <= 6,
    box: [box.left, box.width], label: [label.left, label.top], other: other.left,
  };
});

try {
  for (const locale of ["en", "ja", "de"]) {
    for (const order of ["page", "reverse"]) {
      const { page, pageErrors } = await freshPage(locale);
      const buttons = order === "page" ? BUTTONS : [...BUTTONS].reverse();
      for (const [button, id] of buttons) {
        await page.click("#" + button);
        // a result (or an error) replaces the message of the page
        await page.waitForFunction((output) => !document.getElementById(output)?.dataset.text, id, { timeout: 15000 })
          .catch(() => {});
      }
      const state = await results(page);
      const failed = Object.entries(state).filter(([, item]) => item.tables === 0 || item.errors.length > 0 || item.message);
      const fieldErrors = await page.locator(".rstats-ui-error, .rstats-ui-errors").count();
      check(`${locale}, ${order} order: all 13 buttons give a table on a first click, no error`,
        failed.length === 0 && fieldErrors === 0 && pageErrors.length === 0,
        JSON.stringify({ failed, fieldErrors, pageErrors }));
      if (order === "page") {
        const layout = await checkboxLayout(page);
        check(`${locale}: the check box is at the start of its field, beside its label (1280 px)`,
          layout.found && layout.boxAtStart && layout.labelBeside, JSON.stringify(layout));
        if (screenshots && locale !== "de") {
          await page.screenshot({ path: join(screenshots, `sample-${locale}-1280.png`), fullPage: true });
          await page.locator("#settings").screenshot({ path: join(screenshots, `sample-${locale}-1280-mean-form.png`) });
        }
        await page.setViewportSize({ width: 360, height: 740 });
        const narrow = await checkboxLayout(page);
        const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
        check(`${locale}: at 360 px the check box is beside its label and the page does not scroll sideways`,
          narrow.found && narrow.boxAtStart && narrow.labelBeside && widths.scroll <= widths.client,
          JSON.stringify({ narrow, widths }));
        if (screenshots && locale !== "de") {
          await page.screenshot({ path: join(screenshots, `sample-${locale}-360.png`), fullPage: true });
          await page.locator("#settings").screenshot({ path: join(screenshots, `sample-${locale}-360-mean-form.png`) });
        }
      }
      // an input error: no data set chosen for the two-group comparison -> "required", in the page's language, with
      // the control's label, at the control and in the output
      if (order === "page" && locale !== "de") {
        const dataField = page.locator('#ttest-settings [data-path="data"]');
        await dataField.locator("select").selectOption("");
        await page.click("#run-ttest");
        const label = await dataField.locator("label").textContent();
        const expected = locale === "ja" ? `「${label}」を指定してください。` : `${label} is required.`;
        const shown = {
          output: await page.locator("#ttest-result .result-error").allTextContents(),
          field: await page.locator('#ttest-settings [data-path="data"] .rstats-ui-error').allTextContents(),
          invalid: await dataField.locator("select").getAttribute("aria-invalid"),
        };
        check(`${locale}: an input error is shown in the page's language with the control's label`,
          shown.output.join() === expected && shown.field.join() === expected && shown.invalid === "true",
          JSON.stringify({ expected, shown }));
      }
      await page.close();
    }
  }
} finally {
  await browser.close();
}

process.exitCode = failures > 0 ? 1 : 0;
