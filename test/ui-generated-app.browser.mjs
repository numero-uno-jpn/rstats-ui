import { chromium } from "playwright";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

// The sample built into site/ (npm run example:build). rStats.js is loaded from jsDelivr by the page's import map;
// the test answers those requests with the same files of the installed package (node_modules), so it runs offline.
const root = fileURLToPath(new URL("../site/", import.meta.url));
const packageDist = fileURLToPath(new URL("../node_modules/@numero-uno-jpn/rstats/dist/", import.meta.url));
const rstatsVersion = JSON.parse(readFileSync(new URL("../metadata/index.json", import.meta.url), "utf8")).rstats.version;
const installedVersion = JSON.parse(readFileSync(new URL("../node_modules/@numero-uno-jpn/rstats/package.json", import.meta.url), "utf8")).version;
if (installedVersion !== rstatsVersion) {
  throw new Error("The installed rStats.js " + installedVersion + " is not the metadata's " + rstatsVersion);
}
const cdn = "https://cdn.jsdelivr.net/npm/@numero-uno-jpn/rstats@" + rstatsVersion + "/dist/";
const origin = "http://rstats-ui.test";
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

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
    const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
    const file = normalize(join(root, pathname));
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep) ||
        !existsSync(file) || statSync(file).isDirectory()) {
      return route.fulfill({ status: 404, contentType: "text/plain", body: "not found" });
    }
    return route.fulfill({
      status: 200,
      contentType: mime[extname(file)] ?? "application/octet-stream",
      body: readFileSync(file),
    });
  });

  await page.route(cdn + "**", (route) => {
    const file = normalize(join(packageDist, new URL(route.request().url()).pathname.slice(new URL(cdn).pathname.length)));
    if (!file.startsWith(packageDist) || !existsSync(file) || statSync(file).isDirectory()) {
      return route.fulfill({ status: 404, contentType: "text/plain", body: "not found" });
    }
    return route.fulfill({ status: 200, contentType: mime[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await page.goto(origin + "/index.html");
  await page.waitForFunction(() => document.querySelector("#settings")?.children.length > 0);
  // English by default: the page's own texts and the forms
  const pageTexts = () => page.evaluate(() => ({
    lang: document.documentElement.lang,
    title: document.title,
    h1: document.querySelector("h1")?.textContent,
    run: document.querySelector("#run-emmeans")?.textContent,
    emmeans: document.querySelector("#emmeans-result")?.textContent,
    intro: document.querySelector('[data-text="emmeans.intro"]')?.innerHTML,
  }));
  const english = await pageTexts();
  check("the page is in English by default", english.lang === "en" && english.h1 === "Compute a mean" &&
    english.run === "Compute the estimated marginal means" && english.emmeans === "Fit a mixed model first." &&
    english.intro.includes("<code>emmeans</code>"), JSON.stringify(english));
  // help texts: inline code as <code> (built from text), no TSDoc links or backticks left
  const helpState = await page.evaluate(() => {
    const helps = [...document.querySelectorAll(".rstats-ui-field small")];
    return {
      helps: helps.length,
      withCode: helps.filter((help) => help.querySelector("code")).length,
      raw: helps.filter((help) => /\{@link|`/.test(help.textContent ?? "")).map((help) => help.textContent),
      titles: [...document.querySelectorAll("label[title], option[title]")].filter((item) => /\{@link|`/.test(item.title)).length,
      example: helps.find((help) => help.querySelector("code"))?.innerHTML,
    };
  });
  check("help texts show inline code as <code>, without TSDoc links or backticks",
    helpState.withCode > 0 && helpState.raw.length === 0 && helpState.titles === 0, JSON.stringify(helpState).slice(0, 400));

  await page.click("#run-mixed");
  await page.waitForFunction(() => document.querySelector("#mixed-result")?.textContent?.includes("fixedEffects"));
  const emmeansPicker = page.locator('#emmeans-settings [data-path="object"] select');
  await emmeansPicker.waitFor();
  await emmeansPicker.selectOption("lmer-treatment-1");
  const selectedLmerModel = await emmeansPicker.inputValue();
  if (selectedLmerModel !== "lmer-treatment-1") {
    throw new Error("emmeans picker did not retain the LMM result: " + selectedLmerModel);
  }
  // the ordinal options do not apply to an lmer fit: hidden by the metadata's fitClass condition
  const modeField = page.locator('#emmeans-settings [data-path="options.mode"]');
  check("emmeans hides the ordinal mode for an lmer fit",
    (await modeField.count()) === 1 && (await modeField.evaluate((element) => element.hidden)));
  const lmerDfField = page.locator('#emmeans-settings [data-path="options.lmerDf"]');
  check("emmeans shows lmerDf for an lmer fit",
    (await lmerDfField.count()) === 1 && !(await lmerDfField.evaluate((element) => element.hidden)));
  await page.click("#run-emmeans");
  await page.waitForTimeout(250);
  const lmerEmmeansText = await page.locator("#emmeans-result").textContent() ?? "";
  if (lmerEmmeansText === "Fit a mixed model first.") {
    const emmeansState = await page.evaluate(() => ({
      selectedModel: document.querySelector('#emmeans-settings [data-path="object"] select')?.value,
      specs: document.querySelector('#emmeans-settings [data-path="specs"] input, #emmeans-settings [data-path="specs"] textarea, #emmeans-settings [data-path="specs"] select')?.value,
      buttonDisabled: document.querySelector("#run-emmeans")?.disabled,
      output: document.querySelector("#emmeans-result")?.textContent,
    }));
    throw new Error("LMM emmeans click left the initial output unchanged: " +
      JSON.stringify(emmeansState) + "; browser errors=" + pageErrors.join(" | "));
  }
  let lmerEmmeans;
  try {
    lmerEmmeans = JSON.parse(lmerEmmeansText);
  } catch {
    throw new Error("LMM emmeans output was not JSON: " + lmerEmmeansText +
      "; selected=" + selectedLmerModel + "; browser errors=" + pageErrors.join(" | "));
  }
  const lmerEmmeansNumbers = Object.values(lmerEmmeans.data ?? {}).flat()
    .filter((value) => typeof value === "number" && Number.isFinite(value));
  check("emmeans consumes a registered LmerResult",
    lmerEmmeans.columns?.length > 0 && lmerEmmeansNumbers.length > 0, lmerEmmeansText);
  const lmerPicker = page.locator('#lmer-anova-settings [data-path="fits"] select');
  await lmerPicker.waitFor();
  await lmerPicker.selectOption([]);
  check("LMM multi-fit picker rejects fewer than two selected fits",
    !(await lmerPicker.evaluate((element) => element.validity.valid)));
  await page.click("#run-lmer-anova");
  check("LMM comparison action rejects fewer than two fits",
    (await page.locator("#lmer-anova-result").textContent()).includes("two or more"));
  await lmerPicker.selectOption(["lmer-treatment-1", "lmer-intercept-1"]);
  check("LMM multi-fit picker accepts two selected fits",
    await lmerPicker.evaluate((element) => element.validity.valid));
  await page.click("#run-lmer-anova");
  await page.waitForTimeout(100);
  const lmerText = await page.locator("#lmer-anova-result").textContent();
  if (!lmerText.includes("Chisq")) throw new Error("LMM comparison output did not contain Chisq: " + lmerText + "; browser errors: " + pageErrors.join(" | "));
  const lmerResult = JSON.parse(lmerText);
  check("LMM comparison returns a finite likelihood-ratio statistic",
    lmerResult.Chisq.length === 2 && Number.isFinite(lmerResult.Chisq[1]), JSON.stringify(lmerResult.Chisq));

  await page.click("#run-glmer");
  await page.waitForFunction(() => document.querySelector("#glmer-result")?.textContent?.includes("logLikelihood"));
  const specsControl = page.locator('#emmeans-settings [data-path="specs"] input, #emmeans-settings [data-path="specs"] textarea, #emmeans-settings [data-path="specs"] select');
  const specsTag = await specsControl.evaluate((element) => element.tagName.toLowerCase());
  if (specsTag === "select") {
    await specsControl.selectOption("f");
  } else {
    await specsControl.fill("f");
    await specsControl.press("Tab");
  }
  await emmeansPicker.selectOption("glmer-full-1");
  await page.click("#run-emmeans");
  await page.waitForTimeout(250);
  const glmerEmmeansText = await page.locator("#emmeans-result").textContent() ?? "";
  if (glmerEmmeansText === "Fit a mixed model first.") {
    const emmeansState = await page.evaluate(() => ({
      selectedModel: document.querySelector('#emmeans-settings [data-path="object"] select')?.value,
      specs: document.querySelector('#emmeans-settings [data-path="specs"] input, #emmeans-settings [data-path="specs"] textarea, #emmeans-settings [data-path="specs"] select')?.value,
      buttonDisabled: document.querySelector("#run-emmeans")?.disabled,
      output: document.querySelector("#emmeans-result")?.textContent,
    }));
    throw new Error("GLMM emmeans click left the initial output unchanged: " +
      JSON.stringify(emmeansState) + "; browser errors=" + pageErrors.join(" | "));
  }
  let glmerEmmeans;
  try {
    glmerEmmeans = JSON.parse(glmerEmmeansText);
  } catch {
    throw new Error("GLMM emmeans output was not JSON: " + glmerEmmeansText +
      "; browser errors=" + pageErrors.join(" | "));
  }
  const glmerEmmeansNumbers = Object.values(glmerEmmeans.data ?? {}).flat()
    .filter((value) => typeof value === "number" && Number.isFinite(value));
  check("emmeans consumes a registered GlmerResult",
    glmerEmmeans.columns?.length > 0 && glmerEmmeansNumbers.length > 0, glmerEmmeansText);
  const glmerPicker = page.locator('#glmer-anova-settings [data-path="fits"] select');
  await glmerPicker.waitFor();
  await glmerPicker.selectOption([]);
  check("GLMM multi-fit picker rejects fewer than two selected fits",
    !(await glmerPicker.evaluate((element) => element.validity.valid)));
  await page.click("#run-glmer-anova");
  check("GLMM comparison action rejects fewer than two fits",
    (await page.locator("#glmer-anova-result").textContent()).includes("two or more"));
  await glmerPicker.selectOption(["glmer-reduced-1", "glmer-full-1"]);
  check("GLMM multi-fit picker accepts two selected fits",
    await glmerPicker.evaluate((element) => element.validity.valid));
  await page.click("#run-glmer-anova");
  await page.waitForTimeout(100);
  const glmerText = await page.locator("#glmer-anova-result").textContent();
  if (!glmerText.includes("Chisq")) throw new Error("GLMM comparison output did not contain Chisq: " + glmerText + "; browser errors: " + pageErrors.join(" | "));
  const glmerResult = JSON.parse(glmerText);
  check("GLMM comparison returns a finite likelihood-ratio statistic",
    glmerResult.Chisq.length === 2 && Number.isFinite(glmerResult.Chisq[1]), JSON.stringify(glmerResult.Chisq));

  const nlsSettings = page.locator("#nls-settings");
  const nlsFormulaField = nlsSettings.locator('.rstats-ui-field[data-path="formula"]');
  const nlsStartField = nlsSettings.locator('.rstats-ui-field[data-path="options.start"]');
  if (await nlsFormulaField.count() !== 1 || await nlsStartField.count() !== 1) {
    throw new Error("NLS formula/start fields were not uniquely rendered: " +
      JSON.stringify(await nlsSettings.locator("label").evaluateAll((items) =>
        items.map((item) => item.textContent))));
  }
  const nlsFormulaInput = nlsFormulaField.locator("input, textarea");
  await nlsFormulaInput.fill("rate ~ Vm * conc / (K + conc)");
  await nlsFormulaInput.press("Tab");
  const nlsStartInput = nlsStartField.locator("input, textarea");
  await nlsStartInput.fill('{"Vm":200,"K":0.05}');
  await nlsStartInput.press("Tab");
  await page.click("#run-nls");
  await page.waitForTimeout(150);
  const firstNlsText = await page.locator("#nls-result").textContent();
  if (!firstNlsText.includes("coefficients")) {
    const fields = await page.locator("#nls-settings label").evaluateAll((items) => items.map((item) => item.textContent));
    throw new Error("First NLS fit failed: " + firstNlsText + "; form labels: " + JSON.stringify(fields) + "; browser errors: " + pageErrors.join(" | "));
  }
  const nestedFormula = "rate ~ (Vm + delV * treated) * conc / (K + conc)";
  await nlsFormulaInput.fill(nestedFormula);
  await nlsFormulaInput.press("Tab");
  await nlsStartInput.fill('{"Vm":160,"delV":40,"K":0.05}');
  await nlsStartInput.press("Tab");
  const committedFormula = await nlsFormulaInput.inputValue();
  const committedStartText = await nlsStartInput.inputValue();
  const committedStart = JSON.parse(committedStartText);
  if (committedFormula !== nestedFormula ||
      JSON.stringify(committedStart) !== JSON.stringify({ Vm: 160, delV: 40, K: 0.05 })) {
    throw new Error("NLS form did not retain the second model inputs: " +
      JSON.stringify({ committedFormula, committedStart }) + "; browser errors: " + pageErrors.join(" | "));
  }
  await page.click("#run-nls");
  await page.waitForTimeout(150);
  const secondNlsText = await page.locator("#nls-result").textContent();
  if (!secondNlsText.includes("coefficients")) {
    const fields = await page.locator("#nls-settings label").evaluateAll((items) => items.map((item) => item.textContent));
    throw new Error("Second NLS fit failed: " + secondNlsText + "; form labels: " + JSON.stringify(fields) + "; browser errors: " + pageErrors.join(" | "));
  }
  const nlsSummaryPicker = page.locator("#nls-summary-settings select");
  const nlsSummaryOptionValues = (await nlsSummaryPicker.locator("option").evaluateAll((options) =>
    options.map((option) => option.value))).filter((value) => value !== "");
  if (nlsSummaryOptionValues.length < 2) {
    throw new Error("NLS summary picker should expose the registered NlsResult fits: " +
      JSON.stringify(nlsSummaryOptionValues));
  }
  await nlsSummaryPicker.selectOption(nlsSummaryOptionValues[0]);
  await page.click("#run-nls-summary");
  const nlsSummaryText = await page.locator("#nls-summary-result").textContent() ?? "";
  const nlsSummaryValue = JSON.parse(nlsSummaryText);
  check("NLS single-fit model-result picker invokes nlsSummary",
    nlsSummaryValue.coefficients?.rows?.includes("Vm") === true &&
    nlsSummaryValue.coefficients?.values?.every((row) => row.every(Number.isFinite)) === true);

  const nlsPicker = page.locator('#nls-anova-settings [data-path="fits"] select');
  await nlsPicker.waitFor();
  await nlsPicker.selectOption([]);
  check("NLS multi-fit picker rejects fewer than two selected fits",
    !(await nlsPicker.evaluate((element) => element.validity.valid)));
  await page.click("#run-nls-anova");
  check("NLS comparison action rejects fewer than two fits",
    (await page.locator("#nls-anova-result").textContent()).includes("two or more"));
  const nlsOptionValues = await nlsPicker.locator("option").evaluateAll((options) =>
    options.map((option) => option.value));
  if (nlsOptionValues.length < 2) {
    throw new Error("NLS multi-fit picker should expose both registered fits; options: " +
      JSON.stringify(nlsOptionValues) + "; first fit: " + firstNlsText + "; second fit: " +
      secondNlsText + "; browser errors: " + pageErrors.join(" | "));
  }
  await nlsPicker.selectOption(nlsOptionValues.slice(0, 2));
  check("NLS multi-fit picker accepts two selected fits",
    await nlsPicker.evaluate((element) => element.validity.valid));
  await page.click("#run-nls-anova");
  await page.waitForTimeout(100);
  const nlsText = await page.locator("#nls-anova-result").textContent();
  if (!nlsText.includes("F value")) throw new Error("NLS comparison output did not contain F value: " + nlsText + "; browser errors: " + pageErrors.join(" | "));
  const nlsResult = JSON.parse(nlsText);
  const nlsF = Number(nlsResult.table["F value"][1]);
  check("NLS comparison returns a finite nested-model F statistic",
    Number.isFinite(nlsF), JSON.stringify(nlsResult.table["F value"]));

  // every language of the selector: the emmeans form on the lmer fit shows that language's labels and still runs
  const emmeansLabels = () => page.locator("#emmeans-settings .rstats-ui-field:not([hidden]) > label").allTextContents();
  const switchTo = async (locale) => {
    await page.selectOption("#locale", locale);
    await page.waitForFunction((tag) => document.documentElement.lang === tag, locale);
  };
  await switchTo("en");
  const englishLabels = await emmeansLabels();
  const scriptOf = {
    ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, "zh-Hans": /\p{Script=Han}/u, ko: /\p{Script=Hangul}/u,
  };
  for (const locale of ["zh-Hans", "ko", "es", "de", "fr", "pt-BR", "ja"]) {
    await switchTo(locale);
    const labels = await emmeansLabels();
    const translated = labels.filter((label, i) => label !== englishLabels[i] && (!scriptOf[locale] || scriptOf[locale].test(label)));
    await page.evaluate(() => { document.querySelector("#emmeans-result").textContent = ""; });
    await page.click("#run-emmeans");
    await page.waitForFunction(() => document.querySelector("#emmeans-result")?.textContent !== "");
    const text = await page.locator("#emmeans-result").textContent() ?? "";
    let numbers = [];
    try {
      numbers = Object.values(JSON.parse(text).data ?? {}).flat().filter((value) => typeof value === "number" && Number.isFinite(value));
    } catch { /* not JSON: an error message */ }
    check(`${locale}: the emmeans form on the lmer fit is translated and runs`,
      labels.length === englishLabels.length && translated.length >= labels.length * 0.8 && numbers.length > 0,
      `${translated.length}/${labels.length} labels translated (${labels.slice(0, 4).join(" | ")}); output ${text.slice(0, 160)}`);
  }
  // Japanese: the page's own texts too; a message of the page follows the language, a result stays
  const japanese = await pageTexts();
  check("ja: the page's own texts are Japanese", japanese.lang === "ja" && japanese.h1 === "平均値を計算する" &&
    japanese.title === "rStats.js — UI 自動生成サンプル" && japanese.run === "推定周辺平均を計算" &&
    japanese.intro.includes("<code>emmeans</code>"), JSON.stringify(japanese));
  await lmerPicker.selectOption([]);
  await page.click("#run-lmer-anova");
  const jaMessage = await page.locator("#lmer-anova-result").textContent();
  await switchTo("en");
  const enMessage = await page.locator("#lmer-anova-result").textContent();
  const keptResult = await page.locator("#emmeans-result").textContent() ?? "";
  check("a message of the page follows the language, a result stays",
    jaMessage === "比較するモデルを2件以上選択してください。" && enMessage === "Choose two or more models to compare." &&
    keptResult.startsWith("{"), JSON.stringify({ jaMessage, enMessage, keptResult: keptResult.slice(0, 40) }));
  await switchTo("ko");
  const korean = await pageTexts();
  check("ko: the page's own texts fall back to English", korean.h1 === "Compute a mean", JSON.stringify(korean));
  // phone width: no horizontal scrolling, in English and Japanese
  await page.setViewportSize({ width: 360, height: 740 });
  for (const locale of ["en", "ja"]) {
    await switchTo(locale);
    const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    check(`${locale}: the page fits a phone's width (360 px)`, widths.scroll <= widths.client, JSON.stringify(widths));
  }
  check("sample page has no uncaught browser errors", pageErrors.length === 0, pageErrors.join(" | "));
} finally {
  await browser.close();
}

process.exitCode = failures > 0 ? 1 : 0;
