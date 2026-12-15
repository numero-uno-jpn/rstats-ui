// Every public function of rStats.js (the published package, a devDependency) in one object, by name: the root entry
// and every subpath entry (a function exported by several entries is the same function).
import * as root from "@numero-uno-jpn/rstats";
import * as causal from "@numero-uno-jpn/rstats/causal";
import * as descriptive from "@numero-uno-jpn/rstats/descriptive";
import * as distributions from "@numero-uno-jpn/rstats/distributions";
import * as emmeans from "@numero-uno-jpn/rstats/emmeans";
import * as format from "@numero-uno-jpn/rstats/format";
import * as io from "@numero-uno-jpn/rstats/io";
import * as linalg from "@numero-uno-jpn/rstats/linalg";
import * as locales from "@numero-uno-jpn/rstats/locales";
import * as mixed from "@numero-uno-jpn/rstats/mixed";
import * as multivariate from "@numero-uno-jpn/rstats/multivariate";
import * as numerics from "@numero-uno-jpn/rstats/numerics";
import * as plot from "@numero-uno-jpn/rstats/plot";
import * as regression from "@numero-uno-jpn/rstats/regression";
import * as smoothing from "@numero-uno-jpn/rstats/smoothing";
import * as special from "@numero-uno-jpn/rstats/special";
import * as tests from "@numero-uno-jpn/rstats/tests";
import * as timeseries from "@numero-uno-jpn/rstats/timeseries";

export const entries = {
  ".": root, "./causal": causal, "./descriptive": descriptive, "./distributions": distributions, "./emmeans": emmeans,
  "./format": format, "./io": io, "./linalg": linalg, "./locales": locales, "./mixed": mixed,
  "./multivariate": multivariate, "./numerics": numerics, "./plot": plot, "./regression": regression,
  "./smoothing": smoothing, "./special": special, "./tests": tests, "./timeseries": timeseries,
} as const;

export const rstats = {
  ...root, ...causal, ...descriptive, ...distributions, ...emmeans, ...format, ...io, ...linalg, ...locales, ...mixed,
  ...multivariate, ...numerics, ...plot, ...regression, ...smoothing, ...special, ...tests, ...timeseries,
};

/** The function of that name exported by the given subpath (or by any entry). */
export function rstatsFunction(name: string, subpaths: readonly string[] = []): ((...args: unknown[]) => unknown) | undefined {
  for (const subpath of [...subpaths, ...Object.keys(entries)]) {
    const entry = (entries as Record<string, Record<string, unknown>>)[subpath];
    const value = entry?.[name];
    if (typeof value === "function") return value as (...args: unknown[]) => unknown;
  }
  return undefined;
}
