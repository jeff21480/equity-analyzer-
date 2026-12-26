// Market data layer.
// 1) Tries the app's own server endpoint /api/quotes (Vercel function that holds
//    the data-provider API key – see /api/quotes.js).
// 2) If the endpoint is missing or not configured, falls back to DEMO prices so
//    the app stays usable. The UI shows which source is active.

import { toApi, aliasCandidates, aliasOf, pickAlias } from "../lib/symAlias.js";
import { demoQuotes, demoFx, demoFundamentals, demoHistory, demoStats, demoOhlc, demoFinancials } from "./demo.js";

let liveAvailable = null; // null = unknown, true/false after first attempt

// hints: { symbol: lastKnownPrice } – used only by the demo fallback
// "#ISIN" = a fund / bond without a market price (Erste, bank products) → never asked for live data
export const isOffline = (s) => String(s || "").startsWith("#");
const onlineOnly = (symbols) => [...new Set(symbols.filter((s) => s && !isOffline(s)))];

export async function getQuotes(symbols, hints = {}, opts = {}) {
  const list = onlineOnly(symbols);
  if (!list.length) return { source: "demo", quotes: {} };

  if (liveAvailable !== false) {
    try {
      const { api, rename } = toApi(list);
      const res = await fetch(`/api/quotes?symbols=${encodeURIComponent(api.join(","))}${opts.bulk ? "&bulk=1" : ""}`);
      const ct = res.headers.get("content-type") || "";
      if (res.status === 501 || !ct.includes("application/json")) liveAvailable = false; // no key configured
      else if (res.ok) {
        const data = await res.json();
        if (data && data.quotes && Object.keys(data.quotes).length) {
          liveAvailable = true;
          data.quotes = rename(data.quotes);
          await resolveAliases(list.filter((s) => !data.quotes[s] && !aliasOf(s) && aliasCandidates(s).length && hints[s] > 0), hints, data.quotes);
          // symbols the provider did not return (limit reached, unknown ticker) → demo values, marked as such
          const missing = list.filter((s) => !data.quotes[s]);
          const demo = missing.length ? demoQuotes(missing, hints) : {};
          return { source: missing.length ? "partial" : "live", quotes: { ...demo, ...data.quotes }, provider: data.provider, missing, error: data.error };
        }
      }
      // provider error this time (e.g. limit) – show demo now, try again on the next refresh
    } catch {
      /* network error – retry next time */
    }
  }
  return { source: "demo", quotes: demoQuotes(list, hints) };
}

// unknown broker symbols (e.g. XTB "HTZ1.US"): ask for the usual listings once and keep the one
// whose price matches the statement price
const aliasTried = new Set();
async function resolveAliases(unknown, hints, quotes) {
  const todo = unknown.filter((s) => !aliasTried.has(s));
  if (!todo.length) return;
  todo.forEach((s) => aliasTried.add(s));
  const cands = [...new Set(todo.flatMap(aliasCandidates))];
  try {
    const r = await fetch(`/api/quotes?symbols=${encodeURIComponent(cands.join(","))}`);
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return;
    const got = (await r.json())?.quotes || {};
    for (const s of todo) {
      const a = pickAlias(s, hints[s], got);
      if (a) quotes[s] = { ...got[a], symbol: s };
    }
  } catch { /* try again next app start */ }
}

