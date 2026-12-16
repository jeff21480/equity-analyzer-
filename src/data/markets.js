import { dayInfo, localDate } from "./holidays.js";

// Market strip: major indices, crypto, gold.
// `symbol` is what /api/quotes receives; `demo` is an illustrative DEMO level only.
export const MARKETS = [
  { id: "spx", label: "S&P 500", symbol: "SPX", demo: 6850 },
  { id: "ndx", label: "Nasdaq", symbol: "IXIC", demo: 23200 },
  { id: "dji", label: "Dow Jones", symbol: "DJI", demo: 47500 },
  { id: "rut", label: "Russell 2000", symbol: "RUT", demo: 2450 },
  { id: "vix", label: "Index strachu (VIX)", labelEn: "Fear index (VIX)", symbol: "VIX", demo: 16 },
  { id: "vti", label: "VTI (celý trh USA)", labelEn: "VTI (total US market)", symbol: "VTI", demo: 330, ccy: "USD" },
  { id: "brent", label: "Ropa Brent", labelEn: "Brent oil", symbol: "BRENT", demo: 65, ccy: "USD" },
  { id: "wti", label: "Ropa WTI", labelEn: "WTI oil", symbol: "WTI", demo: 62, ccy: "USD" },
  { id: "gold", label: "Zlato", labelEn: "Gold", symbol: "XAU/USD", demo: 4050, ccy: "USD" },
  { id: "dax", label: "DAX", symbol: "DAX", demo: 24100 },
  { id: "sx5e", label: "Euro Stoxx 50", symbol: "SX5E", demo: 5650 },
  { id: "ftse", label: "FTSE 100", symbol: "FTSE100", demo: 9700 },
  { id: "cac", label: "CAC 40", symbol: "CAC40", demo: 8100 },
  { id: "aex", label: "AEX", symbol: "AEX", demo: 950 },
  { id: "ibex", label: "IBEX 35", symbol: "IBEX35", demo: 16000 },
  { id: "mib", label: "FTSE MIB", symbol: "FTSEMIB", demo: 43000 },
  { id: "smi", label: "SMI", symbol: "SMI", demo: 12800 },
  { id: "wig", label: "WIG20", symbol: "WIG20", demo: 2900 },
  { id: "px", label: "PX (Praha)", symbol: "PX", demo: 2350 },
  { id: "btc", label: "Bitcoin", symbol: "BTC/USD", demo: 95000, ccy: "USD" },
  { id: "eth", label: "Ethereum", symbol: "ETH/USD", demo: 3300, ccy: "USD" },
  { id: "nikkei", label: "Nikkei 225", symbol: "N225", demo: 50000 },
  { id: "kospi", label: "KOSPI (Korea)", symbol: "KOSPI", demo: 4000 },
  { id: "ssec", label: "Šanghaj (SSE)", labelEn: "Shanghai (SSE)", symbol: "SSEC", demo: 3900 },
  { id: "hsi", label: "Hang Seng", symbol: "HSI", demo: 26000 },
];

// "Magnificent 7" – always shown on Home.
// fixed rows at the top of the watchlist "Oblíbené" (in this order)
export const WATCH_MARKETS = [
  { symbol: "BTC/USD", ticker: "BTC", name: "Bitcoin", icon: "₿", color: "#f7931a" },
  { symbol: "ETH/USD", ticker: "ETH", name: "Ethereum", icon: "Ξ", color: "#627eea" },
  { symbol: "SPX", ticker: "SPX", name: "S&P 500", icon: "500", color: "#2563eb" },
  { symbol: "IXIC", ticker: "IXIC", name: "Nasdaq", icon: "NQ", color: "#0ea5e9" },
  { symbol: "VIX", ticker: "VIX", name: "Index strachu", nameEn: "Fear index", icon: "VIX", color: "#7c3aed" },
  { symbol: "BRENT", ticker: "BRENT", name: "Ropa Brent", nameEn: "Brent crude oil", icon: "🛢️", color: "#334155" },
];

export const MAG7 = [
  { ticker: "AAPL", name: "Apple" },
  { ticker: "MSFT", name: "Microsoft" },
  { ticker: "GOOGL", name: "Alphabet" },
  { ticker: "AMZN", name: "Amazon" },
  { ticker: "NVDA", name: "Nvidia" },
  { ticker: "META", name: "Meta" },
  { ticker: "TSLA", name: "Tesla" },
];

// Exchange sessions (local exchange time). Public holidays are NOT considered.
export const EXCHANGES = [
  { id: "nyse", short: "NY", label: "New York", tz: "America/New_York", open: [9, 30], close: [16, 0] },
  { id: "xetra", short: "FRA", label: "Frankfurt", tz: "Europe/Berlin", open: [9, 0], close: [17, 30] },
  { id: "pse", short: "PRG", label: "Praha", tz: "Europe/Prague", open: [9, 0], close: [16, 20] },
  { id: "euronext", short: "AMS", label: "Amsterdam", tz: "Europe/Amsterdam", open: [9, 0], close: [17, 30] },
  { id: "lse", short: "LON", label: "Londýn", labelEn: "London", tz: "Europe/London", open: [8, 0], close: [16, 30] },
];

// exchange needed for a held / watched symbol (by its suffix)
const SUFFIX_EX = { DE: "xetra", NL: "euronext", FR: "euronext", BE: "euronext", PT: "euronext", IE: "euronext", UK: "lse", L: "lse", CZ: "pse", US: "nyse" };
export function exchangeForSymbol(sym) {
  const suf = (String(sym).split(".")[1] || "US").toUpperCase();
  return SUFFIX_EX[suf] || null;
}

function partsIn(tz, date) {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { h: Number(p.hour) % 24, m: Number(p.minute), wd: p.weekday };
}

export function exchangeStatus(ex, date = new Date()) {
  const { h, m, wd } = partsIn(ex.tz, date);
  const mins = h * 60 + m;
  const o = ex.open[0] * 60 + ex.open[1];
  let c = ex.close[0] * 60 + ex.close[1];
  const weekend = wd === "Sat" || wd === "Sun";
  const info = dayInfo(ex.id, localDate(ex.tz, date));
  if (info?.early) {
    const [eh, em] = info.early.split(":").map(Number);
    c = eh * 60 + em;
  }
  return {
    open: !weekend && !info?.closed && mins >= o && mins < c,
    holiday: info?.closed ? info.name : null,
    early: info?.early || null,
    time: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
  };
}
