// "Všechny transakce": every buy, sale and dividend from all uploaded statements in one list.
// Built from what the statements give: open positions' lots (buys still held), closed trades
// (their buy and their sale) and the dividend list of newer statements. Amounts stay in the
// trade's own currency (the account currency); totals are converted by the caller.
const day = (s) => String(s || "").slice(0, 10);

export function allTransactions(portfolio) {
  const out = [];
  for (const [brokerId, acc] of Object.entries(portfolio?.brokers || {})) {
    const ccy = acc.accountCurrency || "USD";
    // buys of positions still held
    for (const p of acc.positions || []) {
      for (const l of p.lots || []) {
        if (!l.date || (l.side && !/buy/i.test(l.side))) continue;
        const qty = Number(l.qty), price = Number(l.price);
        out.push({ date: day(l.date), type: "buy", brokerId, ticker: p.ticker, name: p.name, qty, price, ccy: p.currency || ccy, amount: Number.isFinite(qty * price) ? qty * price : NaN, held: true });
      }
    }
    // closed trades: the opening and the closing side
    for (const t of acc.trades || []) {
      const qty = Math.abs(Number(t.qty));
      if (t.option) { // a closed option: one line with its result
        out.push({ date: day(t.closeTime), type: "opt", brokerId, ticker: t.ticker || t.key, name: t.name, qty, price: NaN, ccy, amount: NaN, pl: t.pl });
        continue;
      }
      const short = t.dir === "short" || (t.side === "SELL" && t.dir !== "long");
      const op = Number(t.openPrice), cp = Number(t.closePrice);
      if (t.openTime) out.push({ date: day(t.openTime), type: short ? "sell" : "buy", brokerId, ticker: t.ticker, name: t.name, qty, price: op, ccy, amount: Number.isFinite(op) ? qty * op : NaN, short });
      if (t.closeTime) out.push({ date: day(t.closeTime), type: short ? "buy" : "sell", brokerId, ticker: t.ticker, name: t.name, qty, price: cp, ccy, amount: Number.isFinite(cp) ? qty * cp : NaN, pl: t.pl, fees: t.fees, short, closing: true });
    }
    // dividends (the same payment can be in two overlapping statements → once)
    const once = new Set();
    for (const st of Object.values(acc.statements || {})) {
      for (const d of st.cashSummary?.divs || []) {
        const amt = Number.isFinite(d.gross) ? d.gross : d.net;
        const id = `${d.date}|${d.ticker}|${Math.round((amt || 0) * 100)}`;
        if (!d.date || once.has(id)) continue;
        once.add(id);
        out.push({ date: day(d.date), type: "div", brokerId, ticker: d.ticker, name: d.ticker, qty: NaN, price: NaN, ccy: d.ccy || ccy, amount: amt, tax: d.tax, net: Number.isFinite(d.net) ? d.net : Number.isFinite(d.gross) ? d.gross - (d.tax || 0) : NaN });
      }
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || (a.type === "sell" ? -1 : 1));
}

export function toCsv(rows, brokerName) {
  const esc = (v) => { const s = v == null || (typeof v === "number" && !Number.isFinite(v)) ? "" : String(v); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const num = (v) => (Number.isFinite(v) ? String(Math.round(v * 10000) / 10000).replace(".", ",") : "");
  const head = ["Datum", "Typ", "Akcie", "Broker", "Kusy", "Cena", "Částka", "Měna", "Zisk/ztráta"];
  const TY = { buy: "Nákup", sell: "Prodej", div: "Dividenda", opt: "Opce" };
  const lines = rows.map((r) => [r.date, TY[r.type], r.ticker, brokerName(r.brokerId), num(r.qty), num(r.price), num(r.amount), r.ccy, num(r.pl)].map(esc).join(";"));
  return "\uFEFF" + [head.join(";"), ...lines].join("\n");
}
