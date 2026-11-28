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

const EXCHANGE_BY_SUFFIX = {
  US: null, // plain US ticker
  DE: "XETR",
  NL: "Euronext",
  UK: "LSE",
  FR: "Euronext",
  PL: "WSE",
  CZ: "PSE",
};

function toProviderSymbol(sym) {
  const [base, suffix] = String(sym).toUpperCase().split(".");
  if (!suffix || !(suffix in EXCHANGE_BY_SUFFIX) || EXCHANGE_BY_SUFFIX[suffix] === null) return base;
  return `${base}:${EXCHANGE_BY_SUFFIX[suffix]}`;
}

async function twelveData(symbols, key) {
  const map = Object.fromEntries(symbols.map((s) => [toProviderSymbol(s), s]));
  const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(Object.keys(map).join(","))}&apikey=${encodeURIComponent(key)}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`provider HTTP ${r.status}`);
  const data = await r.json();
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
  try {
    let quotes;
    if (provider === "twelvedata") quotes = await twelveData(symbols, key);
    else throw new Error(`unknown provider ${provider}`);
    // cache on Vercel's edge for 60 s → fewer paid API calls
    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=120");
    res.status(200).json({ provider, quotes });
  } catch (e) {
    res.status(502).json({ error: "provider_failed", detail: String(e.message || e) });
  }
}
