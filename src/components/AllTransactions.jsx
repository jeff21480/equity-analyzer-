// "📋 Všechny transakce": one list of every buy, sale and dividend from all brokers – filter by stock,
// type, year and broker, download as CSV (Excel). Helps to check the numbers against the broker.
import { useMemo, useState } from "react";
import { fxRate } from "../data/provider.js";
import { brokerById } from "../brokers/index.js";
import { brokerColor } from "../lib/brokerUi.js";
import { fmtDate, fmtMoney, fmtNum, fmtSignedMoney, tone } from "../lib/format.js";
import { allTransactions, toCsv } from "../lib/transactions.js";
import { sk } from "../lib/tr.js";

const L = {
  cz: {
    title: "Všechny transakce", sub: "Každý nákup, prodej a dividenda ze všech nahraných výpisů na jednom místě.",
    search: "Hledat akcii – ticker nebo název", all: "Vše", buy: "Nákupy", sell: "Prodeje", div: "Dividendy", opt: "Opce",
    allYears: "Všechny roky", allBrokers: "Všichni brokeři", date: "Datum", type: "Typ", stock: "Akcie", broker: "Broker",
    qty: "Kusy", price: "Cena", amount: "Částka", pl: "Zisk / ztráta", csv: "⬇️ Stáhnout pro Excel (CSV)",
    tBuy: "Nákup", tSell: "Prodej", tDiv: "Dividenda", tOpt: "Opce", short: "short",
    more: (n) => sk`Zobrazit další (${n})`, none: "Žádná transakce neodpovídá filtru.", empty: "Zatím tu nic není – nahrajte výpis od brokera.",
    sum: (n) => sk`${n} transakcí`, plSum: "Zisk z prodejů", divSum: "Dividendy (hrubě)", buySum: "Nakoupeno za",
    note: "Nákupy už prodaných akcií jsou rozepsané podle prodejů (jeden nákup prodaný ve dvou částech = dva řádky). Dividendy jsou jen z novějších výpisů, které je uvádějí jednotlivě. Částky jsou v měně účtu u brokera, součty v měně aplikace.",
  },
  en: {
    title: "All transactions", sub: "Every buy, sale and dividend from all uploaded statements in one place.",
    search: "Search a stock – ticker or name", all: "All", buy: "Buys", sell: "Sales", div: "Dividends", opt: "Options",
    allYears: "All years", allBrokers: "All brokers", date: "Date", type: "Type", stock: "Stock", broker: "Broker",
    qty: "Shares", price: "Price", amount: "Amount", pl: "Profit / loss", csv: "⬇️ Download for Excel (CSV)",
    tBuy: "Buy", tSell: "Sale", tDiv: "Dividend", tOpt: "Option", short: "short",
    more: (n) => `Show more (${n})`, none: "No transaction matches the filter.", empty: "Nothing here yet – upload a broker statement.",
    sum: (n) => `${n} transactions`, plSum: "Profit from sales", divSum: "Dividends (gross)", buySum: "Bought for",
    note: "Buys of shares already sold are split by the sales (one buy sold in two parts = two rows). Dividends only from newer statements that list them one by one. Amounts in the broker account currency, totals in the app currency.",
  },
};
const PAGE = 100;

