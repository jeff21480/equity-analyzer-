// Today's biggest gainers among the largest S&P 500 and Nasdaq-100 companies (Yahoo, free, no key).
// One request to Yahoo's "day_gainers" screener, filtered to the index members; if that fails,
// Yahoo "spark" quotes for the member list in batches. Cached 5 minutes.
import { SP500 } from "../../src/data/sp500.js";

export const NDX100 = ["AAPL", "MSFT", "NVDA", "AMZN", "META", "AVGO", "GOOGL", "GOOG", "TSLA", "COST", "NFLX", "PLTR", "TMUS", "ASML", "CSCO", "AMD", "AZN", "LIN", "PEP", "INTU", "ISRG", "BKNG", "TXN", "QCOM", "AMGN", "ADBE", "ARM", "AMAT", "PDD", "GILD", "HON", "MU", "PANW", "LRCX", "CMCSA", "ADP", "APP", "KLAC", "ADI", "SBUX", "CRWD", "MELI", "VRTX", "INTC", "MSTR", "CEG", "DASH", "CTAS", "ORLY", "MAR", "MDLZ", "SNPS", "CDNS", "FTNT", "ABNB", "PYPL", "REGN", "ROP", "CSX", "ADSK", "WDAY", "AEP", "MNST", "CHTR", "NXPI", "PCAR", "FAST", "PAYX", "AXON", "TEAM", "CPRT", "ROST", "KDP", "DDOG", "ZS", "EXC", "CCEP", "FANG", "BKR", "VRSK", "XEL", "TTWO", "IDXX", "CTSH", "KHC", "EA", "ODFL", "GEHC", "LULU", "ON", "CSGP", "DXCM", "ANSS", "TTD", "WBD", "BIIB", "CDW", "GFS", "MRVL", "SHOP"];
export const MEMBERS = new Set([...SP500.map((s) => s[0]), ...NDX100]);

const UA = { "User-Agent": "Mozilla/5.0", accept: "application/json" };
let cache = null; // { at, list }
const num = (v) => (v && typeof v === "object" ? Number(v.raw) : Number(v));

async function fromScreener() {
  const r = await fetch("https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved?scrIds=day_gainers&count=250&formatted=false", { headers: UA });
  if (!r.ok) return null;
  const quotes = (await r.json())?.finance?.result?.[0]?.quotes;
  if (!Array.isArray(quotes)) return null;
  return quotes.filter((q) => MEMBERS.has(String(q.symbol).toUpperCase())).map((q) => ({
    symbol: String(q.symbol).toUpperCase(), name: q.shortName || q.longName || q.symbol, currency: q.currency || "USD",
    price: num(q.regularMarketPrice), previousClose: num(q.regularMarketPreviousClose), changePct: num(q.regularMarketChangePercent),
    high: num(q.regularMarketDayHigh), low: num(q.regularMarketDayLow), source: "yahoo",
  }));
}

async function fromSpark() {
  const syms = [...MEMBERS].map((s) => s.replace(".", "-")); // BRK.B → BRK-B
  const out = [];
  for (let i = 0; i < syms.length; i += 20) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v7/finance/spark?symbols=${encodeURIComponent(syms.slice(i, i + 20).join(","))}&range=1d&interval=1d`, { headers: UA });
      if (!r.ok) continue;
      const d = await r.json();
      const results = d?.spark?.result || Object.entries(d || {}).map(([symbol, v]) => ({ symbol, response: [v] }));
      for (const it of results) {
        const m = it?.response?.[0]?.meta || it?.meta;
        const price = Number(m?.regularMarketPrice), prev = Number(m?.chartPreviousClose ?? m?.previousClose);
        if (!(price > 0) || !(prev > 0)) continue;
        out.push({ symbol: String(it.symbol).toUpperCase().replace("-", "."), name: m.shortName || m.longName || it.symbol, currency: m.currency || "USD",
          price, previousClose: prev, changePct: (price / prev - 1) * 100, high: Number(m.regularMarketDayHigh), low: Number(m.regularMarketDayLow), source: "yahoo" });
      }
    } catch { /* skip batch */ }
  }
  return out;
}

export async function topGainers(n = 20) {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.list;
  let list = null;
  try { list = await fromScreener(); } catch { list = null; }
  if (!list || list.length < 5) { try { list = await fromSpark(); } catch { list = []; } }
  list = (list || []).filter((q) => Number.isFinite(q.changePct) && q.changePct > 0).sort((a, b) => b.changePct - a.changePct).slice(0, n);
  if (list.length) cache = { at: Date.now(), list };
  return list.length ? list : cache?.list || [];
}
