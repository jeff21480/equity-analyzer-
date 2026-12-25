// Finnhub (free plan: 60 calls/min, no daily cap) – US stocks: quotes, key metrics,
// earnings dates, news. Env: FINNHUB_API_KEY (NEWS_API_KEY is accepted too).
import { cryptoBase } from "./symbols.js";

export const finnhubKey = () => process.env.FINNHUB_API_KEY || process.env.NEWS_API_KEY || "";

// US listing = no exchange suffix (or .US); not FX ("USD/CZK") and not crypto
export function isUsSymbol(sym) {
  const s = String(sym).toUpperCase();
  if (s.includes("/") || cryptoBase(s)) return false;
  const parts = s.split(".");
  return parts.length === 1 || parts[1] === "US" || (parts.length === 2 && parts[1].length === 1); // BRK.B
}
export const usBase = (sym) => String(sym).toUpperCase().replace(/\.US$/, "");

// per-instance limiter: stay under the free plan's 60 calls/min
const calls = [];
export function finnhubBudget(n = 1) {
  const now = Date.now();
  while (calls.length && now - calls[0] > 60_000) calls.shift();
  if (calls.length + n > 50) return false;
  for (let i = 0; i < n; i++) calls.push(now);
  return true;
}

export async function fh(path) {
  const key = finnhubKey();
  if (!key || !finnhubBudget()) return null;
  const r = await fetch(`https://finnhub.io/api/v1${path}${path.includes("?") ? "&" : "?"}token=${encodeURIComponent(key)}`);
  if (!r.ok) return null;
  return r.json();
}

export async function fhQuote(sym) {
  const d = await fh(`/quote?symbol=${encodeURIComponent(usBase(sym))}`);
  if (!d || !Number.isFinite(d.c) || (d.c === 0 && !d.pc)) return null;
  return {
    symbol: sym, currency: "USD", price: d.c, previousClose: d.pc,
    change: Number.isFinite(d.d) ? d.d : d.c - d.pc,
    changePct: Number.isFinite(d.dp) ? d.dp : d.pc ? ((d.c - d.pc) / d.pc) * 100 : 0,
    high: Number.isFinite(d.h) && d.h > 0 ? d.h : NaN, low: Number.isFinite(d.l) && d.l > 0 ? d.l : NaN,
    exchange: "USA", source: "finnhub",
    time: Number(d.t) > 0 ? d.t * 1000 : undefined, tz: "America/New_York",
  };
}

const pick = (m, keys) => { for (const k of keys) { const v = Number(m?.[k]); if (m?.[k] != null && Number.isFinite(v)) return v; } return null; };

// /stock/metric → the same shape as /api/stats (percentages in %, D/E in %)
export async function fhStats(sym) {
  const [d, prof] = await Promise.all([
    fh(`/stock/metric?symbol=${encodeURIComponent(usBase(sym))}&metric=all`),
    fh(`/stock/profile2?symbol=${encodeURIComponent(usBase(sym))}`).catch(() => null),
  ]);
  const m = d?.metric;
  if (!m || !Object.keys(m).length) return null;
  const de = pick(m, ["totalDebt/totalEquityQuarterly", "totalDebt/totalEquityAnnual"]);
  const mc = pick(m, ["marketCapitalization"]);
  const pe = pick(m, ["peTTM", "peBasicExclExtraTTM", "peExclExtraTTM", "peAnnual"]);
  const ps = pick(m, ["psTTM", "psAnnual"]);
  const eps = pick(m, ["epsTTM", "epsBasicExclExtraItemsTTM", "epsExclExtraItemsTTM", "epsAnnual"]);
  const pfcf = pick(m, ["pfcfShareTTM", "pfcfShareAnnual"]); // price / free cash flow per share
  // FCF/share = price / (P/FCF), price = EPS × P/E;  FCF margin = (P/S) / (P/FCF)
  const fcfPerShare = pick(m, ["freeCashFlowPerShareTTM", "fcfPerShareTTM"]) ?? (pfcf > 0 && eps != null && pe > 0 ? (eps * pe) / pfcf : null);
  const fcfMargin = pfcf > 0 && ps > 0 ? (ps / pfcf) * 100 : null;
  return {
    symbol: sym, source: "finnhub", name: prof?.name || null,
    marketCap: mc != null ? mc * 1e6 : null,
    pe,
    fpe: pick(m, ["forwardPE"]), peg: pick(m, ["pegTTM", "pegRatio"]),
    ps, pb: pick(m, ["pbQuarterly", "pbAnnual"]),
    evEbitda: pick(m, ["evEbitdaTTM", "ev/ebitdaTTM", "currentEv/ebitdaTTM"]), evSales: pick(m, ["evRevenueTTM", "currentEv/revenueTTM"]),
    roe: pick(m, ["roeTTM", "roeRfy"]), netMargin: pick(m, ["netProfitMarginTTM", "netProfitMarginAnnual"]),
    grossMargin: pick(m, ["grossMarginTTM", "grossMarginAnnual"]), fcfMargin,
    opMargin: pick(m, ["operatingMarginTTM", "operatingMarginAnnual"]),
    eps, fcfPerShare, pfcf,
    revGrowth: pick(m, ["revenueGrowthQuarterlyYoy", "revenueGrowthTTMYoy"]),
    epsGrowth: pick(m, ["epsGrowthQuarterlyYoy", "epsGrowthTTMYoy"]),
    debtToEquity: de != null ? de * 100 : null,
    currentRatio: pick(m, ["currentRatioQuarterly", "currentRatioAnnual"]),
    dividendYield: pick(m, ["currentDividendYieldTTM", "dividendYieldIndicatedAnnual"]) ?? 0,
    dividendAnnual: pick(m, ["dividendPerShareAnnual", "dividendPerShareTTM", "dividendIndicatedAnnual"]),
  };
}

// next earnings date + the last report from the past 14 days (with actual EPS / revenue once it is out)
export async function fhEarningsInfo(sym) {
  const now = new Date();
  const from = new Date(now.getTime() - 14 * 86400000);
  const to = new Date(now.getTime() + 120 * 86400000);
  const f = (x) => x.toISOString().slice(0, 10);
  const d = await fh(`/calendar/earnings?from=${f(from)}&to=${f(to)}&symbol=${encodeURIComponent(usBase(sym))}`);
  const list = Array.isArray(d?.earningsCalendar) ? d.earningsCalendar : null;
  if (!list) return undefined; // unknown (call failed / over budget)
  const today = f(now);
  const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const hourOf = (e) => (/^(bmo|amc|dmh)$/.test(String(e.hour || "")) ? e.hour : null);
  const all = list.filter((e) => e && e.date).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const reported = (e) => num(e.epsActual) != null || num(e.revenueActual) != null;
  const next = all.find((e) => e.date >= today && !reported(e)) || null;
  const last = [...all].reverse().find((e) => e.date <= today && reported(e)) || null;
  return {
    next: next ? { date: next.date, hour: hourOf(next) } : null,
    last: last ? { date: last.date, hour: hourOf(last), quarter: num(last.quarter), year: num(last.year), epsActual: num(last.epsActual), epsEstimate: num(last.epsEstimate), revenueActual: num(last.revenueActual), revenueEstimate: num(last.revenueEstimate) } : null,
  };
}
export async function fhNextEarnings(sym) {
  const r = await fhEarningsInfo(sym);
  return r === undefined ? undefined : r.next;
}
