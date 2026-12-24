// Czech income tax on selling securities (individuals) – an informational helper, not tax advice.
//  • Time test: shares held for more than 3 years can be sold tax-free (§ 4 odst. 1 písm. w ZDP;
//    the 40 mil. CZK cap applied to 2025 sales only, abolished from 2026).
//  • 100 000 CZK limit: if the year's total proceeds from selling securities (not counting sales
//    already exempt by the time test) stay at or below 100 000 CZK, they are tax-free as well.
import { fxRate } from "../data/provider.js";
import { divCountry, CREDIT_RATE, CZ_RATE } from "./divTax.js";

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
// crypto-assets: from 2025 a separate 100 000 CZK yearly limit and a 3-year test (§ 4 ZDP as amended)
export const CRYPTO_RULES_FROM = 2025;
export const isCryptoTrade = (t) => t?.crypto === true;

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
      if (isCryptoTrade(t)) continue; // crypto has its own limit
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
// opts.rateOn(ccy, date): ČNB daily rate (src/lib/cnb.js); with opts.mode "daily" the trades of accounts
// kept in a foreign currency are converted at the rate of each trade day – the sale at the sale day,
// every purchase at its own day (§ 38 ZDP allows daily rates or the unified yearly rate).
export function taxReport(portfolio, year, opts = {}) {
  const daily = opts.mode === "daily" && typeof opts.rateOn === "function" ? opts.rateOn : null;
  const sales = [], cryptoSales = [];
  let divGross = 0, divTax = 0, divKnown = false;
  const divList = []; // individual payments (newer statements) → by country for příloha č. 3
  let listKnown = false;
  // ticker → listing symbol / ISIN (to tell the dividend's country)
  const lookup = {};
  for (const acc of Object.values(portfolio.brokers || {})) for (const p of [...(acc.positions || []), ...(acc.trades || [])]) {
    const k = String(p.ticker || "").toUpperCase();
    if (k && !lookup[k]) lookup[k] = { symbol: p.brokerSymbol, isin: p.isin };
  }
  const rates = {}; // foreign account currencies used → { k, unified }
  for (const [brokerId, acc] of Object.entries(portfolio.brokers || {})) {
    // an account kept in EUR/USD: its amounts are converted with that year's unified rate
    const yr = yearRate(acc.accountCurrency || "CZK", year);
    const k = yr.k;
    const foreign = acc.accountCurrency && acc.accountCurrency !== "CZK";
    let used = false, usedDaily = false;
    for (const t of acc.trades || []) {
      const close = toDate(t.closeTime);
      if (!close || close.getFullYear() !== year) continue;
      if (/sell/i.test(String(t.side || "")) && t.dir !== "long") continue; // shorts / CFDs are not sales of owned shares
      const fx = Number.isFinite(t.fxClose) && t.fxClose > 0 ? t.fxClose * k : yearRate(t.currency || acc.accountCurrency, year).k;
      let proceeds = Math.abs(t.qty || 0) * (Number.isFinite(t.closePrice) ? t.closePrice : NaN) * fx;
      const result = Number.isFinite(t.pl) ? t.pl * k : NaN; // net of fees, as the broker reports it
      if (!Number.isFinite(proceeds) && Number.isFinite(t.costAcc) && Number.isFinite(t.pl)) proceeds = (t.costAcc + t.pl) * k;
      let cost = Number.isFinite(proceeds) && Number.isFinite(result) ? proceeds - result : Number.isFinite(t.costAcc) ? t.costAcc * k : NaN;
      let res = result;
      // daily ČNB rates: each cash flow at the rate of its own day
      if (daily && foreign) {
        const ccy = acc.accountCurrency;
        let p = NaN, c = NaN;
        if (Array.isArray(t.flows) && t.flows.length) {
          p = 0; c = 0;
          for (const f of t.flows) { const r = daily(ccy, f.date); const v = f.amt * r; if (f.amt >= 0) p += v; else c -= v; }
        } else if (Number.isFinite(t.pl) && Number.isFinite(t.costAcc)) {
          const rc = daily(ccy, t.closeTime), ro = t.openTime ? daily(ccy, t.openTime) : rc;
          p = (t.costAcc + t.pl) * rc; c = t.costAcc * ro;
        }
        if (Number.isFinite(p) && Number.isFinite(c)) { proceeds = p; cost = c; res = p - c; usedDaily = true; }
      }
      used = true;
      const f = freeFrom(t.openTime);
      (isCryptoTrade(t) ? cryptoSales : sales).push({ brokerId, ticker: t.ticker, name: t.name, qty: Math.abs(t.qty || 0), open: t.openTime, close: t.closeTime, proceeds, cost, result: res, exempt: !!(f && f <= close) && (!isCryptoTrade(t) || year >= CRYPTO_RULES_FROM), heldDays: toDate(t.openTime) ? Math.round((close - toDate(t.openTime)) / DAY) : null });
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
    // individual dividends (the same payment can be in two overlapping statements → once)
    const once = new Set();
    let hasList = false;
    for (const st of Object.values(acc.statements || {})) {
      if (!Array.isArray(st.cashSummary?.divs)) continue;
      listKnown = true; hasList = true;
      for (const d of st.cashSummary.divs) {
        if (!String(d.date).startsWith(String(year))) continue;
        const id = `${d.date}|${d.ticker}|${Math.round((d.gross || d.net || 0) * 100)}`;
        if (once.has(id)) continue;
        once.add(id);
        const kk = d.ccy && d.ccy !== acc.accountCurrency ? yearRate(d.ccy, year).k : k;
        const country = divCountry(d, lookup);
        let gross = d.gross, tax = d.tax, est = false;
        // net only (Revolut): US dividends have 15 % withheld (W-8BEN) → gross ≈ net / 0.85
        if (!Number.isFinite(gross) && Number.isFinite(d.net)) { const r = country === "US" ? 0.15 : 0; gross = d.net / (1 - r); tax = gross - d.net; est = true; }
        if (!Number.isFinite(gross)) continue;
        divList.push({ brokerId, date: d.date, ticker: d.ticker, country, gross: gross * kk, tax: (Number.isFinite(tax) ? tax : 0) * kk, est });
        divGross += gross * kk; divTax += (Number.isFinite(tax) ? tax : 0) * kk;
        used = true;
      }
    }
    // older statements of this broker (monthly totals only) – for the months no newer statement covers
    const listMonths = new Set();
    for (const st of Object.values(acc.statements || {})) if (Array.isArray(st.cashSummary?.divs)) for (const m of Object.keys(st.cashSummary.byMonth || {})) listMonths.add(m);
    for (const [m, x] of Object.entries(seen)) if (!hasList || !listMonths.has(m)) { divGross += x.div; divTax += x.tax; }
    if (used && foreign) rates[acc.accountCurrency] = usedDaily ? { ...yr, daily: true } : yr;
  }
  sales.sort((a, b) => String(a.close).localeCompare(String(b.close)));
  // dividends by country: Czech tax 15 %, foreign tax credited up to 15 % of the gross dividend
  const byCountry = {};
  for (const d of divList) {
    const c = (byCountry[d.country] ||= { country: d.country, gross: 0, tax: 0, n: 0, est: false, tickers: {} });
    c.gross += d.gross; c.tax += d.tax; c.n++; c.est ||= d.est;
    c.tickers[d.ticker] = (c.tickers[d.ticker] || 0) + d.gross;
  }
  const countries = Object.values(byCountry).map((c) => {
    if (c.country === "CZ") return { ...c, domestic: true, czTax: 0, credit: 0, toPay: 0 }; // taxed at source in CZ, not in the return
    const czTax = c.gross * CZ_RATE;
    const credit = Math.min(c.tax, c.gross * CREDIT_RATE, czTax);
    return { ...c, czTax, credit, toPay: Math.max(0, czTax - credit), overWithheld: c.tax > c.gross * CREDIT_RATE + 0.5 };
  }).sort((a, b) => b.gross - a.gross);
  if (divList.length) divKnown = true;
  // Czech dividends are taxed at source in CZ → not part of the "foreign dividends" totals
  const home = countries.find((c) => c.domestic);
  if (home) { divGross -= home.gross; divTax -= home.tax; }
  const taxable = sales.filter((s) => !s.exempt);
  const sum = (list, key) => list.reduce((s, x) => s + (Number.isFinite(x[key]) ? x[key] : 0), 0);
  const proceedsTaxable = sum(taxable, "proceeds");
  // 🪙 crypto: its own 100 000 CZK limit and 3-year test (from 2025), separate from securities
  cryptoSales.sort((a, b) => String(a.close).localeCompare(String(b.close)));
  const cTaxable = cryptoSales.filter((s) => !s.exempt);
  const cProceeds = sum(cTaxable, "proceeds");
  const crypto = {
    sales: cryptoSales, rules: year >= CRYPTO_RULES_FROM,
    proceedsTaxable: cProceeds, costTaxable: sum(cTaxable, "cost"), resultTaxable: sum(cTaxable, "result"),
    proceedsExempt: sum(cryptoSales.filter((s) => s.exempt), "proceeds"),
    proceedsAll: sum(cryptoSales, "proceeds"), resultAll: sum(cryptoSales, "result"),
    underLimit: year >= CRYPTO_RULES_FROM && cProceeds <= YEAR_LIMIT_CZK,
  };
  // other fees charged by brokers this year (cash operations not tied to one trade) – for information only
  const fees = { known: false, items: [], total: 0 };
  for (const [brokerId, acc] of Object.entries(portfolio.brokers || {})) {
    const seen = new Set();
    for (const st of Object.values(acc.statements || {})) {
      const list = st.cashSummary?.feeList;
      if (!Array.isArray(list)) continue;
      fees.known = true;
      for (const f of list) {
        if (!String(f.date || "").startsWith(String(year)) || !(Number(f.amount) > 0)) continue;
        const key = `${f.date}|${f.type}|${f.amount}`;
        if (seen.has(key)) continue; // the same fee in two overlapping statements → once
        seen.add(key);
        const czk = Number(f.amount) * yearRate(f.ccy || acc.accountCurrency || "CZK", year).k;
        fees.items.push({ brokerId, date: f.date, type: f.type || "fee", amount: czk });
        fees.total += czk;
      }
    }
  }
  fees.items.sort((x, y) => x.date.localeCompare(y.date));
  return {
    year, sales, rates, crypto, fees,
    proceedsTaxable, costTaxable: sum(taxable, "cost"), resultTaxable: sum(taxable, "result"),
    proceedsExempt: sum(sales.filter((s) => s.exempt), "proceeds"),
    underLimit: proceedsTaxable <= YEAR_LIMIT_CZK,
    dividends: { known: divKnown, gross: divGross, tax: divTax, listKnown, list: divList.sort((a, b) => a.date.localeCompare(b.date)), countries,
      toPay: countries.reduce((t, c) => t + c.toPay, 0) },
  };
}

// years that have any sale (for the year picker), newest first
export function taxYears(portfolio) {
  const ys = new Set();
  for (const acc of Object.values(portfolio.brokers || {})) for (const t of acc.trades || []) { const d = toDate(t.closeTime); if (d) ys.add(d.getFullYear()); }
  ys.add(new Date().getFullYear() - 1);
  return [...ys].sort((a, b) => b - a);
}
