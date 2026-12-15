/**
 * OpenRouter calls of rstats-ui (scripts/translate-locales.mjs), copied from rStats.js
 * scripts/rstats-cs/lib/openrouter.mjs (dev/ui-meta 33d92919) with its rules: the key from ~/.config/openrouter/key
 * (the first non-empty line not starting with #; never printed, logged or committed, redacted from every error text),
 * up to 3 tries, one ledger line per call with the usage and cost, JSON answers, a refusal when the answering model
 * is not the requested one, and a budget stop.
 *
 * Only the model the user allowed for rstats-ui (exact ID, no variants). max_tokens is the model's maximum output
 * (top_provider.max_completion_tokens of /api/v1/models, capped at 131072): a truncated answer wastes the call.
 * The cost of every call comes from the usage OpenRouter returns (usage.include); a ledger (one JSON line per call)
 * carries it across processes so that a budget covers a whole pilot.
 */
import { readFileSync, appendFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const MODELS = ["anthropic/claude-haiku-5.5"];
const CAP = 131072;
const REASONING = {};

const KEY = readFileSync(join(homedir(), ".config/openrouter/key"), "utf8").split("\n").map((l) => l.trim())
  .find((l) => l !== "" && !l.startsWith("#")) ?? "";
if (!/^sk-or-[\w-]+$/.test(KEY)) throw new Error("no OpenRouter key of the expected form in ~/.config/openrouter/key");
export const redact = (s) => String(s).split(KEY).join("<key>");
process.on("uncaughtException", (e) => { console.error(redact(e?.stack ?? e)); process.exit(1); });
process.on("unhandledRejection", (e) => { console.error(redact(e?.stack ?? e)); process.exit(1); });

let limits;
/** The model's maximum output tokens (capped) and prices, from the public model list (no key). */
export async function modelInfo(model) {
  if (!MODELS.includes(model)) throw new Error(`model ${model} is not one of ${MODELS.join(", ")}`);
  limits ??= (await (await fetch("https://openrouter.ai/api/v1/models")).json()).data;
  const m = limits.find((x) => x.id === model);
  if (!m) throw new Error(`model ${model} not listed by OpenRouter`);
  return { maxTokens: Math.min(CAP, m.top_provider?.max_completion_tokens ?? CAP), pricing: m.pricing };
}

/** The total cost (USD) in a ledger, optionally of one model. */
export function ledgerCost(ledger, model) {
  if (!existsSync(ledger)) return 0;
  return readFileSync(ledger, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
    .filter((r) => model === undefined || r.model === model).reduce((a, r) => a + (r.cost ?? 0), 0);
}

/**
 * One chat call answering JSON. `system` is sent as a cacheable block (Anthropic needs cache_control; the others
 * cache by prefix). Returns { json, text, usage, cost, finish, servedBy, attempts } or throws. Refuses to start when
 * the ledger's total reaches `budget`.
 */
export async function chatJson({ model, system, user, ledger, budget, tag, log }) {
  const { maxTokens } = await modelInfo(model);
  const anthropic = model.startsWith("anthropic/");
  const body = {
    model,
    messages: [
      { role: "system", content: anthropic ? [{ type: "text", text: system, cache_control: { type: "ephemeral" } }] : system },
      { role: "user", content: user },
    ],
    max_tokens: maxTokens,
    response_format: { type: "json_object" },
    usage: { include: true },
    ...(REASONING[model] ? { reasoning: REASONING[model] } : {}),
    ...(anthropic ? {} : { temperature: 0.2 }),
  };
  let last = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (budget !== undefined && ledgerCost(ledger) >= budget) throw new Error(`budget US$${budget} reached (ledger ${ledger})`);
    const t0 = Date.now();
    let res, data;
    try {
      res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", "X-Title": "rstats-ui" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(900_000),
      });
      data = await res.json().catch(() => ({}));
    } catch (e) {
      last = redact(e?.message ?? e);
      appendFileSync(log, `${new Date().toISOString()} ${tag} try=${attempt} fetch error: ${last}\n`);
      continue;
    }
    const usage = data.usage ?? {};
    const cost = typeof usage.cost === "number" ? usage.cost : 0;
    const finish = data.choices?.[0]?.finish_reason ?? "?";
    const servedBy = data.model ?? "?";
    appendFileSync(ledger, `${JSON.stringify({ time: new Date().toISOString(), tag, model, servedBy, provider: data.provider, status: res.status, attempt, finish, ms: Date.now() - t0, prompt: usage.prompt_tokens, completion: usage.completion_tokens, cached: usage.prompt_tokens_details?.cached_tokens, reasoning: usage.completion_tokens_details?.reasoning_tokens, cost })}\n`);
    if (data.model !== undefined && !String(data.model).startsWith(model)) throw new Error(`answered by ${data.model}, not ${model}`);
    if (res.status === 402 || res.status === 403) throw new Error(`OpenRouter ${res.status}: ${redact(data?.error?.message ?? "").slice(0, 160)}`);
    const text = data.choices?.[0]?.message?.content;
    if (res.ok && typeof text === "string") {
      const json = parseJson(text);
      if (json !== undefined) return { json, text, usage, cost, finish, servedBy, attempts: attempt };
      last = `unparsable answer (${text.length} chars, finish ${finish})`;
      appendFileSync(log, `${new Date().toISOString()} ${tag} try=${attempt} ${last}\n`);
      if (finish === "length") break; // the same request would be cut again
    } else {
      last = redact(JSON.stringify(data?.error ?? data)).slice(0, 300);
      appendFileSync(log, `${new Date().toISOString()} ${tag} try=${attempt} status ${res.status}: ${last}\n`);
    }
  }
  const err = new Error(`no usable answer: ${last}`);
  err.unparsable = /unparsable/.test(last);
  throw err;
}

export function parseJson(text) {
  const t = text.replace(/^\s*```(?:json)?\s*/, "").replace(/```\s*$/, "");
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) try { return JSON.parse(t.slice(a, b + 1)); } catch {}
  return undefined;
}
