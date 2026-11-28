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
    const dayMove = (hash(key + day) - 0.5) * 0.06; // ±3 % per day
    const wiggle = (hash(key + minute) - 0.5) * 0.004;
    const prev = base;
    const price = +(prev * (1 + dayMove + wiggle)).toFixed(2);
    out[sym] = {
      symbol: sym,
      price,
      previousClose: prev,
      change: price - prev,
      changePct: ((price - prev) / prev) * 100,
      demo: true,
    };
  }
  return out;
}

// CZK per 1 unit (approximate, DEMO only)
export function demoFx() {
  return { USD: 21.54, EUR: 24.19, GBP: 28.3, PLN: 5.7, CHF: 26.0, CZK: 1 };
}
