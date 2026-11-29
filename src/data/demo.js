// DEMO market data – used until a real data provider is connected.
// Prices drift slightly over time so the UI looks "live", but they are NOT real.

const BASE = {
  AAPL: 228, MSFT: 520, NVDA: 190, META: 605, GOOGL: 284, AMZN: 222, TSLA: 330, AVGO: 300,
  TSM: 360, ASML: 1250, "ASML.NL": 1244, NOW: 102, AMR: 142, NU: 11.6, HOOD: 78, KSPI: 90.6,
  BMNR: 19.3, MSTR: 129, CVNA: 71, ARKK: 8.1, "ARKK.UK": 8.13, MELI: 1520, SOFI: 16, AGNC: 8.8,
  HTZ1: 1.73, IREN: 18.4, "RRU.DE": 14.6, "HY9H.DE": 770, "1YD.DE": 265.7, PLTR: 160, AMD: 165,
  NFLX: 1150, KO: 69, JNJ: 175, JPM: 290, V: 345, MA: 570, XOM: 112, WMT: 98, COST: 940,
};

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  // final avalanche mix so similar strings ("d1", "d2") give unrelated values
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

export function demoQuotes(symbols, hints = {}) {
  const now = Date.now();
  const minute = Math.floor(now / 60000);
  const day = new Date().toISOString().slice(0, 10);
  const out = {};
  for (const sym of symbols) {
    const key = sym.toUpperCase();
    const base = (Number.isFinite(hints[sym]) && hints[sym] > 0 ? hints[sym] : null) ?? BASE[key] ?? BASE[key.replace(/\.(US|DE|NL|UK)$/, "")] ?? 20 + hash(key) * 200;
    const isFx = key.includes("/");
    const dayMove = (hash(key + day) - 0.5) * (isFx ? 0.012 : 0.06); // ±3 % per day (FX ±0.6 %)
    const wiggle = (hash(key + minute) - 0.5) * 0.004;
    const prev = base;
    const price = +(prev * (1 + dayMove + wiggle)).toFixed(2);
    out[sym] = {
      symbol: sym,
      price,
      previousClose: prev,
      change: price - prev,
      changePct: ((price - prev) / prev) * 100,
      currency: isFx ? key.split("/")[1] : /\.(DE|NL|FR)$/.test(key) ? "EUR" : "USD",
      demo: true,
    };
  }
  return out;
}

// CZK per 1 unit (approximate, DEMO only)
export function demoFx() {
  return { USD: 21.54, EUR: 24.19, GBP: 28.3, PLN: 5.7, CHF: 26.0, CZK: 1 };
}

// DEMO fundamentals (earnings dates, dividends) – NOT real data.
// Approximate forward dividend yields (%) for a few well-known payers.
const DEMO_YIELD = {
  KO: 2.9, PEP: 3.6, PG: 2.5, JNJ: 3.0, MCD: 2.3, XOM: 3.4, CVX: 4.3, JPM: 2.0, V: 0.7, MA: 0.5,
  AAPL: 0.4, MSFT: 0.7, AVGO: 0.8, "1YD.DE": 0.8, TSM: 1.3, META: 0.3, GOOGL: 0.3, WMT: 1.0, COST: 0.5,
  AGNC: 15.0, ASML: 0.9, "ASML.NL": 0.9, "RRU.DE": 0.6, O: 5.5, ABBV: 3.3, MRK: 3.5, PM: 3.4, MO: 6.8,
  NVDA: 0.03, SCHD: 3.6, VOO: 1.2, SPY: 1.2, VUSA: 1.1,
};

export function demoFundamentals(symbols, prices = {}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const addDays = (d) => new Date(today.getTime() + d * 86400000).toISOString().slice(0, 10);
  const out = {};
  for (const sym of symbols) {
    const key = sym.toUpperCase();
    const y = DEMO_YIELD[key] ?? DEMO_YIELD[key.replace(/\.(US|DE|NL|UK)$/, "")] ?? 0;
    const price = prices[sym];
    const earningsIn = Math.floor(hash(key + "earn") * 85) + 1;
    const exIn = Math.floor(hash(key + "ex") * 40) + 2;
    const freq = key === "AGNC" ? 12 : 4;
    const annual = y > 0 && Number.isFinite(price) ? (price * y) / 100 : NaN;
    out[sym] = {
      symbol: sym,
      nextEarnings: addDays(earningsIn),
      dividendYield: y || 0,
      dividendAnnual: annual, // per share, quote currency
      dividendPerPayment: Number.isFinite(annual) ? annual / freq : NaN,
      frequency: y > 0 ? freq : 0,
      exDate: y > 0 ? addDays(exIn) : null,
      payDate: y > 0 ? addDays(exIn + 14) : null,
      demo: true,
    };
  }
  return out;
}

// DEMO daily closes for the last ~month (22 trading days), ending at `price`.
export function demoHistory(symbols, prices = {}, days = 22) {
  const out = {};
  for (const sym of symbols) {
    const key = sym.toUpperCase();
    const end = prices[sym];
    if (!Number.isFinite(end)) continue;
    const drift = (hash(key + "m") - 0.5) * 0.25 * Math.sqrt(days / 22); // trend over the period
    const pts = [];
    let v = 1;
    for (let i = 0; i < days; i++) {
      v *= 1 + drift / days + (hash(key + "d" + i) - 0.5) * 0.022;
      pts.push(v);
    }
    const k = end / pts[pts.length - 1];
    out[sym] = pts.map((p) => +(p * k).toFixed(4));
  }
  return out;
}

