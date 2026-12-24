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


// ── "Transactions history" export (CSV) from tastytrade (Activity → History → Download CSV) ──
// Columns (current export): Date, Type, Sub Type, Action, Symbol, Instrument Type, Description, Value,
// Quantity, Average Price, Commissions, Fees, Multiplier, …, Total, Currency. Older exports lack some.
const lc = (x) => String(x ?? "").trim().toLowerCase();
function csvDay(v) {
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString().slice(0, 10);
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const t = String(v ?? "").trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  m = t.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}
const cnum = (v) => (typeof v === "number" ? v : num(String(v ?? "").replace(/^--$/, "")));

export function parseTastyCsvRows(rows) {
  const h = rows.findIndex((r) => { const x = (r || []).map(lc); return x.includes("date") && x.includes("type") && x.includes("symbol") && (x.includes("quantity") || x.includes("description")); });
  if (h < 0) return null;
  const head = rows[h].map(lc);
  const col = (k) => head.indexOf(k);
  const C = { date: col("date"), type: col("type"), sub: col("sub type"), action: col("action"), sym: col("symbol"), inst: col("instrument type"), desc: col("description"),
    value: col("value"), qty: col("quantity"), avg: col("average price"), comm: col("commissions"), fees: col("fees"), mult: col("multiplier"), under: col("underlying symbol"), root: col("root symbol"), exp: col("expiration date"), strike: col("strike price"), cp: col("call or put") };
  const txs = []; const divs = []; const opts = []; let end = null, fees = 0, dividends = 0, interest = 0, deposits = 0, withdrawals = 0;
  const stats = { rows: 0, opt: 0, other: 0, from: null };
  for (const r of rows.slice(h + 1)) {
    if (!r || !r.length) continue;
    const date = csvDay(r[C.date]);
    if (!date) continue;
    if (!end || date > end) end = date;
    stats.rows++; if (!stats.from || date < stats.from) stats.from = date;
    const type = lc(r[C.type]), sub = lc(r[C.sub]), desc = String(r[C.desc] ?? "").trim();
    const value = cnum(r[C.value]);
    const cost = Math.abs(cnum(r[C.comm]) || 0) + Math.abs(cnum(r[C.fees]) || 0);
    if (type === "trade" || type === "receive deliver") {
      const inst = lc(r[C.inst]);
      if (/option/.test(inst)) {
        // an option row: kept as cash in / out per contract, closed when it is bought back, expires or is assigned
        const osym = String(r[C.sym] ?? "").trim().replace(/\s+/g, " ").toUpperCase();
        const under = String(r[C.under] ?? r[C.root] ?? "").trim().toUpperCase() || osym.split(" ")[0];
        const action = lc(r[C.action]).replace(/\s+/g, "_"), qy = Math.abs(cnum(r[C.qty])) || 0;
        const closing = /to_close/.test(action) || /expir|assign|exercis/.test(sub) || /expir|assign|exercis/i.test(desc);
        opts.push({ date, sym: osym, under, desc, cash: (Number.isFinite(value) ? value : 0) - cost, qty: qy, closing, exp: csvDay(r[C.exp]), cp: lc(r[C.cp]), strike: cnum(r[C.strike]) });
        fees += cost;
        stats.opt++;
        continue;
      }
      if (inst && inst !== "equity") { stats.other++; continue; } // futures, crypto: not read here
      const sym = String(r[C.sym] ?? "").trim().toUpperCase();
      if (!TICKER.test(sym)) { stats.other++; continue; }
      const action = lc(r[C.action]).replace(/\s+/g, "_");
      const dm = desc.match(/^(BOUGHT|SOLD)\s+([\d,.]+)\s+(?:[A-Z./]+\s+)?@\s*([\d,.]+)/i);
      let side = /^buy/.test(action) ? "BUY" : /^sell/.test(action) ? "SELL" : dm ? (/^bought/i.test(dm[1]) ? "BUY" : "SELL") : Number.isFinite(value) ? (value < 0 ? "BUY" : "SELL") : null;
      if (!side) { stats.other++; continue; }
      const short = action === "sell_to_open" || action === "buy_to_close";
      const qty = Math.abs(cnum(r[C.qty])) || (dm ? num(dm[2]) : NaN);
      const price = Math.abs(cnum(r[C.avg])) || (dm ? num(dm[3]) : NaN) || (Number.isFinite(value) && qty ? Math.abs(value) / qty : NaN);
      if (!(qty > 0) || !(price > 0)) { stats.other++; continue; }
      const gross = Number.isFinite(value) && value !== 0 ? Math.abs(value) : qty * price;
      fees += cost;
      txs.push({ side, short, date, name: sym, symbol: sym, cusip: null, qty, price, amount: side === "BUY" ? gross + cost : gross - cost });
    } else if (type === "money movement") {
      if (!Number.isFinite(value)) continue;
      if (sub.includes("dividend") || /dividend/i.test(desc)) { dividends += value; if (value > 0) divs.push({ date, ticker: String(r[C.sym] ?? "").trim().toUpperCase(), gross: value, tax: 0 }); }
      else if (sub.includes("withholding") || /withhold|tax/i.test(desc)) { const d = divs.find((x) => x.date === date && x.ticker === String(r[C.sym] ?? "").trim().toUpperCase()); if (d) d.tax += -value; }
      else if (sub.includes("interest") || /interest/i.test(desc)) interest += value;
      else if (sub.includes("deposit") || (sub.includes("transfer") && value > 0)) deposits += value;
      else if (sub.includes("withdrawal") || (sub.includes("transfer") && value < 0)) withdrawals += -value;
      else if (sub.includes("fee") || /fee/i.test(desc)) fees += -value;
    }
  }
  return { holdings: [], txs, opts, end: end ? new Date(end + "T12:00:00Z") : null, cash: NaN, isTasty: true, csv: true, divs, stats: { ...stats, to: end } };
}