// Earnings dates + dividends. Same pattern: /api/fundamentals, else demo.
let fundLive = null;
export async function getFundamentals(symbols, prices = {}) {
  const list = onlineOnly(symbols);
  if (!list.length) return { source: "demo", data: {} };
  if (fundLive !== false) {
    try {
      const res = await fetch(`/api/fundamentals?symbols=${encodeURIComponent(list.join(","))}`);
      const ct = res.headers.get("content-type") || "";
      if (res.ok && ct.includes("application/json")) {
        const data = await res.json();
        if (data && data.data) {
          fundLive = true;
          // symbols the provider has no data for (e.g. European listings on the free plan) → dividend estimate, marked demo;
          // never a made-up earnings date (it moved every day and raised false "brzy zveřejní výsledky" alerts)
          const missing = list.filter((s) => !data.data[s]);
          const est = demoFundamentals(missing, prices);
          for (const k of Object.keys(est)) est[k].nextEarnings = null;
          return { source: missing.length ? "partial" : "live", data: { ...est, ...data.data } };
        }
      }
      fundLive = false;
    } catch {
      fundLive = false;
    }
  }
  return { source: "demo", data: demoFundamentals(list, prices) };
}

// Company news headlines (live only – no demo headlines are invented).
let newsLive = null;
export async function getNews(symbols) {
  const list = onlineOnly(symbols);
  if (!list.length || newsLive === false) return {};
  try {
    const res = await fetch(`/api/news?symbols=${encodeURIComponent(list.join(","))}`);
    const ct = res.headers.get("content-type") || "";
    if (res.ok && ct.includes("application/json")) {
      const data = await res.json();
      newsLive = true;
      return data.news || {};
    }
  } catch {
    /* fall through */
  }
  newsLive = false;
  return {};
}

// General market headlines of the day (live only).
export async function getMarketNews() {
  try {
    const res = await fetch("/api/news?market=1");
    const ct = res.headers.get("content-type") || "";
    if (res.ok && ct.includes("application/json")) return (await res.json()).market || [];
  } catch {
    /* not configured */
  }
  return [];
}

// Company logos (live only). Cached in memory for the session.
const logoCache = {};
let logoLive = null;
export async function getLogos(symbols) {
  const missing = [...new Set(symbols.filter((x) => x && !isOffline(x) && !(x in logoCache)))];
  if (missing.length && logoLive !== false) {
    try {
      const res = await fetch(`/api/logo?symbols=${encodeURIComponent(missing.join(","))}`);
      const ct = res.headers.get("content-type") || "";
      if (res.ok && ct.includes("application/json")) {
        const d = await res.json();
        logoLive = true;
        for (const sym of missing) if (d.logos?.[sym]) logoCache[sym] = d.logos[sym]; // not found → ask again next time
      } else logoLive = false;
    } catch {
      logoLive = false;
    }
  }
  return Object.fromEntries(symbols.map((x) => [x, logoCache[x] || null]));
}

// Links to public news pages for a symbol (work without any data provider).
export function newsLinks(symbol) {
  const [base, suffix] = String(symbol).toUpperCase().split(".");
  const yahooSuffix = { DE: ".DE", NL: ".AS", UK: ".L", FR: ".PA", PL: ".WA", CZ: ".PR" }[suffix] || "";
  return {
    yahoo: `https://finance.yahoo.com/quote/${encodeURIComponent(base + yahooSuffix)}/news`,
    google: `https://news.google.com/search?q=${encodeURIComponent(base + " stock")}`,
  };
}

// ~1 month of daily closes per symbol (for sparklines). /api/history, else demo.
let histLive = null;
export async function getHistory(symbols, prices = {}, days = 22) {
  const list = onlineOnly(symbols);
  if (!list.length) return {};
  if (histLive !== false) {
    try {
      const { api, rename } = toApi(list);
      const res = await fetch(`/api/history?symbols=${encodeURIComponent(api.join(","))}&days=${days}`);
      const ct = res.headers.get("content-type") || "";
      if (res.ok && ct.includes("application/json")) {
        const d = await res.json();
        if (d && d.history) { histLive = true; return rename(d.history); }
      }
      histLive = false;
    } catch {
      histLive = false;
    }
  }
  return demoHistory(list, prices, days);
}

