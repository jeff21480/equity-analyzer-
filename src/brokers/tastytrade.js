// Tastytrade monthly "Account Statement" (PDF, cleared by Apex Clearing).
// Reads the holdings table (symbol, quantity, price, market value), the cash balance and the
// "Buy / Sell transactions" of the month. The statement has no average cost, so it is rebuilt
// from the transactions when they explain the whole holding (several months can be uploaded
// together – the more history, the more holdings get a purchase price). Prices are in USD.
//
// The pages are printed rotated: a table row runs along one axis and the columns along the
// other. The axis is detected from the "BOUGHT/SOLD" (or holding symbol) cells.

import { pdfItemsFrom, resolveIsins } from "./degiro.js";

const num = (s) => {
  const t = String(s ?? "").replace(/[$\s,]/g, "");
  if (!/\d/.test(t)) return NaN;
  const v = Number(t.replace(/^\((.*)\)$/, "-$1"));
  return Number.isFinite(v) ? v : NaN;
};
const isNum = (s) => /^\(?-?\$?[\d,]+(\.\d+)?\)?$/.test(String(s).trim());

// CUSIP → ISIN (US securities: "US" + CUSIP + check digit); others (e.g. Cayman "G…") → null
export function cusipToIsin(cusip) {
  const c = String(cusip || "").toUpperCase();
  if (!/^[0-9]{3}[0-9A-Z]{5}[0-9]$/.test(c)) return null;
  const body = "US" + c;
  const digits = [...body].map((ch) => (/\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55))).join("");
  let sum = 0;
  [...digits].reverse().forEach((d, i) => { let n = Number(d); if (i % 2 === 0) { n *= 2; if (n > 9) n -= 9; } sum += n; });
  return body + ((10 - (sum % 10)) % 10);
}

const SIDE = /^(BOUGHT|SOLD|BOUGHT TO COVER|SOLD SHORT)$/;
const TICKER = /^[A-Z]{1,5}([./][A-Z])?$/;
const HEAD_WORDS = new Set(["SYMBOL/", "CUSIP", "TYPE", "ACCOUNT", "PRICE", "QUANTITY", "DATE", "C", "M", "TUA"]);

// one page: { holdings:[{symbol,name,qty,price,value}], txs:[{side,date,name,cusip,qty,price,amount}] }
function parsePage(items) {
  const out = { holdings: [], txs: [] };
  const sides = items.filter((i) => SIDE.test(i.s));
  const symHead = items.find((i) => i.s === "SYMBOL/");
  // axis: rows differ along "row" coordinate; rotated pages → rows along x
  const probe = sides.length > 1 ? sides : symHead ? items.filter((i) => Math.abs(i.y - symHead.y) < 3 && TICKER.test(i.s) && !HEAD_WORDS.has(i.s)) : [];
  const spread = (k) => (probe.length ? Math.max(...probe.map((i) => i[k])) - Math.min(...probe.map((i) => i[k])) : 0);
  const rotated = probe.length > 1 ? spread("x") > spread("y") : true;
  const r = (i) => (rotated ? i.x : -i.y); // grows in reading order of rows
  const c = (i) => (rotated ? i.y : i.x); // grows left → right in a row
  const rowItems = (a, next) => items.filter((i) => r(i) > r(a) - 7 && r(i) < (next ? r(next) - 3 : r(a) + 40));
  const sameRow = (a) => items.filter((i) => Math.abs(r(i) - r(a)) <= 9);

  // holdings
  if (symHead) {
    const anchors = items.filter((i) => Math.abs(c(i) - c(symHead)) < 3 && r(i) > r(symHead) + 5 && TICKER.test(i.s) && !HEAD_WORDS.has(i.s)).sort((a, b) => r(a) - r(b));
    const descHead = items.find((i) => i.s === "DESCRIPTION" && Math.abs(r(i) - r(symHead)) < 15);
    for (const a of anchors) {
      const row = sameRow(a);
      const nums = row.filter((i) => c(i) > c(a) + 5 && isNum(i.s)).sort((p, q) => c(p) - c(q)).map((i) => num(i.s));
      const [qty, price, value] = nums;
      const name = descHead ? row.filter((i) => Math.abs(c(i) - c(descHead)) < 4).map((i) => i.s).join(" ") : "";
      if (qty > 0 && price > 0) out.holdings.push({ symbol: a.s, name: name || a.s, qty, price, value });
    }
  }
  // transactions
  const ordered = sides.sort((a, b) => r(a) - r(b));
  ordered.forEach((a, k) => {
    const row = sameRow(a);
    const nums = row.filter((i) => c(i) > c(a) + 5 && isNum(i.s) && !/^\d{2}\/\d{2}\/\d{2}$/.test(i.s)).sort((p, q) => c(p) - c(q)).map((i) => num(i.s));
    const [qty, price, amount] = nums;
    const date = row.find((i) => /^\d{2}\/\d{2}\/\d{2}$/.test(i.s))?.s;
    const block = rowItems(a, ordered[k + 1]);
    const cusip = (block.map((i) => i.s.match(/^CUSIP:\s*([0-9A-Z]{9})$/)).find(Boolean) || [])[1] || null;
    const exec = (block.map((i) => i.s.match(/^EXEC TIME:\s*(\d{4}-\d{2}-\d{2})/)).find(Boolean) || [])[1] || null;
    const nameCell = row.filter((i) => c(i) > c(a) + 5 && /[A-Z]{2,}/.test(i.s) && !isNum(i.s) && !/^\d/.test(i.s)).sort((p, q) => c(p) - c(q))[0];
    if (!(qty > 0) || !Number.isFinite(price)) return;
    const d = exec || (date ? `20${date.slice(6, 8)}-${date.slice(0, 2)}-${date.slice(3, 5)}` : null);
    out.txs.push({ side: /^BOUGHT/.test(a.s) ? "BUY" : "SELL", short: /SHORT|COVER/.test(a.s), date: d, name: nameCell?.s || "", cusip, qty, price, amount: Number.isFinite(amount) ? amount : qty * price });
  });
  return out;
}

