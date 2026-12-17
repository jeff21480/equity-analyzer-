// Tone of news headlines for investors: "pos" | "neg" | "neu".
// One Claude call per batch of headlines; results are kept in memory while the function stays warm.
// Needs the Vercel env var ANTHROPIC_API_KEY – without it (or on any error) headlines simply get no tone.
import Anthropic from "@anthropic-ai/sdk";

const SYSTEM = `You rate financial news headlines for a retail investor.
For each numbered item decide how the news is likely to affect the price of the company it is about
(the ticker in brackets, if given; otherwise the main company named, or the stock market as a whole):
"pos" = good news for the stock (beats, upgrades, growth, big contracts, buybacks, dividend raise, approvals),
"neg" = bad news (misses, downgrades, lawsuits, probes, layoffs from weakness, guidance cut, dividend cut, sell-offs),
"neu" = mixed, unclear, or just general information.
Judge the substance, not the wording style.
Also give "cs": each headline translated into natural, short Czech (max ~110 characters; keep company names and tickers,
numbers in Czech format). Answer only with the JSON object.`;

const SCHEMA = {
  type: "object",
  properties: { tones: { type: "array", items: { type: "string", enum: ["pos", "neg", "neu"] } }, cs: { type: "array", items: { type: "string" } } },
  required: ["tones", "cs"],
  additionalProperties: false,
};

const memo = new Map(); // headline → tone
const csMemo = new Map(); // headline → Czech translation
// last outcome, returned by /api/news as `tone` so a missing label can be explained
export const toneStatus = { last: "not_run" };
let client = null;

const keyOf = (n) => `${n.ticker || ""}|${n.headline}`;

// items: [{ headline, summary?, ticker? }] → same order, each with `.sentiment` when known
export async function addSentiment(items) {
  // pasted keys often carry spaces, a line break or quotes → clean them up
  const key = String(process.env.ANTHROPIC_API_KEY || "").trim().replace(/^["']|["']$/g, "").trim();
  if (!key) { toneStatus.last = "no_key"; return items; }
  if (!items.length) return items;
  const todo = [];
  for (const n of items) if (n.headline && !memo.has(keyOf(n)) && !todo.some((x) => keyOf(x) === keyOf(n))) todo.push(n);
  // batches of 40, rated in parallel (a big portfolio has 100+ headlines)
  const batches = [];
  for (let i = 0; i < Math.min(todo.length, 200); i += 40) batches.push(todo.slice(i, i + 40));
  if (batches.length) {
    client ||= new Anthropic({ apiKey: key, maxRetries: 1, timeout: 20_000 });
    const res = await Promise.all(batches.map(rateBatch));
    const ok = res.filter((r) => r === "ok").length;
    toneStatus.last = ok === res.length ? `ok ${todo.length}` : `${ok}/${res.length} ok; ${res.find((r) => r !== "ok")}`;
    if (memo.size > 3000) for (const k of [...memo.keys()].slice(0, 1000)) memo.delete(k);
  }
  if (csMemo.size > 3000) for (const k of [...csMemo.keys()].slice(0, 1000)) csMemo.delete(k);
  return items.map((n) => { const k = keyOf(n); return memo.has(k) ? { ...n, sentiment: memo.get(k), ...(csMemo.get(k) ? { cs: csMemo.get(k) } : {}) } : n; });
}

async function rateBatch(todo) {
  try {
    const list = todo.map((n, i) => `${i + 1}. ${n.ticker ? `[${n.ticker}] ` : ""}${n.headline}${n.summary ? ` — ${String(n.summary).slice(0, 220)}` : ""}`).join("\n");
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 5000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: `Rate these ${todo.length} items, in order:\n${list}` }],
    });
    if (response.stop_reason === "refusal") return "refused";
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const j = JSON.parse(text), tones = j.tones || [], cs = j.cs || [];
    todo.forEach((n, i) => {
      if (["pos", "neg", "neu"].includes(tones[i])) memo.set(keyOf(n), tones[i]);
      if (typeof cs[i] === "string" && cs[i].trim() && cs.length === todo.length) csMemo.set(keyOf(n), cs[i].trim().slice(0, 200));
    });
    return "ok";
  } catch (e) {
    // the reason (never the key) is shown in the response
    return `error: ${e?.status || ""} ${String(e?.message || e).slice(0, 160)}`;
  }
}
