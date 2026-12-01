// Portfolio vs S&P 500: "what if the same money had gone into the S&P 500 at the same times".
// For every open position: its own return = unrealized P/L ÷ invested; the benchmark return =
// S&P 500 (SPY) change since each purchase date, weighted by the size of each purchase.
// Both are summed with the invested amount as weight → two comparable percentages.
import { buildOverview } from "./portfolio.js";

// SPY close on or just before a date (rows: [o,h,l,c,"YYYY-MM-DD"], oldest → newest)
function closeOn(rows, day) {
  let lo = 0, hi = rows.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (rows[m][4] <= day) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans >= 0 ? rows[ans][3] : NaN;
}

export function perfVsSpx(portfolio, quotes, baseCcy, spyRows, spyNow) {
  if (!Array.isArray(spyRows) || spyRows.length < 20) return null;
  const first = spyRows[0][4];
  const now = Number.isFinite(spyNow) && spyNow > 0 ? spyNow : spyRows[spyRows.length - 1][3];
  const { rows } = buildOverview(portfolio, quotes, baseCcy, {});
  let inv = 0, pl = 0, bench = 0, covered = 0;
  for (const r of rows) {
    if (!(Number.isFinite(r.investedAcc) && r.investedAcc > 0 && Number.isFinite(r.plAcc))) continue;
    const lots = (r.lots || []).filter((l) => l && l.date && Number.isFinite(l.qty) && Number.isFinite(l.price) && l.qty > 0 && String(l.side || "BUY").toUpperCase() !== "SELL");
    let w = 0, acc = 0;
    for (const l of lots) {
      const day = String(l.date).slice(0, 10);
      if (day < first) continue; // older than the S&P history we have
      const c0 = closeOn(spyRows, day);
      if (!(c0 > 0)) continue;
      const cost = l.qty * l.price;
      acc += cost * (now / c0 - 1); w += cost;
    }
    if (!w) continue;
    inv += r.investedAcc; pl += r.plAcc; bench += r.investedAcc * (acc / w);
    covered++;
  }
  if (!inv || !covered) return null;
  return { mine: (pl / inv) * 100, spx: (bench / inv) * 100, positions: covered };
}

// ~5 years of SPY daily candles from /api/history (null when not available – never demo data)
let spyCache = null;
export async function loadSpy() {
  if (spyCache) return spyCache;
  try {
    const r = await fetch("/api/history?ohlc=1&symbols=SPY&days=1300");
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return null;
    const rows = (await r.json())?.ohlc?.SPY;
    if (Array.isArray(rows) && rows.length > 20) spyCache = rows;
    return spyCache;
  } catch { return null; }
}
