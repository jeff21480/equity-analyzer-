// "☀️ Ranní přehled" – the most important overnight news for each user's portfolio.
// The scheduler (/api/push?action=check) collects the headlines for ALL users' holdings plus the market
// news once, and ONE Claude call rates them (importance 1–10, tone) and writes a one-line summary in the
// languages that are needed. Every user then gets their own top 5 from that shared list, so the cost does
// not grow with the number of users. Needs FINNHUB_API_KEY (or NEWS_API_KEY) and ANTHROPIC_API_KEY.
import Anthropic from "@anthropic-ai/sdk";

const finnhubKey = () => process.env.FINNHUB_API_KEY || process.env.NEWS_API_KEY || "";
const day = (ms) => new Date(ms).toISOString().slice(0, 10);

/** company headlines (US tickers) newer than `sinceMs`, newest first, at most `per` per ticker */
export async function companyNews(symbols, sinceMs, per = 4, untilMs = Infinity) {
  const key = finnhubKey();
  if (!key) return [];
  const out = [];
  await Promise.all([...new Set(symbols)].slice(0, 40).map(async (sym) => {
    const base = String(sym).split(".")[0].toUpperCase();
    try {
      const r = await fetch(`https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(base)}&from=${day(sinceMs - 864e5)}&to=${day(Date.now())}&token=${encodeURIComponent(key)}`);
      if (!r.ok) return;
      const items = await r.json();
      (Array.isArray(items) ? items : []).filter((n) => n.datetime * 1000 >= sinceMs && n.datetime * 1000 <= untilMs && n.headline).sort((a, b) => b.datetime - a.datetime).slice(0, per)
        .forEach((n) => out.push({ ticker: base, headline: n.headline, summary: n.summary || "", url: n.url, source: n.source, time: n.datetime * 1000 }));
    } catch { /* skip */ }
  }));
  return out;
}

/** general market headlines newer than `sinceMs` */
export async function marketNews(sinceMs, max = 15, untilMs = Infinity) {
  const key = finnhubKey();
  if (!key) return [];
  try {
    const r = await fetch(`https://finnhub.io/api/v1/news?category=general&token=${encodeURIComponent(key)}`);
    const items = r.ok ? await r.json() : [];
    return (Array.isArray(items) ? items : []).filter((n) => n.datetime * 1000 >= sinceMs && n.datetime * 1000 <= untilMs && n.headline).slice(0, max)
      .map((n) => ({ ticker: "", headline: n.headline, summary: n.summary || "", url: n.url, source: n.source, time: n.datetime * 1000 }));
  } catch { return []; }
}

const LANG_NAME = { cz: "Czech", sk: "Slovak", en: "English" };
const SYSTEM = `You prepare a morning news briefing for retail investors (Czech and Slovak, beginners).
For each numbered headline (the ticker in brackets is the company a holder owns; no ticker = general market news):
- "imp": how important it is for someone who OWNS that stock (or for any stock investor, if it is market news), 1–10.
  9–10: results/guidance surprise, takeover, big lawsuit or probe, CEO exit, huge contract, dividend cut/raise, market shock (crash, rate decision, war, tariffs).
  6–8: analyst rating change with clear reason, new product with real impact, major partnership, significant regulation, unusual market moves.
  3–5: routine company news, small deals, opinion pieces with some substance.
  1–2: clickbait, lists ("3 stocks to buy"), price-recap articles, promotional or duplicate items.
- "tone": "pos" | "neg" | "neu" for the stock's price (market news: for the market).
- a short plain summary (max ~20 words) of WHAT HAPPENED, understandable without the article, in each requested language. Use the company's common name. No advice to buy or sell.
Answer only with the JSON object, items in the same order.`;

let client = null;
const memo = new Map(); // headline → rated item (the function may stay warm between runs)

/** items → same items with { imp, tone, s: { cz?, sk?, en? } } (unrated ones keep imp 0) */
export async function rateHeadlines(items, langs = ["cz"]) {
  const key = String(process.env.ANTHROPIC_API_KEY || "").trim().replace(/^["']|["']$/g, "").trim();
  if (!key || !items.length) return items.map((n) => ({ ...n, imp: 0 }));
  const L = [...new Set(langs.filter((l) => LANG_NAME[l]))];
  if (!L.length) L.push("cz");
  const mk = (n) => `${n.ticker}|${n.headline}|${L.join(",")}`;
  const todo = items.filter((n, i) => !memo.has(mk(n)) && items.findIndex((x) => mk(x) === mk(n)) === i).slice(0, 160);
  const schema = {
    type: "object",
    properties: { items: { type: "array", items: { type: "object", properties: { imp: { type: "integer" }, tone: { type: "string", enum: ["pos", "neg", "neu"] }, ...Object.fromEntries(L.map((l) => [l, { type: "string" }])) }, required: ["imp", "tone", ...L], additionalProperties: false } } },
    required: ["items"],
    additionalProperties: false,
  };
  client ||= new Anthropic({ apiKey: key, maxRetries: 1, timeout: 90_000 });
  const batches = [];
  for (let i = 0; i < todo.length; i += 40) batches.push(todo.slice(i, i + 40));
  await Promise.all(batches.map(async (b) => {
    try {
      const list = b.map((n, i) => `${i + 1}. ${n.ticker ? `[${n.ticker}] ` : ""}${n.headline}${n.summary ? ` — ${String(n.summary).slice(0, 300)}` : ""}`).join("\n");
      const r = await client.beta.messages.create({
        model: "claude-opus-5-5",
        max_tokens: 12000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema } },
        system: SYSTEM,
        messages: [{ role: "user", content: `Summaries in: ${L.map((l) => `${l} = ${LANG_NAME[l]}`).join(", ")}.\nRate these ${b.length} items, in order:\n${list}` }],
      });
      if (r.stop_reason === "refusal") return;
      const txt = r.content.find((c) => c.type === "text")?.text || "";
      const arr = JSON.parse(txt).items || [];
      b.forEach((n, i) => {
        const x = arr[i];
        if (x) memo.set(mk(n), { imp: Math.max(1, Math.min(10, Number(x.imp) || 1)), tone: x.tone, s: Object.fromEntries(L.map((l) => [l, String(x[l] || "").slice(0, 220)])) });
      });
    } catch { /* this batch stays unrated */ }
  }));
  if (memo.size > 2000) for (const k of [...memo.keys()].slice(0, 800)) memo.delete(k);
  return items.map((n) => ({ ...n, imp: 0, ...(memo.get(mk(n)) || {}) }));
}

/** the user's top `n` from the rated list: news about their holdings + important market news */
export function topForUser(rated, heldTickers, lang = "cz", n = 5) {
  const held = new Set([...heldTickers].map((t) => String(t).split(".")[0].toUpperCase()));
  const seen = new Set();
  return rated
    .filter((x) => x.imp >= 4 && x.s?.[lang] && (x.ticker ? held.has(x.ticker) : x.imp >= 6))
    .map((x) => ({ ...x, score: x.imp + (x.ticker ? 0.5 : 0) }))
    .sort((a, b) => b.score - a.score || b.time - a.time)
    .filter((x) => { const k = x.s[lang].toLowerCase().slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, n)
    .map((x) => ({ tk: x.ticker || "", s: x.s[lang], tone: x.tone, url: x.url, imp: x.imp }));
}
