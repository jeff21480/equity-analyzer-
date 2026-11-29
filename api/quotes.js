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
      marketOpen: q.is_market_open,
      exchange: q.exchange,
    };
  }
  return quotes;
}

export default async function handler(req, res) {
  const key = process.env.DATA_API_KEY;
  const provider = (process.env.DATA_PROVIDER || "twelvedata").toLowerCase();
  if (!key) {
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
  // Warm-instance cache: each symbol is fetched at most once a minute, and only
  // DATA_MAX_PER_CALL new symbols per request (free plans allow ~8 a minute).
  const now = Date.now();
  const TTL = 60_000;
  const maxPerCall = Math.max(1, Number(process.env.DATA_MAX_PER_CALL) || 8); // default = free plan limit
  // never-fetched symbols first (in the order asked), then the oldest ones – so with a
  // small plan every price is refreshed in rotation and older ones keep being shown
  const stale = symbols.filter((s) => !(CACHE.has(s) && now - CACHE.get(s).at < TTL))
    .sort((a, b) => (CACHE.get(a)?.at ?? -1) - (CACHE.get(b)?.at ?? -1));
  const toFetch = stale.slice(0, maxPerCall);
  let error = null;
  if (toFetch.length) {
    try {
      let got;
      if (provider === "twelvedata") got = await twelveData(toFetch, key);
      else throw new Error(`unknown provider ${provider}`);
      for (const [sym, q] of Object.entries(got)) CACHE.set(sym, { at: now, q });
    } catch (e) {
      error = String(e.message || e);
    }
  }
  const quotes = {};
  for (const s of symbols) if (CACHE.has(s) && now - CACHE.get(s).at < 86_400_000) quotes[s] = CACHE.get(s).q;
  const missing = symbols.filter((s) => !quotes[s]);
  if (!Object.keys(quotes).length && error) {
    res.status(502).json({ error: "provider_failed", detail: error });
    return;
  }
  res.setHeader("Cache-Control", missing.length ? "no-store" : "s-maxage=60, stale-while-revalidate=120");
  res.status(200).json({ provider, quotes, missing, error });
}