// Daily candles [o, h, l, c] per symbol. /api/history?ohlc=1, else demo.
let ohlcLive = null;
export async function getOhlc(symbols, prices = {}, days = 22) {
  const list = onlineOnly(symbols);
  if (!list.length) return {};
  if (ohlcLive !== false) {
    try {
      const { api, rename } = toApi(list);
      const res = await fetch(`/api/history?ohlc=1&symbols=${encodeURIComponent(api.join(","))}&days=${days}`);
      const ct = res.headers.get("content-type") || "";
      if (res.ok && ct.includes("application/json")) {
        const d = await res.json();
        if (d && d.ohlc) { ohlcLive = true; return rename(d.ohlc); }
      }
      ohlcLive = false;
    } catch {
      ohlcLive = false;
    }
  }
  return demoOhlc(list, prices, days);
}

// Exchange label from a broker symbol suffix (until live data provides it).
export function exchangeOf(symbol, quote) {
  if (quote?.exchange) return quote.exchange;
  if (/[-/](USDT?|EUR)$/i.test(String(symbol)) || /^(CCC|CCY)$/i.test(String(quote?.exchange || ""))) return "Krypto";
  const suffix = (String(symbol).split(".")[1] || "").toUpperCase();
  return { DE: "XETRA", NL: "Euronext", UK: "LSE", FR: "Euronext", PL: "GPW", CZ: "BCPP", DK: "Nasdaq CPH" }[suffix] || "USA";
}

// SEC data (13F superinvestors, Form 4 insiders) – live only, never invented.
export async function getSuperinvestor(cik) {
  const r = await fetch(`/api/superinvestors?cik=${encodeURIComponent(cik)}`);
  const ct = r.headers.get("content-type") || "";
  if (!ct.includes("application/json")) return { error: "not_configured" };
  const d = await r.json();
  return r.ok ? d : { error: d.error || "failed" };
}
// Fast filings of tracked investors (13D/13G stakes, Form 4 trades) – live only.
export async function getFresh(ciks) {
  const out = {};
  for (let i = 0; i < ciks.length; i += 5) {
    const r = await fetch(`/api/superinvestors?ciks=${encodeURIComponent(ciks.slice(i, i + 5).join(","))}`);
    const ct = r.headers.get("content-type") || "";
    if (!ct.includes("application/json")) return { error: "not_configured" };
    const d = await r.json();
    if (!r.ok) return { error: d.error || "failed" };
    Object.assign(out, d.fresh || {});
  }
  return { fresh: out };
}
export async function getInsiders(tickers) {
  const out = {};
  for (let i = 0; i < tickers.length; i += 5) {
    const r = await fetch(`/api/insiders?tickers=${encodeURIComponent(tickers.slice(i, i + 5).join(","))}`);
    const ct = r.headers.get("content-type") || "";
    if (!ct.includes("application/json")) return { error: "not_configured" };
    const d = await r.json();
    if (!r.ok) return { error: d.error || "failed" };
    Object.assign(out, d.insiders || {});
  }
  return { insiders: out };
}

// Key statistics for the stock detail. /api/stats, else demo (marked demo: true).
let statsLive = null;
const STATS_MEMO = new Map(); // symbol → { at, p } – the detail and the revenue flow share one request
export function getStats(symbol, price, name) {
  const k = String(symbol).toUpperCase(), c = STATS_MEMO.get(k);
  if (c && Date.now() - c.at < 10 * 60_000) return c.p;
  const p = loadStats(symbol, price, name).then((d) => { if (!d || d.demo) STATS_MEMO.delete(k); return d; });
  STATS_MEMO.set(k, { at: Date.now(), p });
  return p;
}
async function loadStats(symbol, price, name) {
  if (statsLive !== false && !isOffline(symbol)) {
    // a failed attempt (slow start of the server, a dropped connection) is tried once more; only a missing
    // API (local preview without a server) switches to demo numbers – never a single hiccup for the whole session
    for (let i = 0; i < 2; i++) {
      try {
        const r = await fetch(`/api/stats?symbol=${encodeURIComponent(symbol)}${name ? `&name=${encodeURIComponent(name)}` : ""}`);
        const ct = r.headers.get("content-type") || "";
        if (r.ok && ct.includes("application/json")) { statsLive = true; return await r.json(); }
        if (r.status === 404 && !ct.includes("application/json") && statsLive !== true) { statsLive = false; break; }
        if (ct.includes("application/json")) break; // 501 not_configured / not covered for this symbol
      } catch { /* retry */ }
      await new Promise((ok) => setTimeout(ok, 1200));
    }
  }
  return demoStats(symbol, price);
}

