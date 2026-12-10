// Fio e-Broker – quarterly PDF statement ("Výpis z účtu", Obchodní účet).
// Several statements can be uploaded at once (all quarters since the account was opened):
// trades are matched FIFO across them, holdings come from the newest one.
// Personal data in the header (name, address, IBAN, account numbers) is never read.
import { resolveIsins } from "./degiro.js";

const DATE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/;
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const CCY = /^[A-Z]{3}$/;
const num = (s) => {
  const v = parseFloat(String(s ?? "").replace(/[\s ]/g, "").replace(/%$/, "").replace(",", "."));
  return Number.isFinite(v) ? v : NaN;
};
const isNum = (s) => /^-?[\d\s ]+(,\d+)?$/.test(String(s ?? "").trim());
const dayOf = (s) => { const m = DATE.exec(String(s).trim()); return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null; };
const isoOf = (s) => {
  const m = DATE.exec(String(s).trim());
  if (!m) return null;
  // Prague time → UTC (good enough: CET/CEST differ by one hour)
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 12), +(m[5] || 0)) - 3600e3);
  return d.toISOString();
};
const titleCase = (s) => String(s).toLowerCase().replace(/(^|[\s.\-/])([a-zà-ž])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Etf|Ucits|Sp|Usd|Eur)\b/g, (m) => m.toUpperCase());

const kind = (o) => {
  const s = o.op;
  if (o.isin && /^Nákup/i.test(s)) return "BUY";
  if (o.isin && /^Prodej/i.test(s)) return "SELL";
  if (/daň/i.test(s)) return "TAX";
  if (/dividend|výnos|kupón|kupon/i.test(s)) return "DIV";
  return "CASH";
};

// one statement → { end, cash, rates, summary, ops, holdings, isFio }
export function parseFioLines(lines) {
  const out = { end: null, cash: {}, rates: { CZK: 1 }, summary: {}, ops: [], holdings: [], isFio: false };
  let section = null, ccy = null, cur = null;
  const flush = () => { if (cur) out.ops.push(cur); cur = null; };
  for (const row of lines) {
    const cells = row.map((c) => String(c).trim()).filter(Boolean);
    if (!cells.length) continue;
    const first = cells[0];
    if (/FIOBCZPP|Fio banka/i.test(cells.join(" "))) out.isFio = true;
    if (first === "Výpis za období:" && cells[1]) {
      const m = cells[1].split(/[–-]/).map((x) => x.trim());
      const e = dayOf(m[1] || m[0]); if (e) out.end = e;
      continue;
    }
    // page footer "1 z", "2" / bank address → ends the running operation
    if (/^\d+ z$/.test(first) || /^Fio banka, a\.s\./.test(first)) { flush(); continue; }
    if (first === "Stav peněžních prostředků") { flush(); section = "cash"; continue; }
    if (first === "Souhrn za období") { flush(); section = "summary"; continue; }
    const opHead = /^Výpis operací v ([A-Z]{3})/.exec(first);
    if (opHead) { flush(); section = "ops"; ccy = opHead[1]; continue; }
    if (/^Stav IN ke konci období/.test(first)) { flush(); section = "holdings"; continue; }
    if (/^(Informace o pravidelné|Ilustrativní příklad|Vysvětlivky pojmů|Sdělení a informace)/.test(first)) { flush(); section = null; continue; }

    if (section === "cash" && CCY.test(first) && cells.length >= 3 && isNum(cells[2])) {
      out.cash[first] = num(cells[2]);
      const r = /^1 ([A-Z]{3}) ([\d\s,]+) CZK$/.exec(cells[3] || "");
      if (r) out.rates[r[1]] = num(r[2]);
      continue;
    }
    if (section === "summary" && CCY.test(first) && cells.length >= 8 && isNum(cells[1])) {
      const [buys, sells, fees, deposits, withdrawals, income, tax] = cells.slice(1, 8).map(num);
      out.summary[first] = { buys, sells, fees, deposits, withdrawals, income, tax };
      continue;
    }
    if (section === "holdings") {
      const i = cells.findIndex((c) => ISIN.test(c));
      if (i > 0) {
        const nums = cells.slice(i + 1).filter(isNum).map(num);
        const hc = cells.slice(i + 1).find((c) => CCY.test(c));
        out.holdings.push({ name: cells.slice(0, i).join(" "), isin: cells[i], qty: nums[0], price: nums[1], ccy: hc || null });
      }
      continue;
    }
    if (section !== "ops") continue;
    if (DATE.test(first)) {
      flush();
      const isin = cells.find((c) => ISIN.test(c));
      if (isin) {
        const i = cells.indexOf(isin);
        cur = { ccy, time: isoOf(first), day: dayOf(first), name: cells.slice(1, i).join(" "), isin, qty: num(cells[i + 1]), volume: num(cells[i + 2]), more: [] };
      } else {
        cur = { ccy, time: isoOf(first), day: dayOf(first), name: cells[1] || "", isin: null, qty: num(cells[2]), volume: num(cells[3]), more: [] };
      }
      continue;
    }
    if (cur) cur.more.push(cells);
  }
  flush();
  // 2nd line: [market?, operation, unit price]; 3rd line: [operation ID, detail?, fees]
  for (const o of out.ops) {
    const l2 = o.more[0] || [], l3 = o.more[1] || [];
    const p = l2.length && isNum(l2[l2.length - 1]) ? l2.length - 1 : -1;
    o.price = p >= 0 ? num(l2[p]) : NaN;
    o.op = (p >= 0 ? l2.slice(0, p) : l2).join(" ");
    o.fee = l3.length > 1 && isNum(l3[l3.length - 1]) ? num(l3[l3.length - 1]) : 0;
    o.kind = kind(o);
    if (!o.isin) o.name = o.ccy;
    delete o.more; delete o.op;
  }
  return out;
}

