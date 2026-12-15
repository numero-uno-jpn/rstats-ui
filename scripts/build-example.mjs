#!/usr/bin/env node
/**
 * Build the sample app (examples/ui-generated-app) into site/ for GitHub Pages and the browser test:
 * - site/app.js: main.ts bundled with esbuild (rstats-ui from src; rStats.js left as bare imports)
 * - site/index.html: with an import map that loads rStats.js from jsDelivr, at the version the metadata describes
 * - site/metadata/*.json, site/locales/{en,ja}.json (this package's) and site/locales/catalog.json (the sample's own)
 */
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = (path) => fileURLToPath(new URL("../" + path, import.meta.url));
const app = (path) => root("examples/ui-generated-app/" + path);
const index = JSON.parse(readFileSync(root("metadata/index.json"), "utf8"));
const version = index.rstats.version;
export const CDN = `https://cdn.jsdelivr.net/npm/@numero-uno-jpn/rstats@${version}/dist/`;
const AREAS = ["causal", "descriptive", "distributions", "emmeans", "format", "io", "linalg", "locales", "mixed",
  "multivariate", "numerics", "plot", "regression", "smoothing", "special", "tests", "timeseries"];

rmSync(root("site"), { recursive: true, force: true });
mkdirSync(root("site/locales"), { recursive: true });
await build({
  entryPoints: [app("main.ts")],
  outfile: root("site/app.js"),
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  alias: { "@numero-uno-jpn/rstats-ui": root("src/index.ts") },
  external: ["@numero-uno-jpn/rstats", "@numero-uno-jpn/rstats/*"],
  logLevel: "warning",
});
const importMap = {
  imports: {
    "@numero-uno-jpn/rstats": CDN + "rstats.js",
    ...Object.fromEntries(AREAS.map((area) => [`@numero-uno-jpn/rstats/${area}`, CDN + area + ".js"])),
  },
};
const html = readFileSync(app("index.html"), "utf8").replace("<!-- IMPORT_MAP -->",
  `<script type="importmap">\n${JSON.stringify(importMap, null, 2)}\n  </script>`);
writeFileSync(root("site/index.html"), html);
cpSync(root("metadata"), root("site/metadata"), { recursive: true });
for (const locale of ["en", "ja"]) cpSync(root(`locales/${locale}.json`), root(`site/locales/${locale}.json`));
cpSync(app("locales/catalog.json"), root("site/locales/catalog.json"));
console.log(`site/: the sample app with rStats.js ${version} from ${CDN}`);
