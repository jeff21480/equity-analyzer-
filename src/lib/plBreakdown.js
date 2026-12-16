// "Z čeho je můj zisk" – splits the portfolio result into its sources (Moje akcie watchlist):
//   price    – how much the shares moved in their own currency   = value × (1 − avg / price)
//   fx       – how the currency moved since purchase             = value × avg / price − invested
//   sold     – realized profit of closed trades (net of their fees)
//   divs     – dividends received (after withholding tax when the statement shows it)
//   fees     – fees paid; already inside the numbers above (purchase cost, sale proceeds) → info only
// Periods ("ytd" / "12m"): price + fx together from the daily snapshots (pfHistory, CZK), sold / divs /
// fees only for trades and months inside the period. "all" = since purchase, full split.
import { fxRate } from "../data/provider.js";

// statement cash totals added up (same as sumCash in Portfolio.jsx, kept here so lib stays UI-free)
function sumCash(statements) {
  const list = Object.values(statements || {}).map((s) => s.cashSummary).filter(Boolean);
  if (!list.length) return null;
  const out = {};
  for (const c of list) for (const [key, v] of Object.entries(c)) if (typeof v === "number") out[key] = (out[key] || 0) + v;
  return out;
}

const num = (v) => (Number.isFinite(v) ? v : 0);

// dividends and tax per broker, from the months the statements list (several statements can cover the
// same month → the larger number, like the Dividends card); without months the statement totals
function divsOf(acc, fromMonth) {
  const per = {};
  let months = false;
  for (const st of Object.values(acc.statements || {})) {
    for (const [m, x] of Object.entries(st.cashSummary?.byMonth || {})) {
      months = true;
      if (fromMonth && m < fromMonth) continue;
      const o = (per[m] ||= { div: 0, tax: 0 });
      o.div = Math.max(o.div, num(x.div));
      o.tax = Math.max(o.tax, Math.abs(num(x.tax)));
    }
  }
  // the statements' "tax" can hold other taxes too (capital gains, fees) → withholding at most 35 % of the dividend
  for (const o of Object.values(per)) o.tax = Math.min(o.tax, o.div * 0.35);
  if (months) return Object.values(per).reduce((s, o) => s + o.div - o.tax, 0);
  if (fromMonth) return 0; // no months → we cannot tell when they were paid
  const c = sumCash(acc.statements) || {};
  const d = Math.max(0, num(c.dividends));
  return d - Math.min(Math.abs(num(c.taxes)), d * 0.35);
}

export function periodStart(period, now = new Date()) {
  if (period === "ytd") return `${now.getFullYear()}-01-01`;
  if (period === "12m") { const d = new Date(now); d.setFullYear(d.getFullYear() - 1); return d.toISOString().slice(0, 10); }
  return null;
}

/**
 * rows / total: buildOverview(...) in the display currency; portfolio: raw brokers; ccy: display currency;
 * pfHistory: { "YYYY-MM-DD": { v, inv, rl } } in CZK.
 */
export function plBreakdown({ rows = [], total, portfolio, ccy = "CZK", pfHistory = {}, period = "all", now = new Date() }) {
  const start = periodStart(period, now);
  const out = { price: 0, fx: 0, move: NaN, sold: 0, divs: 0, fees: 0, from: start, start, soldN: 0 };

  if (!start) {
    for (const r of rows) {
      if (!Number.isFinite(r.valueAcc) || !Number.isFinite(r.investedAcc)) continue;
      const k = Number.isFinite(r.avgPrice) && r.avgPrice > 0 && r.price > 0 ? r.avgPrice / r.price : NaN;
      if (Number.isFinite(k)) { out.price += r.valueAcc * (1 - k); out.fx += r.valueAcc * k - r.investedAcc; }
      else out.price += r.valueAcc - r.investedAcc; // purchase price unknown in the stock's currency
    }
    // a tiny "currency" amount on stocks bought in the account currency is only rounding / purchase fees
    if (Math.abs(out.fx) < Math.abs(out.price + out.fx) * 0.002) { out.price += out.fx; out.fx = 0; }
    out.move = out.price + out.fx;
  } else {
    // unrealized change of the open positions = (value − invested) now − the same at the period's start
    const pts = Object.entries(pfHistory || {}).filter(([d, x]) => x && x.v > 0 && Number.isFinite(x.inv) && d >= addDays(start, -8)).sort(([a], [b]) => a.localeCompare(b));
    const p0 = pts[0];
    if (p0 && p0[0] < addDays(now.toISOString().slice(0, 10), -2) && total && Number.isFinite(total.invested)) {
      const k = fxRate("CZK", ccy);
      out.move = (total.value - total.invested) - (p0[1].v - p0[1].inv) * k;
      if (p0[0] > addDays(start, 8)) out.from = p0[0]; // snapshots start later → say since when
    }
  }

  const fromMonth = start ? out.from.slice(0, 7) : null;
  for (const [id, acc] of Object.entries(portfolio?.brokers || {})) {
    if (!acc) continue;
    const k = fxRate(acc.accountCurrency, ccy);
    if (!Number.isFinite(k)) continue;
    let fees = 0;
    for (const t of acc.trades || []) {
      if (start && !(String(t.closeTime || "") >= out.from)) continue;
      if (Number.isFinite(t.pl)) { out.sold += t.pl * k; out.soldN++; }
      if (Number.isFinite(t.fees)) fees += Math.abs(t.fees);
    }
    // since purchase: the statements' fee total also holds fees of positions still open (like Poplatky)
    if (!start) { const c = sumCash(acc.statements)?.fees; if (Number.isFinite(c)) fees = Math.max(fees, Math.abs(c)); }
    out.fees += fees * k;
    if (id !== "manual") out.divs += divsOf(acc, fromMonth) * k;
  }
  out.total = (Number.isFinite(out.move) ? out.move : 0) + out.sold + out.divs;
  return out;
}

function addDays(day, n) {
  return new Date(new Date(day + "T12:00:00Z").getTime() + n * 864e5).toISOString().slice(0, 10);
}
