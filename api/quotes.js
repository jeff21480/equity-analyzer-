// Vercel serverless function: GET /api/quotes?symbols=AAPL,META,RRU.DE
//
// Keeps the data-provider API key on the server (never in the browser).
// Configure in Vercel → Project → Settings → Environment Variables:
//   DATA_PROVIDER = twelvedata      (only adapter implemented so far)
//   DATA_API_KEY  = <your key>
//
// Without DATA_API_KEY the endpoint answers 501 and the app shows DEMO prices.
// NOTE: the Twelve Data adapter is written from its public docs and has not yet
// been tested against a live key – verify on first connection.

import { toProviderSymbol } from "./_lib/symbols.js";
import { finnhubKey, isUsSymbol, fhQuote } from "./_lib/finnhub.js";

const CACHE = new Map(); // symbol -> { at, q }

async function twelveData(symbols, key) {
  const map = Object.fromEntries(symbols.map((s) => [toProviderSymbol(s), s]));
  const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(Object.keys(map).join(","))}&apikey=${encodeURIComponent(key)}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`provider HTTP ${r.status}`);
  const data = await r.json();
  if (data && data.status === "error" && data.code) throw new Error(`provider ${data.code}: ${data.message || "error"}`);
  // single symbol → object; multiple → { SYMBOL: object }
  const entries = Object.keys(map).length === 1 ? [[Object.keys(map)[0], data]] : Object.entries(data);
  const quotes = {};
  for (const [pSym, q] of entries) {
    if (!q || q.status === "error" || q.code) continue;
    const price = Number(q.close);
    const prev = Number(q.previous_close);
    if (!Number.isFinite(price)) continue;
    quotes[map[pSym] ?? pSym] = {
      symbol: map[pSym] ?? pSym,
      name: q.name,
      currency: q.currency,
      price,
      previousClose: prev,
      change: Number(q.change),
      changePct: Number(q.percent_change),
      high: Number(q.high), low: Number(q.low),
      marketOpen: q.is_market_open,
      exchange: q.exchange,
    };
  }
  return quotes;
}

// DATA_PLAN = free (default) | grow | pro … – on the free Twelve Data plan (800 credits/day)
// prices are refreshed every 20 min at most and the market map never spends credits.
export const isPaidPlan = () => /^(grow|pro|ultra|enterprise|paid|venture)$/i.test(process.env.DATA_PLAN || "");
const tdMinute = [];
// shared per-instance limiter for Twelve Data calls (free plan: 8 credits/min)
export function tdBudget(n, perMin = 8) {
  const now = Date.now();
  while (tdMinute.length && now - tdMinute[0] > 60_000) tdMinute.shift();
  const ok = Math.max(0, Math.min(n, perMin - tdMinute.length));
  for (let i = 0; i < ok; i++) tdMinute.push(now);
  return ok;
}

export default async function handler(req, res) {
  const key = process.env.DATA_API_KEY;
  const fhOn = !!finnhubKey();
  const provider = (process.env.DATA_PROVIDER || "twelvedata").toLowerCase();
  if (!key && !fhOn) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  const symbols = String(req.query.symbols || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 120);
  if (!symbols.length) {
    res.status(400).json({ error: "no_symbols" });
    return;
  }
  const bulk = !!req.query.bulk; // market map: many symbols, nice-to-have
  const paid = isPaidPlan();
  const now = Date.now();
  const stale = (s, ttl) => !(CACHE.has(s) && now - CACHE.get(s).at < ttl);
  const oldestFirst = (a, b) => (CACHE.get(a)?.at ?? -1) - (CACHE.get(b)?.at ?? -1);
  // US stocks → Finnhub (60 calls/min free), everything else (EU, FX, crypto) → Twelve Data
  const usSyms = fhOn ? symbols.filter(isUsSymbol) : [];
  const tdSyms = key ? symbols.filter((s) => !usSyms.includes(s)) : [];
  let error = null;

  const fhFetch = usSyms.filter((s) => stale(s, 60_000)).sort(oldestFirst).slice(0, bulk ? 15 : 30);
  const tdTTL = paid ? 60_000 : 20 * 60_000;
  const maxPerCall = Math.max(1, Number(process.env.DATA_MAX_PER_CALL) || 8);
  const tdStale = bulk && !paid ? [] : tdSyms.filter((s) => stale(s, tdTTL)).sort(oldestFirst);
  const tdFetch = tdStale.slice(0, tdBudget(Math.min(maxPerCall, tdStale.length), paid ? maxPerCall : 8));

  await Promise.all([
    (async () => {
      const got = await Promise.all(fhFetch.map((s) => fhQuote(s).catch(() => null)));
      got.forEach((q, i) => { if (q) CACHE.set(fhFetch[i], { at: now, q }); });
    })(),
    (async () => {
      if (!tdFetch.length) return;
      try {
        let got;
        if (provider === "twelvedata") got = await twelveData(tdFetch, key);
        else throw new Error(`unknown provider ${provider}`);
        for (const [sym, q] of Object.entries(got)) CACHE.set(sym, { at: now, q });
      } catch (e) {
        error = String(e.message || e);
      }
    })(),
  ]);

  const quotes = {};
  for (const s of symbols) if (CACHE.has(s) && now - CACHE.get(s).at < 86_400_000) quotes[s] = CACHE.get(s).q;
  const missing = symbols.filter((s) => !quotes[s]);
  if (!Object.keys(quotes).length && error) {
    res.status(502).json({ error: "provider_failed", detail: error });
    return;
  }
  res.setHeader("Cache-Control", missing.length ? "no-store" : "s-maxage=60, stale-while-revalidate=120");
  res.status(200).json({ provider: fhOn ? `${provider}+finnhub` : provider, quotes, missing, error });
}
