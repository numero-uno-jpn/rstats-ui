import type { UiLevelListCount, UiLevelListMetadata, UiScalar } from "./types.js";
export function levelValueKey(value: unknown): string | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return Object.is(value, -0) ? "0" : Number(value.toPrecision(15)).toString();
  return undefined;
}
export function distinctLevelValues(input: unknown): readonly UiScalar[] {
  if (input === null || input === undefined || typeof input !== "object" ||
      typeof (input as { length?: unknown }).length !== "number") return [];
  const seen = new Set<string>(), result: UiScalar[] = [];
  for (const value of Array.from(input as ArrayLike<unknown>)) {
    const key = levelValueKey(value);
    if (key === undefined || seen.has(key)) continue;
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") continue;
    seen.add(key); result.push(value);
  }
  return result;
}
export function defaultBinaryLevels(candidates: readonly UiScalar[]): readonly UiScalar[] | undefined {
  if (candidates.length !== 2) return undefined;
  const keys = candidates.map(levelValueKey);
  if (keys.includes("0") && keys.includes("1")) return [candidates[keys.indexOf("0")]!, candidates[keys.indexOf("1")]!];
  if (keys.includes("FALSE") && keys.includes("TRUE")) return [candidates[keys.indexOf("FALSE")]!, candidates[keys.indexOf("TRUE")]!];
  return undefined;
}
export function expectedLevelCount(count: UiLevelListCount): { min: number; max?: number; label: string } {
  return typeof count === "number" ? { min: count, max: count, label: "exactly " + count } :
    { min: count.min, label: "at least " + count.min };
}
export function validateLevelListValue(config: UiLevelListMetadata, value: unknown, candidates?: readonly UiScalar[]): string | undefined {
  if (!Array.isArray(value)) return "not-array";
  const expected = expectedLevelCount(config.count);
  if (value.length < expected.min || (expected.max !== undefined && value.length !== expected.max)) return "count";
  const keys = value.map(levelValueKey);
  if (keys.some((key) => key === undefined) || new Set(keys).size !== keys.length) return "duplicate-or-missing";
  if (value.some((item) => typeof item !== "string" && typeof item !== "number" && typeof item !== "boolean")) return "type";
  if (candidates) {
    const candidateKeys = new Set(candidates.map(levelValueKey));
    if (keys.some((key) => !candidateKeys.has(key!))) return "unlisted";
    if (config.meaning === "binary" && keys.length !== candidateKeys.size) return "unlisted";
    if (config.meaning !== "binary" && keys.length !== candidateKeys.size) return "incomplete";
  }
  return undefined;
}
