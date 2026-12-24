import { cnbHandler } from "./_lib/cnb.js";
// Vercel serverless function: GET /api/history?symbols=AAPL,META
// Daily closes for the last ~month (oldest → newest) for sparklines.
// Same env vars as /api/quotes. Untested until a key is configured.
import { toProviderSymbol } from "./_lib/symbols.js";
import { isPaidPlan, tdBudget, yahooSymbol, yahooTry, SPECIAL } from "./quotes.js";

// free fallback without a key (Yahoo chart) – for what the Twelve Data plan skips or does not cover (XETRA…)
const yRange = (days) => (days <= 22 ? "1mo" : days <= 66 ? "3mo" : days <= 130 ? "6mo" : days <= 250 ? "1y" : days <= 500 ? "2y" : "5y");
function ySym(sym) {
  const y = yahooSymbol(sym);
  if (y) return y;
  const s = String(sym).toUpperCase();
  if (s.includes("/")) return null;
  const [base, suf] = s.split(".");
  return !suf ? base : suf.length === 1 ? `${base}-${suf}` : null;
}
async function yahooRows(sym, days) {
  const ys = ySym(sym);
  if (!ys) return null;
  return yahooTry(sym, ys, (y) => yahooRowsOne(y, days));
}
async function yahooRowsOne(ys, days) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ys)}?range=${yRange(days)}&interval=1d`, { headers: { "User-Agent": "Mozilla/5.0", accept: "application/json" } });
  if (!r.ok) return null;
  const res = (await r.json())?.chart?.result?.[0];
  const ts = res?.timestamp, q = res?.indicators?.quote?.[0];
  if (!Array.isArray(ts) || !q) return null;
  const rows = ts.map((t, i) => [Number(q.open?.[i]), Number(q.high?.[i]), Number(q.low?.[i]), Number(q.close?.[i]), new Date(t * 1000).toISOString().slice(0, 10), Number(q.volume?.[i]) || 0])
    .filter((x) => x.slice(0, 4).every((v) => Number.isFinite(v) && v > 0));
  return rows.length ? rows.slice(-days) : null;
}

// daily candles change once a day → keep them 6 h per symbol; on the free plan
// (800 credits/day) fetch at most 8 new symbols per call, the rest on the next call
const CACHE = new Map(); // `${sym}|${days}` -> { at, rows }
const TTL = 6 * 3_600_000;

// ?divs=1 → past dividend payments (ex-dates and amounts, last 2 years) from Yahoo – for the dividend calendar
const DIV_CACHE = new Map(); // sym -> { at, d }
async function yahooDivs(sym) {
  const ys = ySym(sym);
  if (!ys) return null;
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ys)}?range=2y&interval=1mo&events=div`, { headers: { "User-Agent": "Mozilla/5.0", accept: "application/json" } });
  if (!r.ok) return null;
  const res = (await r.json())?.chart?.result?.[0];
  if (!res) return null;
  const list = Object.values(res.events?.dividends || {})
    .map((x) => [new Date(x.date * 1000).toISOString().slice(0, 10), Number(x.amount)])
    .filter(([, a]) => Number.isFinite(a) && a > 0)
    .sort((a, b) => a[0].localeCompare(b[0]));
  return { list, currency: res.meta?.currency, price: Number(res.meta?.regularMarketPrice) || null };
}
async function divs(req, res) {
  const symbols = String(req.query.symbols || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 40);
  const out = {};
  await Promise.all(symbols.map(async (sym) => {
    const c = DIV_CACHE.get(sym);
    if (c && Date.now() - c.at < 12 * 3_600_000) { out[sym] = c.d; return; }
    try { const d = await yahooDivs(sym); if (d) { DIV_CACHE.set(sym, { at: Date.now(), d }); out[sym] = d; } } catch { /* skip */ }
  }));
  res.setHeader("Cache-Control", "s-maxage=21600, stale-while-revalidate=43200");
  res.status(200).json({ divs: out });
}

export default async function handler(req, res) {
  // ČNB daily exchange rates for the tax summary (kept here: the Hobby plan allows 12 functions)
  if (req.query.cnb) return cnbHandler(req, res);
  if (req.query.divs) return divs(req, res);
  const key = process.env.DATA_API_KEY || "";
  const symbols = String(req.query.symbols || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 60);
  const days = Math.min(1300, Math.max(5, Number(req.query.days) || 23));
  const history = {};
  const ohlc = {};
  const now = Date.now();
  const fresh = (sym) => { const c = CACHE.get(`${sym}|${days}`); return c && now - c.at < TTL ? c : null; };
  const stale = symbols.filter((s) => !fresh(s));
  // indices / commodities → Yahoo only (Twelve Data would return a stock or ETF with the same name)
  const tdStale = stale.filter((s) => !SPECIAL[s.toUpperCase()]);
  const toFetch = !key ? [] : isPaidPlan() ? tdStale : tdStale.slice(0, tdBudget(Math.min(8, tdStale.length)));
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
  // everything Twelve Data did not deliver now → Yahoo (no daily credit limit)
  const rest = symbols.filter((s) => !fresh(s)).slice(0, 60);
  if (rest.length) {
    await Promise.all(rest.map(async (sym) => {
      try { const rows = await yahooRows(sym, days); if (rows) CACHE.set(`${sym}|${days}`, { at: Date.now(), rows }); } catch { /* skip */ }
    }));
  }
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