async function readCsvRows(file) {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  let wb = null;
  if (/\.(csv|txt)$/i.test(file.name || "") || /csv|text\/plain/.test(file.type || "")) {
    const text = new TextDecoder("utf-8").decode(buf);
    if (!text.includes("\uFFFD")) {
      const t = text.replace(/^\uFEFF/, "");
      const first = t.split(/\r?\n/, 1)[0];
      const semi = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length; // a localized export: "a;b;c" with decimal commas
      wb = XLSX.read(t, { type: "string", cellDates: true, raw: true, ...(semi ? { FS: ";" } : {}) });
      if (semi) wb.__decimalComma = true;
    }
  }
  wb ||= XLSX.read(buf, { type: "array", cellDates: true });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" });
  if (wb.__decimalComma) for (const r of rows) for (let i = 0; i < r.length; i++) {
    const v = r[i];
    if (typeof v === "string" && /^[-+(]?\$?[\d\s.\u00a0]*,\d+\)?$/.test(v.trim())) r[i] = v.trim().replace(/[\s.\u00a0]/g, "").replace(",", ".");
  }
  return rows;
}

// several monthly statements → one account (newest holdings, all transactions in date order)
export function combineTastyStatements(stmts) {
  // statements stored with the portfolio come back with the date as text; the same month uploaded twice counts once
  const byEnd = new Map();
  stmts.forEach((s, i) => { const end = s.end ? new Date(s.end) : null; const v = { ...s, end: end && !isNaN(end) ? end : null }; byEnd.set(v.end ? `${v.csv ? "csv:" + v.txs.length + ":" : ""}${v.end.toISOString().slice(0, 10)}` : `x${i}`, v); });
  stmts = [...byEnd.values()];
  const list = stmts.filter((s) => s.holdings.length || s.txs.length || (s.opts || []).length || (s.divs || []).length).sort((a, b) => (a.end?.getTime() || 0) - (b.end?.getTime() || 0));
  if (!list.length) throw new Error("Tastytrade: ve výpisu nebyly nalezeny žádné pozice ani obchody.");
  const last = list[list.length - 1];
  // the same trade in a PDF statement and in the CSV history (or in two overlapping CSVs) → once (the CSV row knows the ticker)
  const seenTx = new Map();
  // the CSV history is complete for its period → PDF trades inside that period are left out
  // (the PDF may list one order as several fills or the other way round, so they cannot be matched one by one)
  const csvSpans = list.filter((x) => x.csv && x.txs.length).map((x) => {
    const ds = x.txs.map((t) => String(t.date)).sort();
    return [x.stats?.from || ds[0], ds[ds.length - 1] > (x.end ? x.end.toISOString().slice(0, 10) : "") ? ds[ds.length - 1] : x.end.toISOString().slice(0, 10)];
  });
  const inCsv = (d) => csvSpans.some(([a, b]) => String(d) >= a && String(d) <= b);
  // CSV histories: an identical row repeated within ONE file is a real second fill (e.g. 2× "Bought 50 AMR"),
  // but the same row in two uploaded files (overlapping periods, the same file twice) counts once →
  // per row key the most copies any single file has. PDF trades only outside the CSV periods.
  const txKey = (t) => `${t.date}|${t.side}|${+Number(t.qty).toFixed(6)}|${Number(t.price).toFixed(2)}`;
  const bestOf = (lists) => {
    const best = new Map();
    for (const rows of lists) {
      const cnt = new Map();
      for (const t of rows) { const k = txKey(t); (cnt.get(k) || cnt.set(k, []).get(k)).push(t); }
      for (const [k, c] of cnt) if (!best.has(k) || best.get(k).length < c.length) best.set(k, c);
    }
    return best;
  };
  const csvBest = bestOf(list.filter((x) => x.csv).map((x) => x.txs));
  const pdfBest = bestOf(list.filter((x) => !x.csv).map((x) => x.txs.filter((t) => !inCsv(t.date))));
  for (const [k, c] of [...pdfBest, ...csvBest]) seenTx.set(k, [...(seenTx.get(k) || []), ...c]);
  const txs = [...seenTx.values()].flat().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  // name → symbol from the holdings tables (transactions show only the name and CUSIP)
  const symByName = {};
  for (const s of list) for (const h of s.holdings) symByName[h.name.toUpperCase()] = h.symbol;
  const keyOf = (t) => t.symbol || symByName[String(t.name).toUpperCase()] || (t.cusip ? `CUSIP:${t.cusip}` : t.name);

  // FIFO lots per instrument + realized trades
  const book = {}; const closed = [];
  for (const t of txs) {
    if (t.short) continue; // short sells / covers are not long positions
    const k = keyOf(t);
    const q = (book[k] ||= []);
    if (t.side === "BUY") { q.push({ date: t.date, qty: t.qty, cost: t.amount, price: t.price }); continue; }
    let left = t.qty, basis = 0, known = true;
    // cash flows of this sale in USD by day (for the tax summary at the ČNB rate of each day):
    // + gross proceeds and − sale fees on the sale day, − cost of each FIFO lot on its purchase day
    const sellFee = Math.max(0, t.qty * t.price - t.amount);
    const flows = [{ date: t.date, amt: t.qty * t.price }, ...(sellFee > 0 ? [{ date: t.date, amt: -sellFee }] : [])];
    let firstBuy = null;
    while (left > 1e-9) {
      const l = q[0];
      if (!l) { known = false; break; }
      const take = Math.min(l.qty, left), part = l.cost * (take / l.qty);
      basis += part; l.cost -= part; l.qty -= take; left -= take;
      flows.push({ date: l.date, amt: -part });
      if (l.date && (!firstBuy || l.date < firstBuy)) firstBuy = l.date;
      if (l.qty < 1e-9) q.shift();
    }
    closed.push({
      openTime: firstBuy ? `${firstBuy}T16:00:00.000Z` : null, flows: known ? flows : null,
      key: k, name: t.name, cusip: t.cusip, side: "BUY", dir: "long", closeTime: t.date ? `${t.date}T16:00:00.000Z` : null, qty: t.qty,
      openPrice: known ? basis / t.qty : NaN, closePrice: t.price, currency: "USD",
      pl: known ? t.amount - basis : NaN, gross: known ? t.qty * t.price - basis : NaN,
      fees: Math.max(0, t.qty * t.price - t.amount), costAcc: known ? basis : NaN, priceEffect: known ? t.amount - basis : NaN, fxEffect: 0,
    });
  }

  // options (CSV history): one result per contract once it is closed, expired or assigned – booked under the underlying stock
  // the same row in two uploads counts once, but identical rows within one upload are separate fills (e.g. 3× "Sold 3 @ 2.16")
  const most = (lists, keyOf) => {
    const best = new Map();
    for (const rows of lists) {
      const cnt = new Map();
      for (const o of rows) { const k = keyOf(o); const c = (cnt.get(k) || []); c.push(o); cnt.set(k, c); }
      for (const [k, c] of cnt) if (!best.has(k) || best.get(k).length < c.length) best.set(k, c);
    }
    return [...best.values()].flat();
  };
  const optRows = { values: () => most(list.map((st) => st.opts || []), (o) => `${o.date}|${o.sym}|${o.cash}|${o.qty}|${o.desc}`) };
  const lastDay = list.reduce((m, st) => (st.end && st.end.toISOString().slice(0, 10) > m ? st.end.toISOString().slice(0, 10) : m), "");
  const bySym = {};
  for (const o of [...optRows.values()].sort((a, b) => a.date.localeCompare(b.date))) (bySym[o.sym] ||= []).push(o);
  for (const [sym, rows] of Object.entries(bySym)) {
    let open = 0, maxOpen = 0;
    for (const o of rows) { open += o.closing ? -o.qty : o.qty; maxOpen = Math.max(maxOpen, open); }
    const exp = rows.find((o) => o.exp)?.exp;
    if (!(Math.abs(open) < 1e-9 || (exp && exp < lastDay))) continue; // still open
    const pl = rows.reduce((a, o) => a + o.cash, 0);
    const paid = rows.reduce((a, o) => a + (o.cash < 0 ? -o.cash : 0), 0);
    const f = rows[0], l = rows[rows.length - 1];
    const kind = f.cp ? (/^p/.test(f.cp) ? "put" : "call") : /put/i.test(sym + f.desc) ? "put" : /call/i.test(sym + f.desc) ? "call" : "";
    const label = [kind, Number.isFinite(f.strike) ? f.strike : "", exp ? `exp. ${+exp.slice(8, 10)}. ${+exp.slice(5, 7)}. ${exp.slice(0, 4)}` : ""].filter(Boolean).join(" ");
    closed.push({
      key: f.under, name: `${f.under} – opce ${label}`.trim(), cusip: null, option: true, side: "BUY", dir: "long",
      openTime: `${f.date}T16:00:00.000Z`, closeTime: `${l.date}T16:00:00.000Z`, qty: maxOpen || f.qty || 1,
      flows: rows.map((o) => ({ date: o.date, amt: o.cash })),
      openPrice: NaN, closePrice: NaN, currency: "USD", pl, gross: pl, fees: 0, costAcc: paid, priceEffect: pl, fxEffect: 0,
    });
  }

  // holdings: the newest PDF statement, then the trades after it (CSV history); CSV only → net of all its trades
  const base = [...list].reverse().find((s) => s.holdings.length);
  const baseEnd = base?.end ? base.end.toISOString().slice(0, 10) : "";
  const hold = new Map();
  for (const h of base?.holdings || []) hold.set(h.symbol, { qty: h.qty, price: h.price, name: h.name });
  for (const t of txs) {
    if (base && !(String(t.date) > baseEnd)) continue;
    if (t.short) continue;
    const k = keyOf(t);
    const x = hold.get(k) || { qty: 0, price: t.price, name: t.name };
    x.qty += t.side === "BUY" ? t.qty : -t.qty; x.price = t.price;
    hold.set(k, x);
  }
  const positions = [...hold.entries()].filter(([k, h]) => h.qty > 1e-6 && TICKER.test(k)).map(([sym, h]) => {
    const q = book[sym] || [];
    const held = q.reduce((s, l) => s + l.qty, 0);
    const explained = Math.abs(held - h.qty) <= Math.max(1e-6, h.qty * 1e-6);
    const cost = q.reduce((s, l) => s + l.cost, 0);
    const cusip = txs.find((t) => keyOf(t) === sym && t.cusip)?.cusip;
    return {
      ticker: sym, brokerSymbol: sym, name: titleCase(h.name), isin: cusipToIsin(cusip) || undefined, category: "STOCK",
      qty: h.qty, avgPrice: explained && held > 0 ? cost / held : NaN, avgFromTrades: explained,
      currency: "USD", statementPrice: h.price, statementFx: 1,
      lots: explained ? q.map((l) => ({ date: l.date ? `${l.date}T16:00:00.000Z` : null, qty: l.qty, price: l.cost / l.qty, side: "BUY" })) : [],
    };
  });


  const fees = closed.reduce((s, t) => s + (t.fees || 0), 0) + txs.filter((t) => t.side === "BUY").reduce((s, t) => s + Math.max(0, t.amount - t.qty * t.price), 0);
  return {
    accountCurrency: "USD", positions,
    reportDate: last.end ? last.end.toISOString() : null,
    cash: base === last && Number.isFinite(last.cash) ? { USD: last.cash } : {},
    trades: closed, cashSummary: (() => {
      // dividends from the CSV history (the PDF statements are not read for them); the same payment in two CSVs → once
      const divs = most(list.map((st) => st.divs || []), (d) => `${d.date}|${d.ticker}|${d.gross}`);
      const cs = { fees, taxes: divs.reduce((x, d) => x + (d.tax || 0), 0), dividends: divs.reduce((x, d) => x + d.gross, 0), interest: 0, deposits: 0, withdrawals: 0 };
      if (list.some((st) => st.csv)) { cs.divs = divs; cs.byMonth = {}; for (const d of divs) { const m = d.date.slice(0, 7); const b = (cs.byMonth[m] ||= { dep: 0, wd: 0, div: 0, tax: 0 }); b.div += d.gross; b.tax += d.tax || 0; } }
      return cs;
    })(),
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
    t.ticker = tk; t.brokerSymbol = tk; if (!t.option) t.name = titleCase(t.name); delete t.key; delete t.cusip;
  }
  return res;
}
// statement as it is kept with the portfolio (so a later upload is combined with it)
const keep = (s) => ({ holdings: s.holdings, txs: s.txs, end: s.end ? s.end.toISOString() : null, cash: Number.isFinite(s.cash) ? s.cash : null, isTasty: s.isTasty, ...(s.csv ? { csv: true, divs: s.divs || [], opts: s.opts || [], stats: s.stats || null } : {}) });

