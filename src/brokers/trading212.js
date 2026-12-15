// Trading 212 – CSV export (History → Export). Written from the publicly known
// column layout; header names are matched loosely because they vary between
// export versions ("Total" + "Currency (Total)" vs. older "Total (EUR)").
import { parseNum } from "../lib/format.js";
import { monthKey, dayKey } from "./xtb.js";
import { demoFx } from "../data/demo.js";

const norm = (v) => String(v ?? "").trim().toLowerCase();

function toIso(v) {
  if (v instanceof Date) return v.toISOString();
  const s = String(v ?? "").trim();
  if (!s) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2} /.test(s) ? s.replace(" ", "T") + "Z" : s);
  return isNaN(d) ? null : d.toISOString();
}

// Instrument currency from the exchange rate (price currency per 1 unit of account currency)
// when the export has no "Currency (Price / share)" column.
function ccyFromRate(rate, acc) {
  if (!(rate > 0) || Math.abs(rate - 1) < 0.003) return acc;
  const t = demoFx(); // CZK per unit
  const accCzk = acc === "CZK" ? 1 : t[acc];
  if (!accCzk) return acc;
  const implied = accCzk / rate; // CZK per 1 unit of the price currency
  let best = acc, err = Infinity;
  for (const c of ["USD", "EUR", "GBP", "CHF", "PLN"]) { const e = Math.abs(Math.log(implied / t[c])); if (e < err) { err = e; best = c; } }
  return err < 0.12 ? best : acc;
}

// T212 tickers have no exchange (Rolls-Royce = "RR") → add our suffix for non-US listings,
// otherwise "RR" would be priced as a different US company.
function withExchange(tk, isin, priceCcy) {
  if (!tk || tk.includes(".")) return tk;
  const cc = isin.slice(0, 2).toUpperCase(), pc = priceCcy.toUpperCase();
  if (/^GB[XP]$|^GBP$/.test(pc)) return tk + ".UK";
  if (pc === "EUR") return tk + ({ NL: ".NL", FR: ".FR" }[cc] || ".DE");
  if (pc === "PLN") return tk + ".PL";
  if (pc === "CZK") return tk + ".CZ";
  // Irish / Luxembourg ETFs priced in USD (CSPX, VWRA, CNDX…) trade on the London Stock Exchange
  if (pc === "USD" && /^(IE|LU|JE|GB)$/.test(cc)) return tk + ".UK";
  return tk;
}

// Several CSV exports (T212 allows max. 12 months per export) → one table: columns are matched
// by header name (they differ between exports) and duplicate rows from overlapping periods dropped.
export function mergeT212Sheets(list) {
  const tables = [];
  for (const sheets of list) {
    const rows = Object.values(sheets)[0] || [];
    const hi = rows.findIndex((r) => (r || []).map(norm).includes("action") && (r || []).map(norm).some((c) => c.startsWith("time")));
    if (hi >= 0) tables.push({ head: rows[hi].map((h) => String(h ?? "").trim()), rows: rows.slice(hi + 1) });
  }
  if (tables.length <= 1) return list[0];
  const head = [];
  for (const t of tables) for (const h of t.head) if (h && !head.includes(h)) head.push(h);
  const seen = new Set(), out = [head];
  const idCol = head.findIndex((h) => norm(h) === "id");
  for (const t of tables) for (const r of t.rows) {
    if (!r || !r.some((c) => String(c ?? "").trim())) continue;
    const row = head.map((h) => { const i = t.head.indexOf(h); return i >= 0 ? r[i] : ""; });
    const key = idCol >= 0 && String(row[idCol] || "").trim() ? `id:${row[idCol]}|${row[head.findIndex((h) => norm(h) === "action")]}` : JSON.stringify(row);
    if (seen.has(key)) continue;
    seen.add(key); out.push(row);
  }
  return { merged: out };
}

