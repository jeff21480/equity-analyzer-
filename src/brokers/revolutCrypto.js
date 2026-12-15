// Revolut crypto account statement (PDF, "Výpis z účtu s kryptoměnami" / "Crypto account statement").
// Holdings come from "Rozpis portfolia" (values in CZK); purchase prices and realised results are
// rebuilt from "Transakce" + "Odměny ze stakingu" with FIFO lots, everything converted to CZK.
// Amounts in EUR/USD are converted with the year's unified rate (jednotný kurz) when known,
// otherwise with today's rate.
import { yearRate } from "../lib/tax.js";

// Czech-formatted amounts: "1 380 956,45 CZK", "94 600,16€", "0,00$", "325 001,094792"
const CCY = [["CZK", "CZK"], ["€", "EUR"], ["$", "USD"], ["£", "GBP"], ["EUR", "EUR"], ["USD", "USD"]];
export function czNum(s) {
  if (s == null) return NaN;
  let str = String(s).replace(/[\s  ]/g, "");
  for (const [sym] of CCY) str = str.replace(sym, "");
  str = str.replace(/[A-Z]+$/, "");
  // "1,234.56" (English statement) vs "1234,56" (Czech)
  if (/,\d{3}(\.|$)/.test(str) && str.includes(".")) str = str.replace(/,/g, "");
  else str = str.replace(",", ".");
  const n = Number(str);
  return Number.isFinite(n) ? n : NaN;
}
const ccyOf = (s) => { const str = String(s || ""); for (const [sym, c] of CCY) if (str.includes(sym)) return c; return null; };

// "17. 1. 2025 13:25:15" or "Jan 17, 2025, 1:25:15 PM" → ISO
export function czDate(s) {
  const m = String(s || "").match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0))).toISOString();
  const d = new Date(String(s || ""));
  return isNaN(d) ? null : d.toISOString();
}
const isDate = (s) => /\d{1,2}\.\s*\d{1,2}\.\s*\d{4}/.test(String(s || "")) || /\b(19|20)\d{2}\b.*\d{1,2}:\d{2}/.test(String(s || ""));

const TYPES = [
  [/^(Nákup|Buy|Kúpa)$/i, "buy"],
  [/^(Prodej|Sell|Predaj)$/i, "sell"],
  [/^(Příjem|Receive|Received|Prijatie)$/i, "receive"],
  [/^(Odeslání|Send|Sent|Odoslanie)$/i, "send"],
  [/^(Odměna za staking|Staking reward|Odmena za staking)$/i, "reward"],
  [/^(Staking|Zrušení stakingu|Unstaking|Zrušenie stakingu)$/i, "move"], // stays in the account
];
const typeOf = (s) => { for (const [re, t] of TYPES) if (re.test(String(s || "").trim())) return t; return null; };
const SYM = /^[A-Z0-9]{1,12}$/;

/**
 * @param lines {string[][]} text lines from the PDF (see pdfLines.js)
 * @param rate (ccy, year) → CZK per unit
 */
