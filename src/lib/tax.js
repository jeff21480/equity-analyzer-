// Czech income tax on selling securities (individuals) – an informational helper, not tax advice.
//  • Time test: shares held for more than 3 years can be sold tax-free (§ 4 odst. 1 písm. w ZDP;
//    the 40 mil. CZK cap applied to 2025 sales only, abolished from 2026).
//  • 100 000 CZK limit: if the year's total proceeds from selling securities (not counting sales
//    already exempt by the time test) stay at or below 100 000 CZK, they are tax-free as well.
import { fxRate } from "../data/provider.js";

export const TIME_TEST_YEARS = 3;

// "Jednotný kurz" (GFŘ pokyny D-63, D-65/66, D-75): CZK per unit for converting a year's foreign income
// (§ 38 ZDP). Used for accounts kept in a foreign currency; years not listed yet → today's ČNB rate.
export const UNIFIED_RATES = {
  2023: { EUR: 23.97, USD: 22.14, GBP: 27.59 },
  2024: { EUR: 25.16, USD: 23.28, GBP: 29.78 },
  2025: { EUR: 24.66, USD: 21.84, GBP: 28.80 },
};
export function yearRate(ccy, year) {
  if (!ccy || ccy === "CZK") return { k: 1, unified: true };
  const u = UNIFIED_RATES[year]?.[ccy];
  return u ? { k: u, unified: true } : { k: fxRate(ccy, "CZK"), unified: false };
}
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

/**
 * Podklady k daňovému přiznání za rok `year` (CZK). Sales of shares (§ 10 – příloha č. 2) and
 * dividends (§ 8 – příloha č. 3) from the broker statements. Informational only.
 * Rates: the broker's own exchange rates at the time of the trade (≈ daily rates), as in its statement.
 */
export function taxReport(portfolio, year) {
  const sales = [];
  let divGross = 0, divTax = 0, divKnown = false;
  const rates = {}; // foreign account currencies used → { k, unified }
  for (const [brokerId, acc] of Object.entries(portfolio.brokers || {})) {
    // an account kept in EUR/USD: its amounts are converted with that year's unified rate
    const yr = yearRate(acc.accountCurrency || "CZK", year);
    const k = yr.k;
    let used = false;
    for (const t of acc.trades || []) {
      const close = toDate(t.closeTime);
      if (!close || close.getFullYear() !== year) continue;
      if (/sell/i.test(String(t.side || "")) && t.dir !== "long") continue; // shorts / CFDs are not sales of owned shares
      const fx = Number.isFinite(t.fxClose) && t.fxClose > 0 ? t.fxClose * k : yearRate(t.currency || acc.accountCurrency, year).k;
      let proceeds = Math.abs(t.qty || 0) * (Number.isFinite(t.closePrice) ? t.closePrice : NaN) * fx;
      const result = Number.isFinite(t.pl) ? t.pl * k : NaN; // net of fees, as the broker reports it
      if (!Number.isFinite(proceeds) && Number.isFinite(t.costAcc) && Number.isFinite(t.pl)) proceeds = (t.costAcc + t.pl) * k;
      const cost = Number.isFinite(proceeds) && Number.isFinite(result) ? proceeds - result : Number.isFinite(t.costAcc) ? t.costAcc * k : NaN;
      used = true;
      const f = freeFrom(t.openTime);
      sales.push({ brokerId, ticker: t.ticker, name: t.name, qty: Math.abs(t.qty || 0), open: t.openTime, close: t.closeTime, proceeds, cost, result, exempt: !!(f && f <= close), heldDays: toDate(t.openTime) ? Math.round((close - toDate(t.openTime)) / DAY) : null });
    }
    // dividends by month (from statements uploaded with the newer import)
    const seen = {};
    for (const st of Object.values(acc.statements || {})) {
      if (st.cashSummary?.byMonth) divKnown = true; // statement with cash operations (maybe no dividends at all)
      for (const [m, x] of Object.entries(st.cashSummary?.byMonth || {})) {
        if (!m.startsWith(String(year))) continue;
        const cur = (seen[m] ||= { div: 0, tax: 0 });
        cur.div = Math.max(cur.div, (x.div || 0) * k); cur.tax = Math.max(cur.tax, (x.tax || 0) * k);
        divKnown = true; if (x.div) used = true;
      }
    }
    for (const x of Object.values(seen)) { divGross += x.div; divTax += x.tax; }
    if (used && acc.accountCurrency && acc.accountCurrency !== "CZK") rates[acc.accountCurrency] = yr;
  }
  sales.sort((a, b) => String(a.close).localeCompare(String(b.close)));
  const taxable = sales.filter((s) => !s.exempt);
  const sum = (list, key) => list.reduce((s, x) => s + (Number.isFinite(x[key]) ? x[key] : 0), 0);
  const proceedsTaxable = sum(taxable, "proceeds");
  return {
    year, sales, rates,
    proceedsTaxable, costTaxable: sum(taxable, "cost"), resultTaxable: sum(taxable, "result"),
    proceedsExempt: sum(sales.filter((s) => s.exempt), "proceeds"),
    underLimit: proceedsTaxable <= YEAR_LIMIT_CZK,
    dividends: { known: divKnown, gross: divGross, tax: divTax },
  };
}

// years that have any sale (for the year picker), newest first
export function taxYears(portfolio) {
  const ys = new Set();
  for (const acc of Object.values(portfolio.brokers || {})) for (const t of acc.trades || []) { const d = toDate(t.closeTime); if (d) ys.add(d.getFullYear()); }
  ys.add(new Date().getFullYear() - 1);
  return [...ys].sort((a, b) => b - a);
}
