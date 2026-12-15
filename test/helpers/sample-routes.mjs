import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

// The sample built into site/ (npm run example:build), served to a Playwright page without a server: the page's
// origin answers with the files of site/, and rStats.js, which the page's import map loads from jsDelivr, is answered
// with the same files of the installed package (node_modules), so the tests run offline.
const root = fileURLToPath(new URL("../../site/", import.meta.url));
const packageDist = fileURLToPath(new URL("../../node_modules/@numero-uno-jpn/rstats/dist/", import.meta.url));
const rstatsVersion = JSON.parse(readFileSync(new URL("../../metadata/index.json", import.meta.url), "utf8")).rstats.version;
const installedVersion = JSON.parse(readFileSync(new URL("../../node_modules/@numero-uno-jpn/rstats/package.json", import.meta.url), "utf8")).version;
if (installedVersion !== rstatsVersion) {
  throw new Error("The installed rStats.js " + installedVersion + " is not the metadata's " + rstatsVersion);
}
const cdn = "https://cdn.jsdelivr.net/npm/@numero-uno-jpn/rstats@" + rstatsVersion + "/dist/";
export const SAMPLE_ORIGIN = "http://rstats-ui.test";
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function fulfillFile(route, base, file) {
  if (!file.startsWith(base.endsWith(sep) ? base : base + sep) || !existsSync(file) || statSync(file).isDirectory()) {
    return route.fulfill({ status: 404, contentType: "text/plain", body: "not found" });
  }
  return route.fulfill({ status: 200, contentType: mime[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
}

/** Answers the page's requests for the sample (SAMPLE_ORIGIN) and for rStats.js on jsDelivr from local files. */
export async function routeSample(page) {
  await page.route(SAMPLE_ORIGIN + "/**", (route) => {
    const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
    return fulfillFile(route, root, normalize(join(root, pathname)));
  });
  await page.route(cdn + "**", (route) => fulfillFile(route, packageDist,
    normalize(join(packageDist, new URL(route.request().url()).pathname.slice(new URL(cdn).pathname.length)))));
}
