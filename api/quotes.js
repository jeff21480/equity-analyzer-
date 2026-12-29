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
import { usExtSession, yahooExt, yahooExtMany } from "./_lib/extHours.js";
import { topGainers } from "./_lib/movers.js";
import { cryptoBase } from "./_lib/symbols.js";

// Free fallback without a key: Yahoo Finance chart endpoint. Used for what the free Twelve Data
// plan does not deliver (European exchanges like XETRA, FX pairs) – otherwise those got demo prices.
const YAHOO_SUFFIX = { DE: ".DE", UK: ".L", NL: ".AS", FR: ".PA", PL: ".WA", CZ: ".PR", IT: ".MI", ES: ".MC", CH: ".SW" };
// indices and commodities shown in the watchlist (Yahoo symbols)
export const SPECIAL = { SPX: "^GSPC", IXIC: "^IXIC", NDX: "^NDX", DJI: "^DJI", RUT: "^RUT", VIX: "^VIX", BRENT: "BZ=F", WTI: "CL=F", "XAU/USD": "GC=F", "XAG/USD": "SI=F", DAX: "^GDAXI", SX5E: "^STOXX50E",
  // world indices for the moving market strip
  FTSE100: "^FTSE", CAC40: "^FCHI", AEX: "^AEX", IBEX35: "^IBEX", FTSEMIB: "FTSEMIB.MI", SMI: "^SSMI", WIG20: "WIG20.WA", KOSPI: "^KS11", SSEC: "000001.SS", HSI: "^HSI", N225: "^N225" };
// no other provider has them on the free plans ("DAX" on US providers is an ETF at ~$40, not the index)
const ONLY_YAHOO = new Set(["VIX", "BRENT", "WTI", "DAX", "SX5E", "FTSE100", "CAC40", "AEX", "IBEX35", "FTSEMIB", "SMI", "WIG20", "KOSPI", "SSEC", "HSI", "N225"]);
export function yahooSymbol(sym) {
  const s = String(sym).toUpperCase();
  if (SPECIAL[s]) return SPECIAL[s];
  const coin = cryptoBase(s);
  if (coin) return `${coin}-USD`;
  if (/^[A-Z]{3}\/[A-Z]{3}$/.test(s)) return s.replace("/", "") + "=X"; // USD/CZK → USDCZK=X
  const [base, suf] = s.split(".");
  if (suf && YAHOO_SUFFIX[suf]) return base + YAHOO_SUFFIX[suf];
  // US stocks (AAPL, AAPL.US, class shares BRK.B → BRK-B) – fallback when Finnhub does not answer
  if (/^[A-Z0-9-]+$/.test(base)) {
    if (!suf || suf === "US") return base;
    if (/^[A-Z]$/.test(suf)) return `${base}-${suf}`;
  }
  return null;
}
// German listings that are not on Xetra (e.g. SK Hynix GDR "HY9H") trade only in Frankfurt / Berlin / Munich
const Y_OK = new Map(); // app symbol -> Yahoo symbol that answered
export function yahooAlts(ys) {
  if (!ys) return [];
  const m = /^(.+)\.DE$/.exec(ys);
  return m ? [ys, `${m[1]}.F`, `${m[1]}.BE`, `${m[1]}.MU`, `${m[1]}.DU`] : [ys];
}
export async function yahooTry(sym, ys, fn) {
  const known = Y_OK.get(sym);
  const list = known ? [known, ...yahooAlts(ys).filter((x) => x !== known)] : yahooAlts(ys);
  for (const y of list) {
    const out = await fn(y).catch(() => null);
    if (out) { Y_OK.set(sym, y); return out; }
  }
  return null;
}
async function yahooQuote(sym) {
  const ys = yahooSymbol(sym);
  if (!ys) return null;
  const q = await yahooTry(sym, ys, (y) => yahooQuoteOne(sym, y));
  // Xetra closes at 17:30, but German listings keep trading in Frankfurt until 22:00 (brokers show
  // those evening prices) → in the evening use the Frankfurt quote when it is newer
  if (q && /\.DE$/.test(ys) && germanEvening()) {
    const f = await yahooQuoteOne(sym, ys.replace(/\.DE$/, ".F")).catch(() => null);
    if (f && f.time && (!q.time || f.time > q.time + 5 * 60_000)) return { ...f, name: q.name || f.name, evening: true };
  }
  return q;
}
// weekday 17:30–23:00 Berlin time (Frankfurt trades until 22:00; a little slack for the last prints)
export function germanEvening(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value]));
  if (p.weekday === "Sat" || p.weekday === "Sun") return false;
  const m = Number(p.hour) * 60 + Number(p.minute);
  return m >= 17 * 60 + 30 && m < 23 * 60;
}
async function yahooQuoteOne(sym, ys) {
  const url = (h) => `https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ys)}?range=1d&interval=1d`;
  const opts = { headers: { "User-Agent": "Mozilla/5.0", accept: "application/json" } };
  let r = await fetch(url("query1"), opts).catch(() => null);
  if (!r || !r.ok) r = await fetch(url("query2"), opts).catch(() => null); // second host when the first one limits us
  if (!r || !r.ok) return null;
  const m = (await r.json())?.chart?.result?.[0]?.meta;
  const price = Number(m?.regularMarketPrice);
  if (!m || !Number.isFinite(price) || price <= 0) return null;
  const prev = Number(m.chartPreviousClose ?? m.previousClose);
  const high = Number(m.regularMarketDayHigh), low = Number(m.regularMarketDayLow);
  return {
    symbol: sym, name: m.longName || m.shortName, currency: m.currency, price,
    previousClose: Number.isFinite(prev) ? prev : NaN,
    change: Number.isFinite(prev) ? price - prev : NaN,
    changePct: Number.isFinite(prev) && prev > 0 ? (price / prev - 1) * 100 : NaN,
    high: Number.isFinite(high) && high > 0 ? high : NaN, low: Number.isFinite(low) && low > 0 ? low : NaN,
    exchange: m.exchangeName, source: "yahoo",
    // last trade (ms) + exchange time zone → the app can tell "today's move" from yesterday's close
    time: Number(m.regularMarketTime) > 0 ? Number(m.regularMarketTime) * 1000 : undefined, tz: m.exchangeTimezoneName || undefined,
  };
}

