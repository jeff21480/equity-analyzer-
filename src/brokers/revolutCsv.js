// Revolut Invest – trading activity export (CSV / Excel):
// Date, Ticker, Type, Quantity, Price per share, Total Amount, Currency, FX Rate
// Written from the publicly known layout; amounts may carry a currency prefix ("USD 12.50").
import { parseNum } from "../lib/format.js";
import { monthKey, dayKey } from "./xtb.js";

const norm = (v) => String(v ?? "").trim().toLowerCase();
const money = (v) => parseNum(String(v ?? "").replace(/[A-Z]{3}|[$€£]/g, "").trim());
const toIso = (v) => { if (v instanceof Date) return v.toISOString(); const d = new Date(String(v ?? "").trim()); return isNaN(d) ? null : d.toISOString(); };

export function parseRevolutCsv(sheets) {
  let rows = null, hi = -1;
  for (const r of Object.values(sheets)) {
    const i = r.findIndex((x) => { const c = (x || []).map(norm); return c.includes("ticker") && c.includes("type") && c.some((h) => h.startsWith("total amount")); });
    if (i >= 0) { rows = r; hi = i; break; }
  }
  if (!rows) throw new Error("nejde o tabulkový výpis Revolut (chybí sloupce Ticker / Type / Total Amount)");
  const head = rows[hi].map(norm);
  const C = { date: head.indexOf("date"), ticker: head.indexOf("ticker"), type: head.indexOf("type"), qty: head.indexOf("quantity"),
    price: head.findIndex((h) => h.startsWith("price per share")), total: head.findIndex((h) => h.startsWith("total amount")), ccy: head.indexOf("currency") };
  const data = rows.slice(hi + 1).filter((r) => r && norm(r[C.type])).map((r) => ({ r, t: toIso(r[C.date]), ty: norm(r[C.type]) }))
    .sort((a, b) => String(a.t).localeCompare(String(b.t)));

  const pos = new Map(), trades = [];
  const cash = { fees: 0, taxes: 0, dividends: 0, interest: 0, deposits: 0, withdrawals: 0 };
  const bal = {};
  const flows = []; // [month, key, amount, ccy] → byMonth in the account currency
  let reportDate = null;
  for (const { r, t, ty } of data) {
    if (t && (!reportDate || t > reportDate)) reportDate = t;
    const ccy = String(r[C.ccy] || "USD").trim().toUpperCase();
    const total = Math.abs(money(r[C.total]) || 0);
    const tk = String(r[C.ticker] || "").trim().toUpperCase();
    if (ty.startsWith("buy") || ty.startsWith("sell")) {
      if (!tk) continue;
      const qty = Math.abs(parseNum(r[C.qty])), px = money(r[C.price]);
      const p = pos.get(tk) || { ticker: tk, qty: 0, cost: 0, lots: [], last: px, currency: ccy };
      p.last = px;
      if (ty.startsWith("buy")) {
        p.qty += qty; p.cost += total || qty * px; p.lots.push({ date: t, qty, price: px, side: "BUY" });
        bal[ccy] = (bal[ccy] || 0) - (total || qty * px);
      } else {
        const known = p.qty >= qty - 1e-6 && p.qty > 0;
        const avg = known ? p.cost / p.qty : NaN;
        const proceeds = total || qty * px;
        trades.push({ ticker: tk, brokerSymbol: tk, name: tk, side: "BUY", dir: "long", openTime: p.lots[0]?.date || null, closeTime: t, qty,
          openPrice: avg, closePrice: px, currency: ccy, gross: known ? proceeds - avg * qty : NaN, pl: known ? proceeds - avg * qty : NaN, fees: 0, costAcc: known ? avg * qty : NaN,
          priceEffect: known ? proceeds - avg * qty : NaN, fxEffect: 0 });
        if (known) { p.qty -= qty; p.cost -= avg * qty; } else { p.qty = 0; p.cost = 0; }
        if (p.qty < 1e-9) { p.qty = 0; p.cost = 0; p.lots = []; }
        bal[ccy] = (bal[ccy] || 0) + proceeds;
      }
      pos.set(tk, p);
    } else if (ty.includes("dividend")) {
      cash.dividends += total; bal[ccy] = (bal[ccy] || 0) + total; flows.push([monthKey(t), "div", total, ccy]);
      // Revolut lists the dividend after the foreign tax (the tax itself is not in the CSV) → net only
      if (dayKey(t) && total > 0) (cash.divs ||= []).push({ date: dayKey(t), ticker: tk, gross: NaN, net: total, tax: NaN, ccy });
    }
    else if (ty.includes("top-up") || ty.includes("top up") || ty.includes("deposit")) { cash.deposits += total; bal[ccy] = (bal[ccy] || 0) + total; flows.push([monthKey(t), "dep", total, ccy]); }
    else if (ty.includes("withdrawal")) { cash.withdrawals += total; bal[ccy] = (bal[ccy] || 0) - total; flows.push([monthKey(t), "wd", total, ccy]); }
    else if (ty.includes("fee")) { cash.fees += total; bal[ccy] = (bal[ccy] || 0) - total; if (dayKey(t)) (cash.feeList ||= []).push({ date: dayKey(t), type: String(r[C.type] ?? "").trim(), amount: Math.abs(total), ccy }); }
    else if (ty.includes("split")) { const p = pos.get(tk); const q = parseNum(r[C.qty]); if (p && Number.isFinite(q)) p.qty += q; }
  }
  cash.feeList ||= []; // present (maybe empty) = this upload lists fees one by one
  const ccys = Object.keys(bal);
  const accountCurrency = ccys.length === 1 ? ccys[0] : "USD";
  const byMonth = {};
  for (const [m, key, v, c] of flows) if (m && c === accountCurrency) { const x = (byMonth[m] ||= { dep: 0, wd: 0, div: 0, tax: 0 }); x[key] += v; }
  if (Object.keys(byMonth).length) cash.byMonth = byMonth;
  const positions = [...pos.values()].filter((p) => p.qty > 1e-9).map((p) => ({
    ticker: p.ticker, brokerSymbol: p.ticker, name: p.ticker, qty: p.qty, avgPrice: p.cost / p.qty, currency: p.currency,
    statementPrice: p.last, investedAcc: p.currency === accountCurrency ? p.cost : undefined, lots: p.lots,
  }));
  const cashOut = cash.deposits > 0 ? Object.fromEntries(Object.entries(bal).filter(([, v]) => v > 0.5)) : null;
  trades.sort((a, b) => String(b.closeTime).localeCompare(String(a.closeTime)));
  return { accountCurrency, positions, reportDate, trades, cashSummary: cash, cash: cashOut && Object.keys(cashOut).length ? cashOut : null };
}