function parseStatement(pages) {
  const all = pages.flat();
  const holdings = [], txs = [];
  for (const p of pages) { const r = parsePage(p); holdings.push(...r.holdings); txs.push(...r.txs); }
  // period end ("October 1, 2026 - October 31, 2026")
  const per = all.map((i) => i.s.match(/^([A-Z][a-z]+ \d{1,2}, \d{4}) - ([A-Z][a-z]+ \d{1,2}, \d{4})$/)).find(Boolean);
  const end = per ? new Date(per[2] + " 12:00 UTC") : null;
  // closing cash: the first number in the "Cash account" line on page 1 nearest "CLOSING BALANCE"
  let cash = NaN;
  const p1 = pages[0] || [];
  const closing = p1.find((i) => i.s === "CLOSING BALANCE");
  if (closing) {
    const cands = p1.filter((i) => /^\$[\d,]+\.\d{2}$/.test(i.s) && Math.abs(i.y - closing.y) < 30).sort((a, b) => a.x - b.x);
    if (cands.length) cash = num(cands[0].s);
  }
  return { holdings, txs, end: end && !isNaN(end) ? end : null, cash, isTasty: all.some((i) => /Apex Clearing/i.test(i.s)) };
}

// several monthly statements → one account (newest holdings, all transactions in date order)
export function combineTastyStatements(stmts) {
  // statements stored with the portfolio come back with the date as text; the same month uploaded twice counts once
  const byEnd = new Map();
  stmts.forEach((s, i) => { const end = s.end ? new Date(s.end) : null; const v = { ...s, end: end && !isNaN(end) ? end : null }; byEnd.set(v.end ? v.end.toISOString().slice(0, 10) : `x${i}`, v); });
  stmts = [...byEnd.values()];
  const list = stmts.filter((s) => s.holdings.length || s.txs.length).sort((a, b) => (a.end?.getTime() || 0) - (b.end?.getTime() || 0));
  if (!list.length) throw new Error("Tastytrade: ve výpisu nebyly nalezeny žádné pozice ani obchody.");
  const last = list[list.length - 1];
  const txs = list.flatMap((s) => s.txs).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  // name → symbol from the holdings tables (transactions show only the name and CUSIP)
  const symByName = {};
  for (const s of list) for (const h of s.holdings) symByName[h.name.toUpperCase()] = h.symbol;
  const keyOf = (t) => symByName[t.name.toUpperCase()] || (t.cusip ? `CUSIP:${t.cusip}` : t.name);

  // FIFO lots per instrument + realized trades
  const book = {}; const closed = [];
  for (const t of txs) {
    const k = keyOf(t);
    const q = (book[k] ||= []);
    if (t.side === "BUY") { q.push({ date: t.date, qty: t.qty, cost: t.amount, price: t.price }); continue; }
    let left = t.qty, basis = 0, known = true;
    while (left > 1e-9) {
      const l = q[0];
      if (!l) { known = false; break; }
      const take = Math.min(l.qty, left), part = l.cost * (take / l.qty);
      basis += part; l.cost -= part; l.qty -= take; left -= take;
      if (l.qty < 1e-9) q.shift();
    }
    closed.push({
      key: k, name: t.name, cusip: t.cusip, side: "BUY", dir: "long", closeTime: t.date ? `${t.date}T16:00:00.000Z` : null, qty: t.qty,
      openPrice: known ? basis / t.qty : NaN, closePrice: t.price, currency: "USD",
      pl: known ? t.amount - basis : NaN, gross: known ? t.qty * t.price - basis : NaN,
      fees: Math.max(0, t.qty * t.price - t.amount), costAcc: known ? basis : NaN, priceEffect: known ? t.amount - basis : NaN, fxEffect: 0,
    });
  }

  const positions = last.holdings.map((h) => {
    const q = book[h.symbol] || [];
    const held = q.reduce((s, l) => s + l.qty, 0);
    const explained = Math.abs(held - h.qty) <= Math.max(1e-6, h.qty * 1e-6);
    const cost = q.reduce((s, l) => s + l.cost, 0);
    const cusip = txs.find((t) => keyOf(t) === h.symbol && t.cusip)?.cusip;
    return {
      ticker: h.symbol, brokerSymbol: h.symbol, name: titleCase(h.name), isin: cusipToIsin(cusip) || undefined, category: "STOCK",
      qty: h.qty, avgPrice: explained && held > 0 ? cost / held : NaN, avgFromTrades: explained,
      currency: "USD", statementPrice: h.price, statementFx: 1,
      lots: explained ? q.map((l) => ({ date: l.date ? `${l.date}T16:00:00.000Z` : null, qty: l.qty, price: l.cost / l.qty, side: "BUY" })) : [],
    };
  });

  const fees = closed.reduce((s, t) => s + (t.fees || 0), 0) + txs.filter((t) => t.side === "BUY").reduce((s, t) => s + Math.max(0, t.amount - t.qty * t.price), 0);
  return {
    accountCurrency: "USD", positions,
    reportDate: last.end ? last.end.toISOString() : null,
    cash: Number.isFinite(last.cash) ? { USD: last.cash } : {},
    trades: closed, cashSummary: { fees, taxes: 0, dividends: 0, interest: 0, deposits: 0, withdrawals: 0 },
  };
}