const CACHE = new Map(); // symbol -> { at, q }

// crypto → CoinGecko (the same source as the Krypto tab). One ticker can belong to several coins ("MEW-USD"
// on other providers is a tiny, rarely traded token whose stale close showed +77 % every day) – CoinGecko's
// `symbols` query returns the largest coin by market cap for each ticker, with a real 24 h change.
export async function coingeckoQuotes(symbols) {
  const bySym = {};
  for (const s of symbols) { const c = cryptoBase(s); if (c) (bySym[c.toLowerCase()] ||= []).push(s); }
  const list = Object.keys(bySym);
  if (!list.length) return {};
  const key = process.env.COINGECKO_API_KEY;
  const r = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&symbols=${encodeURIComponent(list.join(","))}&include_tokens=top&per_page=250`,
    { headers: { accept: "application/json", ...(key ? { "x-cg-demo-api-key": key } : {}) } });
  if (!r.ok) throw new Error(`CoinGecko ${r.status}`);
  const rows = await r.json();
  const best = {};
  for (const c of Array.isArray(rows) ? rows : []) {
    const k = String(c.symbol || "").toLowerCase();
    if (!bySym[k] || !(Number(c.current_price) > 0)) continue;
    if (!best[k] || (c.market_cap || 0) > (best[k].market_cap || 0)) best[k] = c;
  }
  const out = {};
  for (const [k, c] of Object.entries(best)) {
    const price = Number(c.current_price), pct = Number(c.price_change_percentage_24h);
    const prev = Number.isFinite(pct) ? price / (1 + pct / 100) : NaN;
    for (const sym of bySym[k]) out[sym] = {
      symbol: sym, name: c.name, currency: "USD", price,
      previousClose: prev, change: Number.isFinite(prev) ? price - prev : NaN, changePct: Number.isFinite(pct) ? pct : NaN,
      high: Number(c.high_24h) || NaN, low: Number(c.low_24h) || NaN, exchange: "CoinGecko", source: "coingecko",
      time: c.last_updated ? Date.parse(c.last_updated) : undefined, crypto: true,
    };
  }
  return out;
}
const EXT = new Map(); // symbol -> { at, x } pre-market / after-hours price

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
      // crypto / FX ("BTC/USD") come without a currency code → the part after the slash
      currency: q.currency || (/^[A-Z0-9]+\/([A-Z]{3})$/.test(pSym) ? pSym.split("/")[1] : undefined),
      price,
      previousClose: prev,
      change: Number(q.change),
      changePct: Number(q.percent_change),
      high: Number(q.high), low: Number(q.low),
      marketOpen: q.is_market_open,
      exchange: q.exchange,
      time: Number(q.timestamp) > 0 ? Number(q.timestamp) * 1000 : undefined,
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

// ?isin=US02079K3059,NL0010273215 → { map: { ISIN: app symbol } } (DEGIRO statements have ISINs only)
const ISIN_CACHE = new Map();
const APP_SUFFIX = Object.fromEntries(Object.entries(YAHOO_SUFFIX).map(([app, y]) => [y.slice(1), app]));
const HOME = { NL: "AS", DE: "DE", FR: "PA", GB: "L", IE: "L", CH: "SW", IT: "MI", ES: "MC", PL: "WA", CZ: "PR" };
async function isinLookup(isin) {
  if (ISIN_CACHE.has(isin)) return ISIN_CACHE.get(isin);
  const opts = { headers: { "User-Agent": "Mozilla/5.0", accept: "application/json" } };
  const url = (h) => `https://${h}.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(isin)}&quotesCount=10&newsCount=0`;
  let r = await fetch(url("query2"), opts).catch(() => null);
  if (!r || !r.ok) r = await fetch(url("query1"), opts).catch(() => null);
  const list = r && r.ok ? ((await r.json())?.quotes || []).map((q) => q.symbol).filter(Boolean) : [];
  const cc = isin.slice(0, 2);
  // US companies → the US listing; others → their home exchange, else London / Xetra, else the first hit
  const pick = (cc === "US" ? list.find((s) => !s.includes(".")) : null)
    || list.find((s) => s.endsWith(`.${HOME[cc] || "-"}`)) || list.find((s) => /\.(L|DE|AS|SW)$/.test(s)) || list[0] || null;
  let sym = null;
  if (pick) {
    const [base, suf] = pick.split(".");
    sym = !suf ? base : APP_SUFFIX[suf] ? `${base}.${APP_SUFFIX[suf]}` : null;
  }
  ISIN_CACHE.set(isin, sym);
  return sym;
}

