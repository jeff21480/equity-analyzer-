// Czech income tax on selling securities (individuals) – an informational helper, not tax advice.
//  • Time test: shares held for more than 3 years can be sold tax-free (§ 4 odst. 1 písm. w ZDP;
//    since 2025 the exemption is capped at 40 mil. CZK of proceeds a year).
//  • 100 000 CZK limit: if the year's total proceeds from selling securities (not counting sales
//    already exempt by the time test) stay at or below 100 000 CZK, they are tax-free as well.
import { fxRate } from "../data/provider.js";

export const TIME_TEST_YEARS = 3;
export const YEAR_LIMIT_CZK = 100_000;

const DAY = 86_400_000;
const toDate = (d) => { const x = d ? new Date(d) : null; return x && !isNaN(x) ? x : null; };
export function freeFrom(date) {
  const d = toDate(date);
  if (!d) return null;
  const f = new Date(d);
  f.setFullYear(f.getFullYear() + TIME_TEST_YEARS);
  f.setDate(f.getDate() + 1); // "more than 3 years" → from the next day
  return f;
}

// remaining buy lots of one position: FIFO – sales take the oldest lots first, so when the lots add up
// to more than the position, the oldest ones are trimmed away
function openLots(p) {
  const buys = (p.lots || []).filter((l) => !/sell/i.test(String(l.side || "")) && Number.isFinite(l.qty) && l.qty > 0 && toDate(l.date))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  let extra = buys.reduce((s, l) => s + l.qty, 0) - (p.qty || 0);
  const out = [];
  for (const l of buys) {
    if (extra > 1e-9) {
      const cut = Math.min(extra, l.qty);
      extra -= cut;
      if (l.qty - cut > 1e-9) out.push({ ...l, qty: l.qty - cut });
    } else out.push(l);
  }
  return out;
}

/** Per holding: how many shares are already tax-free and when the next ones become free. */
export function timeTest(portfolio, quotes = {}, now = new Date()) {
  const byTicker = new Map();
  for (const [brokerId, acc] of Object.entries(portfolio.brokers || {})) {
    for (const p of acc.positions || []) {
      if (/crypto/i.test(p.category || "")) continue; // crypto has its own rules
      const cur = byTicker.get(p.ticker) || { ticker: p.ticker, name: p.name, currency: p.currency, symbol: p.brokerSymbol || p.ticker, qty: 0, freeQty: 0, lockedQty: 0, unknownQty: 0, next: null, nextQty: 0, brokers: [] };
      cur.brokers.push(brokerId);
      cur.qty += p.qty || 0;
      const lots = openLots(p);
      const known = lots.reduce((s, l) => s + l.qty, 0);
      cur.unknownQty += Math.max(0, (p.qty || 0) - known);
      for (const l of lots) {
        const f = freeFrom(l.date);
        if (f <= now) cur.freeQty += l.qty;
        else {
          cur.lockedQty += l.qty;
          if (!cur.next || f < cur.next) { cur.next = f; cur.nextQty = l.qty; } else if (+f === +cur.next) cur.nextQty += l.qty;
        }
      }
      const price = quotes[p.brokerSymbol || p.ticker]?.price ?? p.statementPrice;
      cur.price = Number.isFinite(price) ? price : cur.price;
      byTicker.set(p.ticker, cur);
    }
  }
  const rows = [...byTicker.values()].map((r) => {
    const k = Number.isFinite(r.price) ? r.price * fxRate(r.currency, "CZK") : NaN;
    return { ...r, freeValueCzk: r.freeQty * k, lockedValueCzk: r.lockedQty * k, daysToNext: r.next ? Math.ceil((r.next - now) / DAY) : null };
  });
  return rows.sort((a, b) => (a.next ? +a.next : Infinity) - (b.next ? +b.next : Infinity));
}

/** This year's proceeds from selling shares held up to 3 years (they count towards the 100 000 CZK limit). */
export function yearSales(portfolio, year = new Date().getFullYear()) {
  let counted = 0, exempt = 0, n = 0;
  for (const acc of Object.values(portfolio.brokers || {})) {
    for (const t of acc.trades || []) {
      const close = toDate(t.closeTime);
      if (!close || close.getFullYear() !== year) continue;
      if (/sell/i.test(String(t.side || "")) && t.dir !== "long") continue; // short trades / CFDs – not a sale of owned shares
      const px = Number.isFinite(t.closePrice) ? t.closePrice : NaN;
      const fx = Number.isFinite(t.fxClose) && t.fxClose > 0 ? t.fxClose * fxRate(acc.accountCurrency, "CZK") : fxRate(t.currency || acc.accountCurrency, "CZK");
      const proceeds = Math.abs(t.qty || 0) * px * fx;
      if (!Number.isFinite(proceeds)) continue;
      const f = freeFrom(t.openTime);
      if (f && f <= close) exempt += proceeds; else counted += proceeds;
      n++;
    }
  }
  return { counted, exempt, n, left: Math.max(0, YEAR_LIMIT_CZK - counted) };
}