export function parseRevolutCryptoLines(lines, rate = (ccy, year) => yearRate(ccy, year).k) {
  const names = {};
  const holdings = [];
  const events = [];
  let section = null, reportDate = null;
  for (const l of lines) {
    const first = l[0] || "";
    const gen = first.match(/^(?:Vygenerováno dne|Generated on(?: the)?)\s+(.+)$/i);
    if (gen && !reportDate) reportDate = czDate(gen[1]);
    if (/^(Přehled účtu|Account summary|Prehľad účtu)$/i.test(first)) { section = "summary"; continue; }
    if (/^(Rozpis portfolia|Portfolio breakdown)$/i.test(first)) { section = "holdings"; continue; }
    if (/^(Transakce|Transactions|Transakcie)$/i.test(first)) { section = "tx"; continue; }
    if (/^(Odměny ze stakingu|Staking rewards|Odmeny zo stakingu)$/i.test(first)) { section = "tx"; continue; }
    if (/^(Výpis|Statement)\s+[A-Z]{3}$/.test(first)) { section = null; continue; } // the cash accounts after the crypto part
    if (/^Symbol$/i.test(first)) continue;
    if (section === "summary" && SYM.test(first) && l.length >= 3 && !/\d/.test(l[1] || "")) names[first] = l[1];
    if (section === "holdings" && SYM.test(first) && l.length >= 5) {
      const qty = czNum(l[2]), value = czNum(l[4]);
      if (Number.isFinite(qty) && qty > 0) holdings.push({ sym: first, name: l[1], qty, price: czNum(l[3]), value, ccy: ccyOf(l[4]) || "CZK" });
    }
    if (section === "tx" && SYM.test(first) && l.length >= 4) {
      const type = typeOf(l[1]);
      const date = czDate(l[l.length - 1]);
      if (!type || !date || !isDate(l[l.length - 1])) continue;
      const qty = czNum(l[2]);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      if (type === "reward") { events.push({ sym: first, type, qty, date, value: 0, fee: 0 }); continue; }
      if (l.length < 7) continue;
      const year = Number(date.slice(0, 4));
      const toCzk = (cell) => { const v = czNum(cell); const c = ccyOf(cell) || "CZK"; return v * (c === "CZK" ? 1 : rate(c, year)); };
      events.push({ sym: first, type, qty, date, value: toCzk(l[4]), fee: toCzk(l[5]) || 0, ccy: ccyOf(l[4]) || "CZK" });
    }
  }

  // FIFO lots per coin (CZK cost incl. purchase fees); sales give realised results
  events.sort((a, b) => a.date.localeCompare(b.date));
  const lots = {}, closed = [];
  let fees = 0;
  const take = (sym, qty) => { // removes qty from the oldest lots → { cost, opened (latest lot date used), known }
    const q = lots[sym] || [];
    let left = qty, cost = 0, opened = null;
    while (left > 1e-12 && q.length) {
      const l = q[0], t = Math.min(l.qty, left);
      cost += l.cost * (t / l.qty);
      if (!opened || l.date > opened) opened = l.date;
      l.cost -= l.cost * (t / l.qty); l.qty -= t; left -= t;
      if (l.qty <= 1e-12) q.shift();
    }
    // fees are sometimes taken from the coins, sometimes not → a small shortfall still counts as known
    return { cost, opened, known: left <= Math.max(1e-9, qty * 0.03) };
  };
  for (const e of events) {
    const q = (lots[e.sym] ||= []);
    // the value is what was paid, fee included; the fee is taken out of the coins bought
    if (e.type === "buy") { q.push({ qty: e.value > 0 ? e.qty * Math.max(0, 1 - e.fee / e.value) : e.qty, cost: e.value, date: e.date }); fees += e.fee; }
    else if (e.type === "receive") q.push({ qty: e.qty, cost: e.value, date: e.date });
    else if (e.type === "reward") q.push({ qty: e.qty, cost: 0, date: e.date, reward: true });
    else if (e.type === "send") take(e.sym, e.qty);
    else if (e.type === "sell") {
      fees += e.fee;
      const r = take(e.sym, e.qty);
      const pl = r.known ? e.value - e.fee - r.cost : NaN;
      closed.push({
        ticker: e.sym, brokerSymbol: `${e.sym}-USD`, name: names[e.sym] || e.sym, side: "BUY", dir: "long", crypto: true,
        openTime: r.known ? r.opened : null, closeTime: e.date, qty: e.qty,
        openPrice: r.known ? r.cost / e.qty : NaN, closePrice: e.value / e.qty, currency: "CZK",
        pl, gross: r.known ? e.value - r.cost : NaN, fees: e.fee, costAcc: r.known ? r.cost : NaN,
        priceEffect: r.known ? e.value - r.cost : NaN, fxEffect: 0,
      });
    }
  }

  // holdings worth less than 1 CZK are leftovers after a sale ("dust") → left out
  const positions = holdings.filter((h) => !(Number.isFinite(h.value) && h.value < 1)).map((h) => {
    let q = lots[h.sym] || [];
    const lotQty = q.reduce((s, l) => s + l.qty, 0);
    // small differences (fees sometimes paid in coins, rounding) → lots scaled to the real holding
    const matches = lotQty > 0 && Math.abs(lotQty - h.qty) <= Math.max(1e-6, h.qty * 0.03);
    if (matches) q = q.map((l) => ({ ...l, qty: l.qty * (h.qty / lotQty) }));
    const cost = q.reduce((s, l) => s + l.cost, 0);
    const price = Number.isFinite(h.value) && h.qty > 0 ? h.value / h.qty : h.price;
    return {
      ticker: h.sym, brokerSymbol: `${h.sym}-USD`, name: names[h.sym] || h.name || h.sym, category: "CRYPTO",
      qty: h.qty, avgPrice: matches && h.qty > 0 ? cost / h.qty : NaN, avgFromTrades: matches,
      currency: "CZK", statementPrice: price,
      lots: matches ? q.map((l) => ({ date: l.date, qty: l.qty, price: l.qty > 0 ? l.cost / l.qty : 0, side: "BUY" })) : [],
    };
  });
  const cashSummary = { fees, taxes: 0, dividends: 0, interest: 0, deposits: 0, withdrawals: 0, byMonth: {} }; // crypto pays no dividends
  return { accountCurrency: "CZK", positions, reportDate, cash: null, trades: closed, cashSummary };
}

export async function parseRevolutCryptoPdf(file) {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const { pdfToLines } = await import("./pdfLines.js");
  const lines = await pdfToLines(pdfjs, new Uint8Array(await file.arrayBuffer()));
  const isCrypto = lines.some((l) => /kryptoměn|crypto|kryptomien/i.test(l[0] || "")) && lines.some((l) => /^(Rozpis portfolia|Portfolio breakdown|Transakce|Transactions)$/i.test(l[0] || ""));
  if (!isCrypto) {
    if (lines.some((l) => /Portfolio breakdown$/.test(l[0] || ""))) throw new Error("Tohle je výpis akcií z Revolutu – nahrajte ho u „Revolut“, ne u „Revolut Krypto“");
    throw new Error("Revolut Krypto: v PDF nebyl nalezen výpis z účtu s kryptoměnami");
  }
  return parseRevolutCryptoLines(lines);
}
