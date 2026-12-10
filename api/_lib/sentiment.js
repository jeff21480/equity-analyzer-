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
Judge the substance, not the wording style. Answer only with the JSON object.`;

const SCHEMA = {
  type: "object",
  properties: { tones: { type: "array", items: { type: "string", enum: ["pos", "neg", "neu"] } } },
  required: ["tones"],
  additionalProperties: false,
};

const memo = new Map(); // headline → tone
let client = null;

const keyOf = (n) => `${n.ticker || ""}|${n.headline}`;

// items: [{ headline, summary?, ticker? }] → same order, each with `.sentiment` when known
export async function addSentiment(items) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || !items.length) return items;
  const todo = [];
  for (const n of items) if (n.headline && !memo.has(keyOf(n)) && !todo.some((x) => keyOf(x) === keyOf(n))) todo.push(n);
  if (todo.length) {
    try {
      client ||= new Anthropic({ apiKey: key, maxRetries: 1, timeout: 20_000 });
      const list = todo.slice(0, 60).map((n, i) => `${i + 1}. ${n.ticker ? `[${n.ticker}] ` : ""}${n.headline}${n.summary ? ` — ${String(n.summary).slice(0, 220)}` : ""}`).join("\n");
      const response = await client.beta.messages.create({
        model: "claude-opus-5-5",
        max_tokens: 2000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
        system: SYSTEM,
        messages: [{ role: "user", content: `Rate these ${Math.min(todo.length, 60)} items, in order:\n${list}` }],
      });
      if (response.stop_reason !== "refusal") {
        const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
        const tones = JSON.parse(text).tones || [];
        todo.slice(0, 60).forEach((n, i) => { if (["pos", "neg", "neu"].includes(tones[i])) memo.set(keyOf(n), tones[i]); });
        if (memo.size > 3000) for (const k of [...memo.keys()].slice(0, 1000)) memo.delete(k);
      }
    } catch {
      /* no tone this time */
    }
  }
  return items.map((n) => (memo.has(keyOf(n)) ? { ...n, sentiment: memo.get(keyOf(n)) } : n));
}