// everything uploaded so far (this and earlier uploads) → one account, like Fio
export function combineTastyAll(stmts, isinMap = {}) {
  return applyNames(combineTastyStatements(stmts.map((s) => ({ ...s, cash: s.cash ?? NaN }))), isinMap);
}

export function parseTastyPages(pagesList) {
  return combineTastyStatements(pagesList.map(parseStatement));
}

export async function parseTastytradePdf(files) {
  const list = Array.isArray(files) ? files : [files];
  let pdfjsP = null;
  const pdfjsLoad = () => (pdfjsP ||= (async () => {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
    return pdfjs;
  })());
  const stmts = [];
  for (const f of list) {
    const isPdf = /\.pdf$/i.test(f.name || "") || f.type === "application/pdf";
    if (!isPdf) {
      const st = parseTastyCsvRows(await readCsvRows(f));
      if (!st) throw new Error("Tastytrade: tahle tabulka nevypadá jako historie transakcí z tastytrade (chybí sloupce Date, Type, Symbol). Stáhněte ji v tastytrade: Activity → History → Download CSV, nebo nahrajte měsíční PDF výpisy.");
      if (!st.txs.length && !(st.divs || []).length) throw new Error("Tastytrade: v tabulce nejsou žádné obchody s akciemi. Zkontrolujte, že je v tastytrade nastavené období od založení účtu (Activity → History → období → Download CSV).");
      stmts.push(st);
      continue;
    }
    stmts.push(parseStatement(await pdfItemsFrom(await pdfjsLoad(), new Uint8Array(await f.arrayBuffer()))));
  }
  if (!stmts.some((s) => s.isTasty || s.holdings.length)) throw new Error("Tastytrade: tohle nevypadá jako měsíční výpis od Tastytrade (Apex Clearing).");
  const res = combineTastyStatements(stmts);
  const isinMap = await lookupTickers(res);
  // what the CSV history gave (shown after the upload, so the user sees whether the whole year came in)
  let note = null;
  const cs = stmts.filter((x) => x.csv && x.stats);
  if (cs.length) {
    const t = cs.flatMap((x) => x.txs);
    const buys = t.filter((x) => x.side === "BUY").length, sells = t.length - buys;
    const from = cs.map((x) => x.stats.from).filter(Boolean).sort()[0], to = cs.map((x) => x.stats.to).filter(Boolean).sort().pop();
    const d = (v) => (v ? `${+v.slice(8, 10)}. ${+v.slice(5, 7)}. ${v.slice(0, 4)}` : "?");
    const opt = cs.reduce((a, x) => a + x.stats.opt, 0);
    const optDone = res.trades.filter((x) => x.option).length;
    note = `Tastytrade: z tabulky načteno ${t.length} obchodů s akciemi (${buys} nákupů, ${sells} prodejů) za období ${d(from)} – ${d(to)}.${opt ? ` Opce: ${opt} řádků, ${optDone} uzavřených opcí započteno k jejich akciím.` : ""} Pozice a prodeje najdete v dlaždici Tastytrade a v Obchodech.`;
  }
  return { ...applyNames(res, isinMap), raw: stmts.map(keep), isinMap, note };
}
