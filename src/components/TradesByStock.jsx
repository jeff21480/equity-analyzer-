import { useState } from "react";
import { tradeStats } from "../lib/trades.js";
import { fmtDate, fmtMoney, fmtNum, fmtPct, fmtQty, fmtSignedMoney, tone } from "../lib/format.js";
import { useLogos } from "../lib/useLogos.js";
import TickerLogo from "./TickerLogo.jsx";
import { sk } from "../lib/tr.js";

const L = {
  cz: { pAll: "Vše", pDay: "Den", pMonth: "Měsíc", pYear: "Rok", none: "V tomto období žádné uzavřené obchody.", open: "Kliknutím na akcii zobrazíte všechny její obchody", trades2: "Obchody", close: "Zavřít", date: "Otevřeno → zavřeno", qty: "Kusy", entry: "Vstup", exit: "Výstup", ret: "Zhodnocení", dur: "Doba", d: "d", title: "Výsledek podle akcií", sub: "Od nejziskovějších po nejztrátovější", symbol: "Akcie", all: "Celkem", long: "Long", short: "Short", trades: "obch.", pl: "zisk", win: "Úspěšnost", fees: "Poplatky", chart: "Graf", table: "Tabulka", more: (n) => sk`Zobrazit všech ${n}`, less: "Zobrazit méně", unknown: "bez nákupní ceny" },
  en: { pAll: "All", pDay: "Day", pMonth: "Month", pYear: "Year", none: "No closed trades in this period.", open: "Click a stock to see all its trades", trades2: "Trades", close: "Close", date: "Opened → closed", qty: "Qty", entry: "Entry", exit: "Exit", ret: "Return", dur: "Duration", d: "d", title: "Result by stock", sub: "From most profitable to biggest loss", symbol: "Stock", all: "Total", long: "Long", short: "Short", trades: "trades", pl: "P/L", win: "Win rate", fees: "Fees", chart: "Chart", table: "Table", more: (n) => `Show all ${n}`, less: "Show less", unknown: "no buy price" },
};
export const tradeDir = (t) => t.dir || (/sell|short/i.test(t.side || "") && t.brokerId !== "revolut" ? "short" : "long");