// several statements → one account
export function combineFioStatements(stmts, isinMap = {}) {
  const list = stmts.filter((s) => s.ops.length || s.holdings.length || Object.keys(s.cash).length).sort((a, b) => String(a.end).localeCompare(String(b.end)));
  if (!list.length) throw new Error("Fio: ve výpisu nebyly nalezeny žádné obchody ani pozice.");
  const last = list[list.length - 1];
  const rates = Object.assign({}, ...list.map((s) => s.rates)); // newest wins (list is sorted)
  const ops = [];
  const seenOp = new Set();
  for (const s of list) for (const o of s.ops) {
    const id = `${o.time}|${o.isin}|${o.kind}|${o.qty}|${o.volume}|${o.fee}`;
    if (seenOp.has(id)) continue; // overlapping statements
    seenOp.add(id); ops.push(o);
  }
  ops.sort((a, b) => String(a.time).localeCompare(String(b.time)));

  // account currency = the currency most instrument trades are in
  const vol = {};
  for (const o of ops) if (o.isin) vol[o.ccy] = (vol[o.ccy] || 0) + Math.abs(o.volume || 0);
  const accountCurrency = Object.entries(vol).sort((a, b) => b[1] - a[1])[0]?.[0] || "CZK";
  const toAcc = (c) => (rates[c] || NaN) / (rates[accountCurrency] || NaN);
  const cv = (c) => (c === accountCurrency ? 1 : toAcc(c));

  const book = {}; const closed = []; const names = {};
  const divs = []; const byMonth = {};
  let fees = 0;
  for (const o of ops) {
    const k = o.kind;
    fees += (o.fee || 0) * (cv(o.ccy) || 0);
    if (o.isin) names[o.isin] ||= { name: o.name, ccy: o.ccy };
    if (k === "BUY") {
      (book[o.isin] ||= []).push({ time: o.time, qty: o.qty, cost: Math.abs(o.volume) + (o.fee || 0), ccy: o.ccy });
      continue;
    }
    if (k === "SELL") {
      const q = (book[o.isin] ||= []);
      let left = o.qty, basis = 0, known = true, openTime = null;
      while (left > 1e-9) {
        const l = q[0];
        if (!l) { known = false; break; }
        openTime ||= l.time;
        const take = Math.min(l.qty, left), part = l.cost * (take / l.qty);
        basis += part; l.cost -= part; l.qty -= take; left -= take;
        if (l.qty < 1e-9) q.shift();
      }
      const net = Math.abs(o.volume) - (o.fee || 0), f = cv(o.ccy);
      closed.push({
        isin: o.isin, name: o.name, side: "BUY", dir: "long", openTime: known ? openTime : null, closeTime: o.time, qty: o.qty,
        openPrice: known ? basis / o.qty : NaN, closePrice: o.price, currency: o.ccy, fxClose: f,
        pl: known ? (net - basis) * f : NaN, gross: known ? (Math.abs(o.volume) - basis) * f : NaN,
        fees: (o.fee || 0) * f, costAcc: known ? basis * f : NaN, priceEffect: known ? (net - basis) * f : NaN, fxEffect: 0,
      });
      continue;
    }
    const m = (o.day || "").slice(0, 7);
    if (k === "DIV" && o.volume > 0) {
      divs.push({ date: o.day, isin: o.isin || undefined, name: o.name, gross: o.volume, tax: 0, ccy: o.ccy });
      (byMonth[m] ||= { div: 0, tax: 0 }).div += o.volume * (cv(o.ccy) || 0);
    } else if (k === "TAX") {
      const amt = Math.abs(o.volume || 0);
      const d = [...divs].reverse().find((x) => x.date === o.day && (!o.isin || x.isin === o.isin) && x.ccy === o.ccy);
      if (d) d.tax += amt;
      (byMonth[m] ||= { div: 0, tax: 0 }).tax += amt * (cv(o.ccy) || 0);
    }
  }

  // totals from the "Souhrn za období" tables (they also cover operations the parser does not know)
  const tot = { deposits: 0, withdrawals: 0, dividends: 0, taxes: 0 };
  for (const s of list) for (const [c, x] of Object.entries(s.summary)) {
    const f = cv(c);
    if (!Number.isFinite(f)) continue;
    tot.deposits += (x.deposits || 0) * f; tot.withdrawals += (x.withdrawals || 0) * f;
    tot.dividends += (x.income || 0) * f; tot.taxes += (x.tax || 0) * f;
  }
  const hasSummary = list.some((s) => Object.keys(s.summary).length);

  // positions: the newest statement's holdings table; without one, what the trades leave open
  const fromBook = Object.entries(book).map(([isin, q]) => ({ isin, qty: q.reduce((s, l) => s + l.qty, 0) })).filter((h) => h.qty > 1e-6);
  const held = last.holdings.length ? last.holdings : fromBook.map((h) => ({ ...h, name: names[h.isin]?.name || h.isin, price: NaN, ccy: names[h.isin]?.ccy }));
  const positions = held.map((h) => {
    const q = book[h.isin] || [];
    const have = q.reduce((s, l) => s + l.qty, 0);
    const explained = Math.abs(have - h.qty) <= Math.max(1e-6, h.qty * 1e-6);
    const cost = q.reduce((s, l) => s + l.cost, 0);
    const c = h.ccy || names[h.isin]?.ccy || accountCurrency;
    return {
      isin: h.isin, name: titleCase(h.name || names[h.isin]?.name || h.isin), category: "STOCK",
      qty: h.qty, avgPrice: explained && have > 0 ? cost / have : NaN, avgFromTrades: explained,
      currency: c, statementPrice: Number.isFinite(h.price) ? h.price : undefined, statementFx: cv(c),
      lots: explained ? q.map((l) => ({ date: l.time, qty: l.qty, price: l.cost / l.qty, side: "BUY" })) : [],
    };
  });

  const cash = {};
  for (const [c, v] of Object.entries(last.cash)) if (Math.abs(v) > 0.004) cash[c] = v;
  return applyNames({
    accountCurrency, positions, trades: closed,
    reportDate: last.end ? `${last.end}T22:00:00.000Z` : null,
    cash,
    cashSummary: {
      fees, taxes: hasSummary ? tot.taxes : 0, dividends: hasSummary ? tot.dividends : divs.reduce((s, d) => s + d.gross * (cv(d.ccy) || 0), 0),
      interest: 0, deposits: tot.deposits, withdrawals: tot.withdrawals, byMonth, divs,
    },
  }, isinMap);
}

