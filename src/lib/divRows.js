// Expected dividends per holding (kept apart from the Dividends page so the main screen loads less code).
import { quoteSymbol } from "../data/provider.js";

// stocks: merged holdings with valueAcc in baseCcy
export const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function dividendRows(stocks, fundamentals, hist = {}) {
  return stocks.map((r) => {
    const f = fundamentals[quoteSymbol(r)] || fundamentals[r.ticker] || {};
    const h = fromHistory(r, hist[quoteSymbol(r)]);
    if (h) return { ...r, f: { ...f, payDate: h.payDate, frequency: h.freq, demo: false }, yieldPct: Number.isFinite(r.valueAcc) && r.valueAcc > 0 ? (h.annual / r.valueAcc) * 100 : 0, annual: h.annual, freq: h.freq, real: true };
    const y = Number(f.dividendYield) || 0;
    const annual = y > 0 && Number.isFinite(r.valueAcc) ? (r.valueAcc * y) / 100 : 0;
    return { ...r, f, yieldPct: y, annual, freq: f.frequency || (y > 0 ? 4 : 0) };
  });
}

// from the dividends actually paid in the last 2 years: how often, how much, and when the next one comes
function fromHistory(r, h) {
  const list = h?.list || [];
  if (!list.length || !(r.qty > 0) || !(r.price > 0) || !Number.isFinite(r.valueAcc)) return null;
  const now = Date.now();
  const lastYear = list.filter(([d]) => now - new Date(d) < 380 * 864e5);
  if (!lastYear.length) return null; // stopped paying
  const n = lastYear.length;
  const freq = n >= 10 ? 12 : n >= 3 ? 4 : n === 2 ? 2 : 1;
  const amount = lastYear[lastYear.length - 1][1];
  // dividend in the quote's unit → position currency (pence, other listing), then → display currency
  let f = h.price > 0 ? r.price / h.price : 1;
  if (Math.abs(f - 1) < 0.2) f = 1; else if (Math.abs(f / 0.01 - 1) < 0.2) f = 0.01; else if (Math.abs(f / 100 - 1) < 0.2) f = 100;
  const k = r.valueAcc / (r.qty * r.price);
  const per1 = amount * f * r.qty * k;
  // next ex-date = last one + the usual gap; money usually arrives ~3 weeks later
  const stepMs = (365 / freq) * 864e5;
  let ex = new Date(list[list.length - 1][0]).getTime();
  while (ex + 21 * 864e5 < now) ex += stepMs;
  const pay = new Date(ex + 21 * 864e5);
  return { freq, annual: per1 * freq, payDate: isoLocal(pay) };
}