const titleCase = (s) => String(s).toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Inc|Ltd|Corp|Co)\b/g, (m) => m);

// tickers for sold instruments known only by CUSIP / name (ISIN lookup on the server)
async function lookupTickers(res, known = {}) {
  const need = res.trades.filter((t) => !TICKER.test(t.key));
  const isins = [...new Set(need.map((t) => cusipToIsin(t.cusip)).filter((i) => i && !known[i]))];
  let found = {};
  if (isins.length) {
    try { found = Object.fromEntries((await resolveIsins(isins.map((isin) => ({ isin, name: "" })))).map((p) => [p.isin, p.ticker])); } catch { /* offline */ }
  }
  return { ...known, ...found };
}
function applyNames(res, found = {}) {
  for (const t of res.trades) {
    const tk = TICKER.test(t.key) ? t.key : found[cusipToIsin(t.cusip)] || t.name.split(/\s+/)[0];
    t.ticker = tk; t.brokerSymbol = tk; t.name = titleCase(t.name); delete t.key; delete t.cusip;
  }
  return res;
}
// statement as it is kept with the portfolio (so a later upload is combined with it)
const keep = (s) => ({ holdings: s.holdings, txs: s.txs, end: s.end ? s.end.toISOString() : null, cash: Number.isFinite(s.cash) ? s.cash : null, isTasty: s.isTasty });

// everything uploaded so far (this and earlier uploads) → one account, like Fio
export function combineTastyAll(stmts, isinMap = {}) {
  return applyNames(combineTastyStatements(stmts.map((s) => ({ ...s, cash: s.cash ?? NaN }))), isinMap);
}

export function parseTastyPages(pagesList) {
  return combineTastyStatements(pagesList.map(parseStatement));
}

export async function parseTastytradePdf(files) {
  const list = Array.isArray(files) ? files : [files];
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const pagesList = [];
  for (const f of list) pagesList.push(await pdfItemsFrom(pdfjs, new Uint8Array(await f.arrayBuffer())));
  const stmts = pagesList.map(parseStatement);
  if (!stmts.some((s) => s.isTasty || s.holdings.length)) throw new Error("Tastytrade: tohle nevypadá jako měsíční výpis od Tastytrade (Apex Clearing).");
  const res = combineTastyStatements(stmts);
  const isinMap = await lookupTickers(res);
  return { ...applyNames(res, isinMap), raw: stmts.map(keep), isinMap };
}