export default async function handler(req, res) {
  if (req.query.isin) {
    const list = String(req.query.isin).split(",").map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(s)).slice(0, 40);
    const got = await Promise.all(list.map((i) => isinLookup(i).catch(() => null)));
    res.setHeader("Cache-Control", "s-maxage=86400");
    res.status(200).json({ map: Object.fromEntries(list.map((i, k) => [i, got[k]]).filter(([, v]) => v)) });
    return;
  }
  // ?movers=1 → today's top gainers of the S&P 500 / Nasdaq-100 (watchlist "Hot")
  if (req.query.movers) {
    try {
      const list = await topGainers(Number(req.query.n) || 20);
      res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
      res.status(200).json({ movers: list });
    } catch (e) {
      res.status(502).json({ error: "provider_failed", detail: String(e.message || e).slice(0, 120) });
    }
    return;
  }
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
  // German listings in the evening (17:30–23:00 Berlin): Xetra is closed, Twelve Data would keep sending
  // its 17:30 close → ask Yahoo, which takes the newer Frankfurt price (like the brokers show it)
  const eve = germanEvening();
  const deEve = (s) => eve && /\.DE$/.test(yahooSymbol(s) || "");
  const yOnly = (s) => ONLY_YAHOO.has(s.toUpperCase()) || deEve(s);
  // crypto first from CoinGecko (cached 2 min); what it does not know goes the usual way below
  const cgNeed = symbols.filter((sym) => cryptoBase(sym) && !(CACHE.get(sym)?.q?.source === "coingecko" && now - CACHE.get(sym).at < 120_000));
  if (cgNeed.length) {
    const got = await coingeckoQuotes(cgNeed).catch(() => ({}));
    for (const [sym, q] of Object.entries(got)) CACHE.set(sym, { at: now, q });
  }
  const cgOk = (sym) => CACHE.get(sym)?.q?.source === "coingecko" && now - CACHE.get(sym).at < 600_000;
  const usSyms = fhOn ? symbols.filter((s) => isUsSymbol(s) && !yOnly(s)) : [];
  const tdSyms = key ? symbols.filter((s) => !usSyms.includes(s) && !yOnly(s) && !cgOk(s)) : [];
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

  // what the paid-for providers did not deliver (fresh) → free Yahoo fallback
  const fresh = (sym) => { const c = CACHE.get(sym); return c && (c.q?.source === "yahoo" || !deEve(sym)) && Date.now() - c.at < (c.q?.source === "yahoo" ? 60_000 : tdTTL); };
  // missing ones first (they would otherwise get a demo price), then the stale ones
  const yNeed = bulk ? [] : symbols.filter((sym) => yahooSymbol(sym) && !fresh(sym)).sort((a, b) => (CACHE.has(a) ? 1 : 0) - (CACHE.has(b) ? 1 : 0)).slice(0, 60);
  if (yNeed.length) {
    const got = await Promise.all(yNeed.map((s) => yahooQuote(s).catch(() => null)));
    got.forEach((q, i) => { if (q) CACHE.set(yNeed[i], { at: Date.now(), q }); });
  }

  // US stocks before the open / after the close → the extended-hours price as well (Yahoo, refreshed every 2 min)
  // market map (bulk): many symbols → Yahoo spark in batches, then single charts for what it skipped
  const ext = usExtSession();
  if (ext) {
    const us = symbols.filter((sym) => isUsSymbol(sym) && !SPECIAL[sym.toUpperCase()] && !/[/=^]/.test(sym));
    const ttl = bulk ? 300_000 : 120_000;
    const need = us.filter((sym) => !(EXT.has(sym) && Date.now() - EXT.get(sym).at < ttl)).slice(0, bulk ? 120 : 30);
    if (bulk && need.length) {
      const ysOf = Object.fromEntries(need.map((sym) => [sym, yahooSymbol(sym) || sym]));
      const many = await yahooExtMany(Object.values(ysOf)).catch(() => ({}));
      const left = [];
      for (const sym of need) { const x = many[ysOf[sym]]; if (x) EXT.set(sym, { at: Date.now(), x }); else left.push(sym); }
      const one = left.slice(0, 25);
      const got = await Promise.all(one.map((sym) => yahooExt(ysOf[sym]).catch(() => null)));
      got.forEach((x, i) => { if (x) EXT.set(one[i], { at: Date.now(), x }); });
    } else if (need.length) {
      const got = await Promise.all(need.map((sym) => yahooExt(yahooSymbol(sym) || sym).catch(() => null)));
      got.forEach((x, i) => EXT.set(need[i], { at: Date.now(), x }));
    }
  }

  const quotes = {};
  for (const s of symbols) if (CACHE.has(s) && now - CACHE.get(s).at < 86_400_000) quotes[s] = CACHE.get(s).q;
  if (ext && bulk) for (const s of symbols) { // market map: a pre-market price is enough even without today's regular quote
    const x = EXT.get(s)?.x;
    if (!quotes[s] && x && x.session === ext && x.base > 0) quotes[s] = { symbol: s, price: x.base, prevClose: x.base, changePct: 0, currency: "USD", source: "yahoo" };
  }
  if (ext) for (const s of Object.keys(quotes)) {
    const x = EXT.get(s)?.x;
    if (x && x.session === ext && Date.now() - x.time < 6 * 3600_000) quotes[s] = { ...quotes[s], ext: x };
  }
  const missing = symbols.filter((s) => !quotes[s]);
  if (!Object.keys(quotes).length && error) {
    res.status(502).json({ error: "provider_failed", detail: error });
    return;
  }
  res.setHeader("Cache-Control", missing.length ? "no-store" : "s-maxage=60, stale-while-revalidate=120");
  res.status(200).json({ provider: fhOn ? `${provider}+finnhub` : provider, quotes, missing, error });
}