// DEMO key statistics – NOT real company data (shape matches /api/stats).
export function demoStats(symbol, price) {
  const k = String(symbol).toUpperCase();
  const r = (salt, a, b) => a + hash(k + salt) * (b - a);
  const pe = r("pe", 10, 45);
  const eps = Number.isFinite(price) ? price / pe : r("eps", 1, 10);
  return {
    symbol, demo: true,
    pe, fpe: pe * r("f", 0.8, 1.0), peg: r("peg", 0.7, 3.2), ps: r("ps", 1, 14), pb: r("pb", 1.5, 30),
    evEbitda: r("ev", 6, 32), evSales: r("evs", 1, 13),
    roe: r("roe", -5, 60), netMargin: r("nm", -5, 32), grossMargin: r("gm", 20, 75), fcfMargin: r("fm", -3, 30),
    eps, fcfPerShare: eps * r("fps", 0.6, 1.3), revGrowth: r("rg", -5, 35), epsGrowth: r("eg", -15, 45),
    debtToEquity: r("de", 5, 220), currentRatio: r("cr", 0.6, 3), marketCap: null,
  };
}

// DEMO daily candles [open, high, low, close] ending at `price`.
export function demoOhlc(symbols, prices = {}, days = 22) {
  const closes = demoHistory(symbols, prices, days + 1);
  // trading dates (weekdays) ending today
  const dates = [];
  const d = new Date();
  while (dates.length < days) { if (d.getDay() % 6 !== 0) dates.unshift(d.toISOString().slice(0, 10)); d.setDate(d.getDate() - 1); }
  const out = {};
  for (const [sym, c] of Object.entries(closes)) {
    const key = sym.toUpperCase();
    out[sym] = c.slice(1).map((close, i) => {
      const open = c[i] * (1 + (hash(key + "o" + i) - 0.5) * 0.006);
      const hi = Math.max(open, close) * (1 + hash(key + "h" + i) * 0.012);
      const lo = Math.min(open, close) * (1 - hash(key + "l" + i) * 0.012);
      const baseVol = 2e6 + hash(key + "vol") * 4e7;
      const vol = Math.round(baseVol * (0.5 + hash(key + "v" + i) + Math.abs(close / c[i] - 1) * 20));
      return [+open.toFixed(4), +hi.toFixed(4), +lo.toFixed(4), close, dates[i], vol];
    });
  }
  return out;
}

// DEMO income statements – NOT real company data (shape matches /api/financials).
export function demoFinancials(symbol, price, period = "annual") {
  const k = String(symbol).toUpperCase();
  const r = (salt, a, b) => a + hash(k + salt) * (b - a);
  const st = demoStats(symbol, price);
  const yearRev = r("rev", 4e9, 3.5e11);
  const growth = st.revGrowth / 100;
  const now = new Date();
  const periods = [];
  for (let i = 4; i >= 0; i--) {
    let revenue, date;
    if (period === "quarterly") {
      const q = new Date(now.getFullYear(), now.getMonth() - 3 * (i + 1), 1);
      const qn = Math.floor(q.getMonth() / 3);
      date = `${q.getFullYear()}-${String(qn * 3 + 3).padStart(2, "0")}-30`;
      revenue = (yearRev / 4) * Math.pow(1 + growth, -i / 4) * (0.9 + hash(k + "qs" + qn) * 0.2);
    } else {
      date = `${now.getFullYear() - 1 - i}-12-31`;
      revenue = yearRev * Math.pow(1 + growth, -i);
    }
    const gm = Math.min(0.85, Math.max(0.15, st.grossMargin / 100 + (hash(k + "g" + i) - 0.5) * 0.04));
    const nm = Math.min(gm - 0.03, st.netMargin / 100 + (hash(k + "n" + i) - 0.5) * 0.04);
    const gross = revenue * gm, net = revenue * nm;
    const tax = Math.max(0, net) * r("tax", 0.12, 0.24);
    const opInc = net + tax + revenue * r("oth", -0.01, 0.02);
    const opex = gross - opInc;
    const rnd = opex * r("rnd", 0.15, 0.6), sga = opex * r("sga", 0.3, 0.7) * (1 - rnd / opex);
    periods.push({ date, revenue, costOfRevenue: revenue - gross, grossProfit: gross, rnd, sga, otherOpex: Math.max(0, opex - rnd - sga), operatingIncome: opInc, tax, netIncome: net });
  }
  const nSeg = 2 + Math.floor(hash(k + "ns") * 3);
  const w = Array.from({ length: nSeg }, (_, i) => 0.3 + hash(k + "sw" + i));
  const sw = w.reduce((a, b) => a + b, 0);
  const last = periods[periods.length - 1].revenue;
  const names = ["Hlavní produkty", "Služby", "Licence a předplatné", "Ostatní"];
  return { symbol, demo: true, currency: null, period, periods, segments: w.map((x, i) => ({ name: names[i], value: (x / sw) * last })) };
}
