// Vercel serverless function: GET /api/fundamentals?symbols=KO,META
// Returns next earnings date and dividend info per symbol.
// Same env vars as /api/quotes (DATA_PROVIDER, DATA_API_KEY).
// NOTE: the Twelve Data endpoints used here (/statistics, /earnings) may require
// a higher plan; written from public docs, untested until a key is configured.
import { toProviderSymbol } from "./_lib/symbols.js";
import { finnhubKey, isUsSymbol, fhStats, fhEarningsInfo } from "./_lib/finnhub.js";
import { isPaidPlan } from "./quotes.js";

const FCACHE = new Map(); // symbol -> { at, v } (12 h)
async function fhOne(sym) {
  const c = FCACHE.get(sym);
  if (c && Date.now() - c.at < (c.v?.earnNear ? 3_600_000 : 43_200_000)) return c.v; // around a report day: refresh hourly
  const [st, ei] = await Promise.all([fhStats(sym).catch(() => null), fhEarningsInfo(sym).catch(() => undefined)]);
  if (!st && ei === undefined) return null;
  const next = ei?.next, last = ei?.last || null;
  const y = st?.dividendYield || 0, annual = st?.dividendAnnual;
  const freq = y > 0 ? (sym.toUpperCase() === "AGNC" ? 12 : 4) : 0;
  const v = { symbol: sym, nextEarnings: next?.date ?? null, earningsHour: next?.hour ?? null, dividendYield: y, dividendAnnual: Number.isFinite(annual) ? annual : NaN,
    frequency: freq, dividendPerPayment: freq && Number.isFinite(annual) ? annual / freq : NaN, exDate: null, payDate: null, source: "finnhub",
    lastEarnings: last };
  // a report today / yesterday / tomorrow → short cache, so the fresh results show up the same evening
  const near = (d) => d && Math.abs(Date.parse(d + "T12:00:00Z") - Date.now()) < 1.6 * 86400000;
  v.earnNear = !!(near(next?.date) || near(last?.date) && Date.now() - Date.parse(last.date + "T12:00:00Z") < 1.6 * 86400000);
  FCACHE.set(sym, { at: Date.now(), v });
  return v;
}

async function td(path, key) {
  const r = await fetch(`https://api.twelvedata.com${path}${path.includes("?") ? "&" : "?"}apikey=${encodeURIComponent(key)}`);
  if (!r.ok) throw new Error(`provider HTTP ${r.status}`);
  return r.json();
}

async function oneSymbol(sym, key) {
  const pSym = encodeURIComponent(toProviderSymbol(sym));
  const today = new Date().toISOString().slice(0, 10);
  const [stats, earn] = await Promise.allSettled([td(`/statistics?symbol=${pSym}`, key), td(`/earnings?symbol=${pSym}`, key)]);
  const out = { symbol: sym };
  if (stats.status === "fulfilled") {
    const d = stats.value?.statistics?.dividends_and_splits || {};
    const y = Number(d.forward_annual_dividend_yield);
    out.dividendYield = Number.isFinite(y) ? (y < 1 ? y * 100 : y) : 0;
    out.dividendAnnual = Number(d.forward_annual_dividend_rate);
    out.exDate = d.ex_dividend_date || null;
    out.payDate = d.dividend_date || null;
    out.frequency = out.dividendAnnual > 0 ? 4 : 0;
    out.dividendPerPayment = out.frequency ? out.dividendAnnual / out.frequency : NaN;
  }
  if (earn.status === "fulfilled" && Array.isArray(earn.value?.earnings)) {
    const next = earn.value.earnings.map((e) => e.date).filter((d) => d >= today).sort()[0];
    out.nextEarnings = next || null;
  }
  return out;
}

export default async function handler(req, res) {
  const key = process.env.DATA_API_KEY;
  const symbols = String(req.query.symbols || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 40);
  if (finnhubKey()) {
    // Finnhub (free) for US stocks; others are left out → the app shows its estimate for them
    const us = symbols.filter(isUsSymbol).slice(0, 40);
    const got = await Promise.all(us.map((s) => fhOne(s).catch(() => null)));
    const data = Object.fromEntries(got.filter(Boolean).map((r) => [r.symbol, r]));
    const near = Object.values(data).some((r) => r.earnNear);
    res.setHeader("Cache-Control", Object.keys(data).length === symbols.length ? (near ? "s-maxage=1800, stale-while-revalidate=3600" : "s-maxage=43200, stale-while-revalidate=86400") : "no-store");
    res.status(200).json({ data });
    return;
  }
  // Twelve Data /statistics + /earnings cost many credits and are not on the free plan
  if (!key || !isPaidPlan()) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  try {
    const results = await Promise.all(symbols.map((s) => oneSymbol(s, key).catch(() => ({ symbol: s }))));
    // fundamentals change slowly → cache 12 h on Vercel's edge
    res.setHeader("Cache-Control", "s-maxage=43200, stale-while-revalidate=86400");
    res.status(200).json({ data: Object.fromEntries(results.map((r) => [r.symbol, r])) });
  } catch (e) {
    res.status(502).json({ error: "provider_failed", detail: String(e.message || e) });
  }
}