// ISIN → ticker (map from the server lookup) for positions, sold instruments and dividends
function applyNames(res, map) {
  const fb = (isin, name) => String(name || isin).split(/\s+/)[0].replace(/[^A-Z0-9]/gi, "").slice(0, 6).toUpperCase() || isin;
  for (const p of res.positions) Object.assign(p, { ticker: map[p.isin]?.ticker || fb(p.isin, p.name), brokerSymbol: map[p.isin]?.brokerSymbol || p.isin });
  for (const t of res.trades) Object.assign(t, { ticker: map[t.isin]?.ticker || fb(t.isin, t.name), brokerSymbol: map[t.isin]?.brokerSymbol || t.isin, name: titleCase(t.name) });
  for (const d of res.cashSummary.divs) { d.ticker = (d.isin && map[d.isin]?.ticker) || d.name; delete d.name; }
  return res;
}

async function lookupIsins(stmts) {
  const names = {};
  for (const s of stmts) { for (const o of s.ops) if (o.isin) names[o.isin] ||= o.name; for (const h of s.holdings) names[h.isin] ||= h.name; }
  const map = {};
  if (Object.keys(names).length) for (const p of await resolveIsins(Object.entries(names).map(([isin, name]) => ({ isin, name })))) map[p.isin] = { ticker: p.ticker, brokerSymbol: p.brokerSymbol };
  return map;
}

export async function parseFioPdf(files) {
  const list = Array.isArray(files) ? files : [files];
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const { pdfToLines } = await import("./pdfLines.js");
  const stmts = [];
  for (const f of list) stmts.push(parseFioLines(await pdfToLines(pdfjs, new Uint8Array(await f.arrayBuffer()))));
  if (!stmts.some((s) => s.isFio)) throw new Error("Fio: tohle nevypadá jako výpis z obchodního účtu Fio e-Broker (PDF „Výpis z účtu“).");
  const isinMap = await lookupIsins(stmts);
  // raw = the parsed statements, kept so later uploads are matched FIFO with these ones
  return { ...combineFioStatements(stmts, isinMap), raw: stmts, isinMap };
}
