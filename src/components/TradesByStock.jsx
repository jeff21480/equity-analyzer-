import { useState } from "react";
import { tradeStats } from "../lib/trades.js";
import { fmtMoney, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";
import { useLogos } from "../lib/useLogos.js";
import TickerLogo from "./TickerLogo.jsx";

const L = {
  cz: { title: "Výsledek podle akcií", sub: "Od nejziskovějších po nejztrátovější", symbol: "Akcie", all: "Celkem", long: "Long", short: "Short", trades: "obch.", pl: "zisk", win: "Úspěšnost", fees: "Poplatky", chart: "Graf", table: "Tabulka", more: (n) => `Zobrazit všech ${n}`, less: "Zobrazit méně", unknown: "bez nákupní ceny" },
  en: { title: "Result by stock", sub: "From most profitable to biggest loss", symbol: "Stock", all: "Total", long: "Long", short: "Short", trades: "trades", pl: "P/L", win: "Win rate", fees: "Fees", chart: "Chart", table: "Table", more: (n) => `Show all ${n}`, less: "Show less", unknown: "no buy price" },
};
export const tradeDir = (t) => t.dir || (/sell|short/i.test(t.side || "") && t.brokerId !== "revolut" ? "short" : "long");

export default function TradesByStock({ trades, ccy, lang }) {
  const T = L[lang] || L.cz;
  const [all, setAll] = useState(false);
  const m = new Map();
  for (const t of trades) { if (!m.has(t.ticker)) m.set(t.ticker, []); m.get(t.ticker).push(t); }
  const rows = [...m.entries()].map(([ticker, list]) => {
    const lo = list.filter((t) => tradeDir(t) === "long"), sh = list.filter((t) => tradeDir(t) === "short");
    return { ticker, name: list[0].name, sym: list[0].brokerSymbol || ticker, all: tradeStats(list), long: tradeStats(lo), short: tradeStats(sh) };
  }).sort((a, b) => (b.all.known > 0) - (a.all.known > 0) || b.all.net - a.all.net); // unknown P/L last
  const logos = useLogos(rows.map((r) => r.ticker));
  if (rows.length < 2) return null;
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.all.net)));
  const anyShort = rows.some((r) => r.short.count > 0);
  const shown = all ? rows : rows.slice(0, 15);
  const sm = (v) => fmtSignedMoney(v, ccy, lang, 0);

  return (
    <div className="tbs">
      <div className="tbs-head">
        <div><h4 className="mini-title" style={{ margin: 0 }}>{T.title}</h4><div className="muted small">{T.sub}</div></div>
      </div>
      <div className="tbs-grid">
        <div className="table-wrap">
          <table className="positions tbs-table">
            <thead>
              <tr>
                <th>{T.symbol}</th>
                <th className="num">{T.all} · {T.trades}</th><th className="num">{T.all} · {T.pl}</th>
                <th className="num">{T.long} · {T.trades}</th><th className="num">{T.long} · {T.pl}</th>
                {anyShort && <><th className="num">{T.short} · {T.trades}</th><th className="num">{T.short} · {T.pl}</th></>}
                <th className="num">{T.win}</th><th className="num">{T.fees}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.ticker}>
                  <td><div className="tbs-name"><TickerLogo ticker={r.ticker} name={r.name} url={logos[r.ticker]} size={26} /><div><div className="tk">{r.ticker}</div><div className="sub">{r.name}</div></div></div></td>
                  <td className="num">{r.all.count}</td>
                  <td className={`num strong ${tone(r.all.net)}`}>{r.all.known ? sm(r.all.net) : <span className="muted" title={T.unknown}>?</span>}</td>
                  <td className="num">{r.long.count}</td>
                  <td className={`num ${tone(r.long.net)}`}>{r.long.count ? (r.long.known ? sm(r.long.net) : "?") : "—"}</td>
                  {anyShort && <><td className="num">{r.short.count}</td><td className={`num ${tone(r.short.net)}`}>{r.short.count ? (r.short.known ? sm(r.short.net) : "?") : "—"}</td></>}
                  <td className="num">{fmtPct(r.all.winRate, lang, 0, false)}</td>
                  <td className="num muted">{fmtMoney(r.all.fees, ccy, lang, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="tbs-bars">
          {shown.map((r) => {
            const v = r.all.net, w = (Math.abs(v) / maxAbs) * 50;
            return (
              <li key={r.ticker} title={`${r.ticker}: ${sm(v)}`}>
                <span className="tbs-bl"><TickerLogo ticker={r.ticker} name={r.name} url={logos[r.ticker]} size={20} /><b>{r.ticker}</b></span>
                <span className="tbs-track">
                  <span className="tbs-axis" />
                  {r.all.known > 0 && <span className={`tbs-bar ${v >= 0 ? "pos" : "neg"}`} style={v >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }} />}
                </span>
                <span className={`tbs-v ${tone(v)}`}>{r.all.known ? sm(v) : "?"}</span>
              </li>
            );
          })}
        </ul>
      </div>
      {rows.length > 15 && <button className="link-btn" onClick={() => setAll(!all)}>{all ? T.less : T.more(rows.length)}</button>}
    </div>
  );
}