export function parseTrading212(sheets) {
  const rows = Object.values(sheets)[0] || [];
  const hi = rows.findIndex((r) => (r || []).map(norm).includes("action") && (r || []).map(norm).some((c) => c.startsWith("time")));
  if (hi < 0) throw new Error("nejde o výpis z Trading 212 (chybí sloupce Action / Time)");
  const head = rows[hi].map(norm);
  const col = (...names) => { for (const n of names) { const i = head.findIndex((h) => h === n || h.startsWith(n + " (")); if (i >= 0) return i; } return -1; };
  const C = {
    action: col("action"), time: col("time"), ticker: col("ticker"), name: col("name"), isin: col("isin"),
    qty: col("no. of shares"), price: col("price / share"), priceCcy: head.indexOf("currency (price / share)"),
    rate: col("exchange rate"), result: col("result"), total: col("total"), totalCcy: head.indexOf("currency (total)"),
    wht: col("withholding tax"), whtCcy: head.indexOf("currency (withholding tax)"), fx: col("currency conversion fee"), stamp: col("stamp duty reserve tax"), ftt: col("french transaction tax"), fee: col("transaction fee"),
  };
  const ccyFromHeader = (i) => (i >= 0 ? (rows[hi][i].match(/\(([A-Z]{3})\)/) || [])[1] : null);
  const num = (r, i) => (i >= 0 ? parseNum(r[i]) : NaN);
  const z = (v) => (Number.isFinite(v) ? v : 0);

  const data = rows.slice(hi + 1).filter((r) => r && norm(r[C.action]))
    .map((r) => ({ r, a: norm(r[C.action]), t: toIso(r[C.time]) }))
    .sort((x, y) => String(x.t).localeCompare(String(y.t)));

  // account currency: "Currency (Total)" column, else "(EUR)" in the Total header
  const ccyCount = {};
  for (const { r } of data) { const c = C.totalCcy >= 0 ? String(r[C.totalCcy] || "").trim() : ""; if (c) ccyCount[c] = (ccyCount[c] || 0) + 1; }
  const accountCurrency = Object.entries(ccyCount).sort((a, b) => b[1] - a[1])[0]?.[0] || ccyFromHeader(C.total) || "EUR";

  const pos = new Map(); // ticker -> state
  const trades = [];
  const cash = { fees: 0, taxes: 0, dividends: 0, interest: 0, deposits: 0, withdrawals: 0 };
  let reportDate = null;
  let balance = 0; // running cash balance in the account currency
  const byMonth = {}; // "YYYY-MM" → { dep, wd, div, tax } (Cesta portfolia, daně, přijaté dividendy)
  const bump = (t, key, v) => { const m = monthKey(t); if (!m || !Number.isFinite(v)) return; const x = (byMonth[m] ||= { dep: 0, wd: 0, div: 0, tax: 0 }); x[key] += v; };

  for (const { r, a, t } of data) {
    if (t && (!reportDate || t > reportDate)) reportDate = t;
    const total = num(r, C.total);
    const fees = z(num(r, C.fx)) + z(num(r, C.stamp)) + z(num(r, C.ftt)) + z(num(r, C.fee));
    const amt = Math.abs(z(total));
    if (a.includes("buy") || a.includes("withdraw")) balance -= amt;
    else if (a.includes("sell") || a.includes("deposit") || a.includes("dividend") || a.includes("interest") || a.includes("lending")) balance += amt;
    if (a.includes("buy") || a.includes("sell")) {
      const tk = withExchange(String(r[C.ticker] || "").trim().replace(/\.$/, ""), String(r[C.isin] || ""), String((C.priceCcy >= 0 && r[C.priceCcy]) || ""));
      if (!tk) continue;
      const qty = num(r, C.qty), rate = num(r, C.rate);
      let px = num(r, C.price);
      let pccy = String((C.priceCcy >= 0 && r[C.priceCcy]) || "").trim();
      if (!pccy || (pccy === accountCurrency && Number.isFinite(rate) && Math.abs(rate - 1) > 0.003)) pccy = ccyFromRate(rate, accountCurrency);
      // London prices come in pence (GBX) → pounds, so the app can value them
      if (/^GB[XP]$/i.test(pccy) && pccy !== "GBP") { pccy = "GBP"; if (Number.isFinite(px)) px = px / 100; }
      const p = pos.get(tk) || { ticker: tk, name: String(r[C.name] || tk).trim(), currency: pccy, qty: 0, costAcc: 0, costPx: 0, rateW: 0, lots: [], last: px, isin: r[C.isin] };
      p.last = px; p.currency = pccy;
      cash.fees += fees;
      if (a.includes("buy")) {
        p.qty += qty;
        p.costAcc += Number.isFinite(total) ? Math.abs(total) : qty * px / (rate || 1);
        p.costPx += qty * px;
        p.rateW += qty * px * (Number.isFinite(rate) && rate > 0 ? 1 / rate : NaN);
        p.lots.push({ date: t, qty, price: px, side: "BUY" });
      } else {
        const known = p.qty >= qty - 1e-6 && p.qty > 0;
        const share = known ? qty / p.qty : 0;
        const basis = p.costAcc * share, avgPx = known ? p.costPx / p.qty : NaN;
        const openFx = known && p.costPx ? p.rateW / p.costPx : NaN; // acc per 1 unit of price currency at open
        const closeFx = Number.isFinite(rate) && rate > 0 ? 1 / rate : NaN;
        const result = num(r, C.result);
        const gross = Number.isFinite(result) ? result : known && Number.isFinite(total) ? Math.abs(total) - basis : NaN;
        const fxEffect = Number.isFinite(openFx) && Number.isFinite(closeFx) ? qty * px * (closeFx - openFx) : NaN;
        trades.push({
          ticker: tk, brokerSymbol: tk, name: p.name, side: "BUY", dir: "long",
          openTime: p.lots[0]?.date || null, closeTime: t, qty,
          openPrice: avgPx, closePrice: px, currency: pccy,
          gross, pl: Number.isFinite(gross) ? gross - fees : NaN, fees, costAcc: known ? basis : NaN,
          fxOpen: openFx, fxClose: closeFx,
          fxEffect: pccy === accountCurrency ? 0 : fxEffect,
          priceEffect: pccy === accountCurrency ? gross : Number.isFinite(fxEffect) && Number.isFinite(gross) ? gross - fxEffect : NaN,
        });
        if (known) { p.qty -= qty; p.costAcc -= basis; p.costPx -= qty * avgPx; p.rateW -= p.rateW * share; } else { p.qty = 0; p.costAcc = 0; p.costPx = 0; p.rateW = 0; }
        if (p.qty < 1e-9) { p.qty = 0; p.costAcc = 0; p.costPx = 0; p.rateW = 0; p.lots = []; }
      }
      pos.set(tk, p);
    } else if (a.includes("dividend")) {
      // withholding tax is in the stock's currency; the rate is often "Not available" for dividends →
      // derive it from the payout (Total in account currency ÷ shares × net dividend per share)
      const rate = num(r, C.rate), whtCcy = C.whtCcy >= 0 ? String(r[C.whtCcy] || "").trim().toUpperCase() : "";
      const implied = Math.abs(z(total)) / (num(r, C.qty) * num(r, C.price));
      const k = whtCcy === accountCurrency ? 1 : Number.isFinite(rate) && rate > 0 ? 1 / rate : Number.isFinite(implied) && implied > 0 ? implied : 1;
      const wht = Math.abs(z(num(r, C.wht))) * k;
      cash.dividends += z(total);
      cash.taxes += wht;
      bump(t, "div", z(total) + wht); bump(t, "tax", wht); // total is after the withholding tax → gross = total + tax
      if (dayKey(t) && z(total) > 0) (cash.divs ||= []).push({ date: dayKey(t), ticker: String(r[C.ticker] || "").trim().toUpperCase(), isin: C.isin >= 0 ? String(r[C.isin] || "").trim() : "", gross: z(total) + wht, tax: wht });
    } else if (a.includes("deposit")) { cash.deposits += Math.abs(z(total)); bump(t, "dep", Math.abs(z(total))); }
    else if (a.includes("withdraw")) { cash.withdrawals += Math.abs(z(total)); bump(t, "wd", Math.abs(z(total))); }
    else if (a.includes("interest")) cash.interest += z(total);
  }

  const positions = [...pos.values()].filter((p) => p.qty > 1e-9).map((p) => ({
    ticker: p.ticker, brokerSymbol: p.ticker, name: p.name, qty: p.qty,
    avgPrice: p.costPx / p.qty, currency: p.currency, statementPrice: p.last,
    investedAcc: p.costAcc, lots: p.lots,
  }));
  if (Object.keys(byMonth).length) cash.byMonth = byMonth;
  const hasDeposits = cash.deposits > 0; // a partial export (no deposits) cannot give a reliable balance
  return { accountCurrency, positions, reportDate, trades: trades.reverse(), cashSummary: cash, cash: hasDeposits && balance > 0.5 ? { [accountCurrency]: Math.round(balance * 100) / 100 } : null };
}