export default function AllTransactions({ portfolio, ccy, lang }) {
  const T = sk(L[lang] || L.cz);
  const all = useMemo(() => allTransactions(portfolio), [portfolio]);
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [year, setYear] = useState("all");
  const [broker, setBroker] = useState("all");
  const [shown, setShown] = useState(PAGE);
  const years = [...new Set(all.map((r) => r.date.slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort().reverse();
  const brokers = [...new Set(all.map((r) => r.brokerId))];
  const bName = (id) => (id === "manual" ? (lang === "en" ? "Manual" : sk("Ručně")) : brokerById(id)?.name || id);
  const ql = q.trim().toLowerCase();
  const rows = all.filter((r) => (type === "all" || r.type === type) && (year === "all" || r.date.startsWith(year)) && (broker === "all" || r.brokerId === broker)
    && (!ql || String(r.ticker || "").toLowerCase().includes(ql) || String(r.name || "").toLowerCase().includes(ql)));
  const conv = (r, v) => (Number.isFinite(v) ? v * fxRate(r.ccy, ccy) : 0);
  const plSum = rows.reduce((s, r) => s + (r.closing || r.type === "opt" ? conv(r, r.pl) : 0), 0);
  const divSum = rows.reduce((s, r) => s + (r.type === "div" ? conv(r, r.amount) : 0), 0);
  const buySum = rows.reduce((s, r) => s + (r.type === "buy" ? conv(r, r.amount) : 0), 0);
  const TY = { buy: T.tBuy, sell: T.tSell, div: T.tDiv, opt: T.tOpt };
  const download = () => {
    const blob = new Blob([toCsv(rows, bName)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `transakce-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  if (!all.length) return <p className="muted">{T.empty}</p>;
  return (
    <div className="atx">
      <div className="muted small">{T.sub}</div>
      <div className="atx-filters">
        <input className="atx-q" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} placeholder={T.search} />
        <div className="seg small">
          {["all", "buy", "sell", "div", ...(all.some((r) => r.type === "opt") ? ["opt"] : [])].map((k) => (
            <button key={k} className={type === k ? "active" : ""} onClick={() => { setType(k); setShown(PAGE); }}>{T[k]}</button>
          ))}
        </div>
        <select value={year} onChange={(e) => { setYear(e.target.value); setShown(PAGE); }}>
          <option value="all">{T.allYears}</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        {brokers.length > 1 && (
          <select value={broker} onChange={(e) => { setBroker(e.target.value); setShown(PAGE); }}>
            <option value="all">{T.allBrokers}</option>{brokers.map((b) => <option key={b} value={b}>{bName(b)}</option>)}
          </select>
        )}
      </div>
      <div className="atx-sum">
        <span><b>{T.sum(rows.length)}</b></span>
        {buySum > 0 && <span>{T.buySum}: <b>{fmtMoney(buySum, ccy, lang, 0)}</b></span>}
        {rows.some((r) => r.closing || r.type === "opt") && <span>{T.plSum}: <b className={tone(plSum)}>{fmtSignedMoney(plSum, ccy, lang, 0)}</b></span>}
        {divSum > 0 && <span>{T.divSum}: <b className="up">{fmtMoney(divSum, ccy, lang, 0)}</b></span>}
        <button className="btn secondary small" onClick={download}>{T.csv}</button>
      </div>
      {!rows.length ? <p className="muted">{T.none}</p> : (
        <div className="atx-table">
          <div className="atx-row atx-head"><span>{T.date}</span><span>{T.type}</span><span>{T.stock}</span><span className="num">{T.qty}</span><span className="num">{T.price}</span><span className="num">{T.amount}</span><span className="num">{T.pl}</span></div>
          {rows.slice(0, shown).map((r, i) => (
            <div key={i} className={`atx-row t-${r.type}`}>
              <span>{fmtDate(r.date, lang)}</span>
              <span><i className={`atx-type t-${r.type}`}>{TY[r.type]}{r.short ? ` · ${T.short}` : ""}</i></span>
              <span className="atx-stock"><b>{r.ticker}</b><small><i className="atx-dot" style={{ background: brokerColor(r.brokerId) }} />{bName(r.brokerId)}</small></span>
              <span className="num">{Number.isFinite(r.qty) ? fmtNum(r.qty, lang, r.qty % 1 ? 4 : 0) : "—"}</span>
              <span className="num">{Number.isFinite(r.price) ? fmtMoney(r.price, r.ccy, lang, 2) : "—"}</span>
              <span className="num">{Number.isFinite(r.amount) ? fmtMoney(r.amount, r.ccy, lang, 2) : "—"}</span>
              <span className={`num ${Number.isFinite(r.pl) ? tone(r.pl) : ""}`}>{Number.isFinite(r.pl) ? fmtSignedMoney(r.pl, r.ccy, lang, 2) : ""}</span>
            </div>
          ))}
        </div>
      )}
      {rows.length > shown && <button className="btn secondary small" style={{ marginTop: 10 }} onClick={() => setShown((n) => n + PAGE)}>{T.more(rows.length - shown)}</button>}
      <p className="muted tiny" style={{ marginTop: 10 }}>{T.note}</p>
    </div>
  );
}