export default function TradesByStock({ trades, ccy, lang }) {
  const T = sk(L[lang] || L.cz);
  const [all, setAll] = useState(false);
  const [sel, setSel] = useState(null);
  const [per, setPer] = useState("all"); // all | day | month | year
  const [pick, setPick] = useState(null);
  const keyOf = (t, p) => { const d = t.closeTime ? new Date(t.closeTime) : null; if (!d) return null; const y = d.getFullYear(), mo = String(d.getMonth() + 1).padStart(2, "0"), da = String(d.getDate()).padStart(2, "0"); return p === "year" ? `${y}` : p === "month" ? `${y}-${mo}` : `${y}-${mo}-${da}`; };
  const options = per === "all" ? [] : [...new Set(trades.map((t) => keyOf(t, per)).filter(Boolean))].sort().reverse();
  const cur = per === "all" ? null : options.includes(pick) ? pick : options[0];
  const fmtKey = (k) => {
    if (!k) return "";
    const [y, mo, da] = k.split("-").map(Number);
    if (per === "year") return String(y);
    if (per === "month") return new Date(y, mo - 1, 1).toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"), { month: "long", year: "numeric" });
    return new Date(y, mo - 1, da).toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"), { weekday: "short", day: "numeric", month: "numeric", year: "numeric" });
  };
  const periodTrades = per === "all" ? trades : trades.filter((t) => keyOf(t, per) === cur);
  const step = (dir) => { const i = options.indexOf(cur) + dir; if (i >= 0 && i < options.length) { setPick(options[i]); setSel(null); } };
  const m = new Map();
  for (const t of periodTrades) { if (!m.has(t.ticker)) m.set(t.ticker, []); m.get(t.ticker).push(t); }
  const rows = [...m.entries()].map(([ticker, list]) => {
    const lo = list.filter((t) => tradeDir(t) === "long"), sh = list.filter((t) => tradeDir(t) === "short");
    return { ticker, name: list[0].name, sym: list[0].brokerSymbol || ticker, list, all: tradeStats(list), long: tradeStats(lo), short: tradeStats(sh) };
  }).sort((a, b) => (b.all.known > 0) - (a.all.known > 0) || b.all.net - a.all.net); // unknown P/L last
  const logos = useLogos(rows.map((r) => r.ticker));
  if (trades.length < 2) return null;
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.all.net)));
  const anyShort = rows.some((r) => r.short.count > 0);
  const shown = all ? rows : rows.slice(0, 15);
  const sm = (v) => fmtSignedMoney(v, ccy, lang, 0);

  return (
    <div className="tbs">
      <div className="tbs-head">
        <div><h4 className="mini-title" style={{ margin: 0 }}>{T.title}</h4><div className="muted small">{T.sub} · {T.open}</div></div>
        <div className="tbs-period">
          <div className="seg small">
            {[["all", T.pAll], ["day", T.pDay], ["month", T.pMonth], ["year", T.pYear]].map(([k, l]) => <button key={k} className={per === k ? "active" : ""} onClick={() => { setPer(k); setPick(null); setSel(null); }}>{l}</button>)}
          </div>
          {per !== "all" && options.length > 0 && (
            <div className="tbs-pick">
              <button className="tbs-arrow" onClick={() => step(1)} disabled={options.indexOf(cur) >= options.length - 1} aria-label="‹">‹</button>
              <select value={cur} onChange={(e) => { setPick(e.target.value); setSel(null); }}>{options.map((o) => <option key={o} value={o}>{fmtKey(o)}</option>)}</select>
              <button className="tbs-arrow" onClick={() => step(-1)} disabled={options.indexOf(cur) <= 0} aria-label="›">›</button>
            </div>
          )}
        </div>
      </div>
      {!rows.length && <p className="muted small">{T.none}</p>}
      {rows.length > 0 && <div className="tbs-grid">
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
                <tr key={r.ticker} className={`tbs-row ${sel === r.ticker ? "sel" : ""}`} onClick={() => setSel(sel === r.ticker ? null : r.ticker)}>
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
              <li key={r.ticker} title={`${r.ticker}: ${sm(v)}`} className={sel === r.ticker ? "sel" : ""} onClick={() => setSel(sel === r.ticker ? null : r.ticker)}>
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
      </div>}
      {rows.length > 15 && <button className="link-btn" onClick={() => setAll(!all)}>{all ? T.less : T.more(rows.length)}</button>}
      {sel && (() => {
        const r = rows.find((x) => x.ticker === sel);
        if (!r) return null;
        const list = [...r.list].sort((a, b) => String(b.closeTime).localeCompare(String(a.closeTime)));
        const day = (x) => (x ? fmtDate(String(x).slice(0, 10), lang) : "—");
        return (
          <div className="tbs-detail">
            <div className="tbs-dhead">
              <div className="tbs-name"><TickerLogo ticker={r.ticker} name={r.name} url={logos[r.ticker]} size={30} /><div><b>{r.ticker}</b> <span className="muted small">{r.name}</span><div className="muted small">{T.trades2}: {list.length} · {T.win}: {fmtPct(r.all.winRate, lang, 0, false)} · <b className={tone(r.all.net)}>{sm(r.all.net)}</b></div></div></div>
              <button className="wl-x" onClick={() => setSel(null)} aria-label={T.close}>×</button>
            </div>
            <div className="table-wrap tbs-dscroll">
              <table className="positions">
                <thead><tr><th>{T.date}</th><th>{T.long}/{T.short}</th><th className="num">{T.qty}</th><th className="num">{T.entry}</th><th className="num">{T.exit}</th><th className="num">{T.ret}</th><th className="num">{lang === "en" ? "P/L" : sk("Zisk")}</th><th className="num">{T.fees}</th><th className="num">{T.dur}</th></tr></thead>
                <tbody>
                  {list.map((x, i) => {
                    const dir = tradeDir(x);
                    const ret = x.openPrice > 0 ? (x.closePrice / x.openPrice - 1) * 100 * (dir === "short" ? -1 : 1) : NaN;
                    const dd = x.openTime && x.closeTime ? Math.round((new Date(x.closeTime) - new Date(x.openTime)) / 86400000) : NaN;
                    return (
                      <tr key={i}>
                        <td className="tj-when"><div>{day(x.openTime)}</div><div className="muted small">{day(x.closeTime)}</div></td>
                        <td><span className={`tj-dir ${dir}`}>{dir.toUpperCase()}</span></td>
                        <td className="num">{fmtQty(x.qty, lang, 4)}</td>
                        <td className="num">{Number.isFinite(x.openPrice) ? fmtNum(x.openPrice, lang, 2) : "—"}</td>
                        <td className="num">{fmtNum(x.closePrice, lang, 2)}</td>
                        <td className={`num ${tone(ret)}`}>{fmtPct(ret, lang, 2)}</td>
                        <td className={`num strong ${tone(x.pl)}`}>{Number.isFinite(x.pl) ? sm(x.pl) : "?"}</td>
                        <td className="num muted">{fmtMoney(x.fees, ccy, lang, 0)}</td>
                        <td className="num muted">{Number.isFinite(dd) ? `${dd} ${T.d}` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
