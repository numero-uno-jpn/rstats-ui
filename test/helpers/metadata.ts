// The generated metadata and locale resources of this package (metadata/*.json, locales/*.json), read from the files.
import { readFileSync } from "node:fs";
import type { UiLocaleResource, UiMetadataIndex, UiMetadataManifest } from "../../src/index.js";
import { combineUiMetadata } from "../../src/index.js";

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL("../../" + path, import.meta.url), "utf8")) as T;

export const metadataIndex = read<UiMetadataIndex>("metadata/index.json");
const areaFiles = new Map<string, UiMetadataManifest>();
export function areaMetadata(file: string): UiMetadataManifest {
  let manifest = areaFiles.get(file);
  if (!manifest) {
    manifest = read<UiMetadataManifest>("metadata/" + file);
    areaFiles.set(file, manifest);
  }
  return manifest;
}
/** Every area file joined (all 923 functions). */
export function allMetadata(): UiMetadataManifest {
  return combineUiMetadata(...Object.values(metadataIndex.areas).map((area) => areaMetadata(area.file)));
}
/** The metadata of the files that describe these functions. */
export function metadataFor(...names: string[]): UiMetadataManifest {
  const files = new Set(names.map((name) => {
    const entry = metadataIndex.functions.find((item) => item.name === name);
    if (!entry) throw new Error("no function " + name + " in metadata/index.json");
    return entry.file;
  }));
  return combineUiMetadata(...[...files].map(areaMetadata));
}
export const englishMessages = read<UiLocaleResource>("locales/en.json");
export const japaneseMessages = read<UiLocaleResource>("locales/ja.json");
