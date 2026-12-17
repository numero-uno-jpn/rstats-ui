import { chromium } from "playwright";
import { routeSample, SAMPLE_ORIGIN } from "./helpers/sample-routes.mjs";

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
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await routeSample(page);
  await page.goto(SAMPLE_ORIGIN + "/index.html");
  await page.waitForFunction(() =>
    document.querySelector("#survfit-settings")?.children.length > 0);

  const switchTo = async (locale) => {
    await page.selectOption("#locale", locale);
    await page.waitForFunction((tag) => document.documentElement.lang === tag, locale);
  };
  const text = (selector) => page.locator(selector).innerText();

  for (const locale of ["en", "ja"]) {
    await switchTo(locale);
    const settings = page.locator("#survfit-settings");
    // the picker's own fieldset (its legend is the event's column, "status"); the form has other choice fields
    const selects = settings.locator('fieldset:has(> legend:text-is("status")) > label > select');
    await selects.first().waitFor();
    if (await selects.count() !== 2) {
      throw new Error("The event-level picker should render exactly two selects; found " +
        await selects.count() + ". The generated metadata may not include the data-backed event level list (rStats.js 1.46.0).");
    }

    // The sample's status column contains the strings alive/dead. Neither direction is inferred:
    // explicitly choose alive as censored and dead as the event.
    const chooseByLabel = async (select, label) => {
      const option = select.locator("option").filter({ hasText: new RegExp("^" + label + "$") });
      if (await option.count() !== 1) {
        throw new Error("Expected exactly one " + label + " candidate in the event-level picker.");
      }
      await select.selectOption(await option.getAttribute("value"));
    };
    const censored = selects.nth(0);
    const event = selects.nth(1);
    await chooseByLabel(censored, "alive");
    await chooseByLabel(event, "dead");
    const selected = await selects.evaluateAll((items) =>
      items.map((item) => item.selectedOptions[0]?.textContent));
    check(locale + ": alive is censored and dead is the event",
      selected[0] === "alive" && selected[1] === "dead", JSON.stringify(selected));

    await page.click("#run-survfit");
    await page.waitForFunction(() => {
      const output = document.querySelector("#survfit-preflight");
      return output && output.textContent && !output.textContent.includes("Preflight has not run yet.") &&
        !output.textContent.includes("preflight はまだ実行していません。");
    });
    const preflight = await text("#survfit-preflight");
    const preflightState = await page.evaluate(() => {
      const output = document.querySelector("#survfit-preflight");
      return {
        paragraphs: [...output.querySelectorAll("p")].map((item) => item.textContent),
        html: output.innerHTML,
      };
    });
    // the sample's data is clean (both levels chosen, no missing value): preflight shows its summary (here: no
    // blocking issue, some conditions not checkable before the run) and any findings it has, of any severity
    const hasSummary = preflightState.paragraphs.length > 0 &&
      preflightState.paragraphs.every((item) => item.trim().length > 0);
    check(locale + ": preflight displays its summary", hasSummary, preflight);
    const hasRowEstimate = /12 input rows|入力 12 行/.test(preflight);
    check(locale + ": preflight displays the 12-row exclusion estimate", hasRowEstimate, preflight);

    const firstResult = await page.locator("#survfit-result").innerText();
    check(locale + ": survfit runs after preflight", firstResult.length > 0 &&
      !/Choose the event value|打ち切り.*事象/.test(firstResult) &&
      !/needs metadata|必要です/.test(firstResult), firstResult.slice(0, 300));

    // Reverse the meaning without changing the data: the two resulting fits must differ.
    await chooseByLabel(censored, "dead");
    await chooseByLabel(event, "alive");
    await page.click("#run-survfit");
    await page.waitForFunction((previous) =>
      document.querySelector("#survfit-result")?.innerText !== previous,
      firstResult);
    const reversedResult = await page.locator("#survfit-result").innerText();
    check(locale + ": reversing the selected event level changes the fitted result",
      reversedResult.length > 0 && reversedResult !== firstResult,
      "first=" + firstResult.slice(0, 180) + "; reversed=" + reversedResult.slice(0, 180));
  }

  // The complete page, including the survfit picker and preflight messages, must fit a 360 px viewport.
  await page.setViewportSize({ width: 360, height: 740 });
  for (const locale of ["en", "ja"]) {
    await switchTo(locale);
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    check(locale + ": the sample page has no horizontal overflow at 360 px",
      widths.scroll <= widths.client, JSON.stringify(widths));
  }
  check("sample page has no uncaught browser errors", pageErrors.length === 0, pageErrors.join(" | "));
} finally {
  await browser.close();
}

process.exitCode = failures > 0 ? 1 : 0;