// Kept with the portfolio so a later upload (another year) is combined with it: only the columns the reader uses.
const KEEP = ["action", "time", "ticker", "name", "isin", "id", "no. of shares", "price / share", "currency (price / share)", "exchange rate", "result", "total", "currency (total)",
  "withholding tax", "currency (withholding tax)", "currency conversion fee", "stamp duty reserve tax", "french transaction tax", "transaction fee"];
export function t212Raw(sheets) {
  const rows = Object.values(sheets)[0] || [];
  const hi = rows.findIndex((r) => (r || []).map(norm).includes("action") && (r || []).map(norm).some((c) => c.startsWith("time")));
  if (hi < 0) return [];
  const head = rows[hi].map((h) => String(h ?? "").trim());
  const idx = head.map((h, i) => [h, i]).filter(([h]) => KEEP.some((k) => norm(h) === k || norm(h).startsWith(k + " ("))).map(([, i]) => i);
  const cell = (v) => (v instanceof Date ? v.toISOString() : v ?? "");
  return [{ head: idx.map((i) => head[i]), rows: rows.slice(hi + 1).filter((r) => r && norm(r[head.findIndex((h) => norm(h) === "action")])).map((r) => idx.map((i) => cell(r[i]))) }];
}
// all uploads so far → one account
export function combineT212(tables) {
  const list = tables.filter((t) => t && Array.isArray(t.head)).map((t) => ({ sheet: [t.head, ...t.rows] }));
  if (!list.length) return null;
  return parseTrading212(mergeT212Sheets(list));
}
