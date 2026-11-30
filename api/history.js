// Vercel serverless function: GET /api/history?symbols=AAPL,META
// Daily closes for the last ~month (oldest → newest) for sparklines.
// Same env vars as /api/quotes. Untested until a key is configured.
import { toProviderSymbol } from "./_lib/symbols.js";
import { isPaidPlan, tdBudget } from "./quotes.js";

// daily candles change once a day → keep them 6 h per symbol; on the free plan
// (800 credits/day) fetch at most 8 new symbols per call, the rest on the next call
const CACHE = new Map(); // `${sym}|${days}` -> { at, rows }
const TTL = 6 * 3_600_000;

export default async function handler(req, res) {
  const key = process.env.DATA_API_KEY;
  if (!key) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  const symbols = String(req.query.symbols || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 60);
  const days = Math.min(1300, Math.max(5, Number(req.query.days) || 23));
  const history = {};
  const ohlc = {};
  const now = Date.now();
  const fresh = (sym) => { const c = CACHE.get(`${sym}|${days}`); return c && now - c.at < TTL ? c : null; };
  const stale = symbols.filter((s) => !fresh(s));
  const toFetch = isPaidPlan() ? stale : stale.slice(0, tdBudget(Math.min(8, stale.length)));
  await Promise.all(
    toFetch.map(async (sym) => {
      try {
        const r = await fetch(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(toProviderSymbol(sym))}&interval=1day&outputsize=${days}&apikey=${encodeURIComponent(key)}`);
        if (!r.ok) return;
        const d = await r.json();
        if (!Array.isArray(d.values)) return;
        const rows = d.values.slice().reverse();
        CACHE.set(`${sym}|${days}`, { at: now, rows: rows.map((v) => [Number(v.open), Number(v.high), Number(v.low), Number(v.close), String(v.datetime).slice(0, 10), Number(v.volume) || 0]).filter((r) => r.slice(0, 4).every(Number.isFinite)) });
      } catch {
        /* skip */
      }
    })
  );
  for (const sym of symbols) {
    const c = fresh(sym);
    if (!c) continue;
    ohlc[sym] = c.rows;
    history[sym] = c.rows.map((r) => r[3]);
  }
  const complete = symbols.every((s) => ohlc[s]);
  res.setHeader("Cache-Control", complete ? "s-maxage=3600, stale-while-revalidate=7200" : "no-store");
  res.status(200).json(req.query.ohlc ? { ohlc } : { history });
}