let finLive = null;
export async function getFinancials(symbol, price, period = "annual", name) {
  if (finLive !== false && !isOffline(symbol)) {
    try {
      const r = await fetch(`/api/financials?symbol=${encodeURIComponent(symbol)}&period=${period}`);
      const ct = r.headers.get("content-type") || "";
      if (r.ok && ct.includes("application/json")) { finLive = true; return await r.json(); }
      if (r.status === 501 || !ct.includes("application/json")) finLive = false;
    } catch { /* below */ }
  }
  // no statements from the provider → the last 12 months from the real key statistics (the same numbers as
  // the company health above), so the flow never contradicts them; made-up demo numbers only without any data
  const st = await getStats(symbol, price, name).catch(() => null);
  const rev = st && !st.demo && st.marketCap > 0 && st.ps > 0 ? st.marketCap / st.ps : null;
  if (rev && Number.isFinite(st.netMargin)) {
    const gross = Number.isFinite(st.grossMargin) ? rev * st.grossMargin / 100 : null;
    const net = rev * st.netMargin / 100;
    const opInc = Number.isFinite(st.opMargin) ? rev * st.opMargin / 100 : null;
    return {
      symbol, currency: "USD", period: "ttm", ttm: true, segments: null,
      periods: [{ date: "TTM", revenue: rev, costOfRevenue: gross != null ? rev - gross : null, grossProfit: gross,
        rnd: null, sga: null, otherOpex: null, operatingIncome: opInc ?? net, tax: opInc != null ? opInc - net : null, netIncome: net }],
    };
  }
  return demoFinancials(symbol, price, period);
}

// FX pairs quoted alongside stocks (CZK per unit) – live when a data key is set, demo otherwise.
export const FX_PAIRS = ["USD/CZK", "EUR/CZK", "GBP/CZK"];
let fxNow = null, fxPrev = null, fxLive = new Set(); // fxLive = currencies with a real (not demo) rate
export function setFxFromQuotes(quotes) {
  const now = {}, prev = {};
  for (const pair of FX_PAIRS) {
    const q = quotes[pair], c = pair.split("/")[0];
    if (q && !q.demo && Number.isFinite(q.price) && q.price > 0) { now[c] = q.price; prev[c] = Number.isFinite(q.previousClose) && q.previousClose > 0 ? q.previousClose : q.price; }
  }
  if (Object.keys(now).length) { fxNow = { ...demoFx(), ...now }; fxPrev = { ...demoFx(), ...prev }; fxLive = new Set(Object.keys(now)); }
}
export const hasQuotedFx = (c) => !!(fxNow && c && fxLive.has(c));
// rate from yesterday's close (for the daily currency effect)
export function fxPrevRate(from, to) { return fxRate(from, to, fxPrev || undefined); }

// FX: rate to convert 1 unit of `from` into `to`.
export function fxRate(from, to, fxTable) {
  if (!from || !to || from === to) return 1;
  const t = fxTable || fxNow || demoFx();
  // table is quoted against CZK
  const a = from === "CZK" ? 1 : t[from];
  const b = to === "CZK" ? 1 : t[to];
  if (!a || !b) return NaN;
  return a / b;
}

// Maps a broker symbol (e.g. "RRU.DE", "META") to the symbol used for quotes.
// For now a plain mapping; exchange-specific symbols get resolved server-side.
export function quoteSymbol(position) {
  return position.brokerSymbol || position.ticker;
}
