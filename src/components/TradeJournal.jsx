import { useState } from "react";
import { fmtDate, fmtMoney, fmtNum, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";
import { useLogos } from "../lib/useLogos.js";
import TickerLogo from "./TickerLogo.jsx";
import { tradeDir } from "./TradesByStock.jsx";
import { brokerColor, tradeCurrency } from "../lib/brokerUi.js";
import { sk } from "../lib/tr.js";

const L = {
  cz: {
    title: "Obchodní deník", sub: "Všechny obchody – uzavřené i stále otevřené.", sort: "Řadit:",
    sorts: { new: "Nejnovější", best: "Nejziskovější", worst: "Nejztrátovější", hiPct: "Nejvyšší %", loPct: "Nejnižší %", long: "Long první", short: "Short první", open: "Otevřené", az: "A–Z" },
    status: "Stav", symbol: "Akcie", when: "Otevřeno → zavřeno", dir: "Směr", entry: "Vstup", exit: "Výstup", vol: "Objem", ret: "Zhodnocení", pl: "Zisk", dur: "Doba", fees: "Poplatky",
    win: "Zisk", loss: "Ztráta", open: "Otevřeno", unknown: "Neznámý", stillOpen: "otevřený", more: (n) => sk`Zobrazit všech ${n}`, less: "Zobrazit méně", d: "d", h: "h", noOpenDate: "datum nákupu neznámé",
  },
  en: {
    title: "Trade journal", sub: "All trades – closed and still open.", sort: "Sort:",
    sorts: { new: "Newest", best: "Most profitable", worst: "Biggest loss", hiPct: "Highest %", loPct: "Lowest %", long: "Long first", short: "Short first", open: "Open", az: "A–Z" },
    status: "Status", symbol: "Stock", when: "Opened → closed", dir: "Side", entry: "Entry", exit: "Exit", vol: "Size", ret: "Return", pl: "P/L", dur: "Duration", fees: "Fees",
    win: "Win", loss: "Loss", open: "Open", unknown: "Unknown", stillOpen: "open", more: (n) => `Show all ${n}`, less: "Show less", d: "d", h: "h", noOpenDate: "buy date unknown",
  },
};

// trades: closed (pl in ccy); positions: open positions [{ticker,name,qty,avgPrice,currency,lots}]
export default function TradeJournal({ trades, positions = [], ccy, lang, showBroker }) {
  const T = sk(L[lang] || L.cz);
  const [sort, setSort] = useState("new");
  const [all, setAll] = useState(false);
  const now = Date.now();
  const closed = trades.map((t) => {
    const ret = Number.isFinite(t.openPrice) && t.openPrice > 0 ? ((t.closePrice / t.openPrice - 1) * 100) * (tradeDir(t) === "short" ? -1 : 1) : NaN;
    const o = t.openTime ? +new Date(t.openTime) : NaN, c = t.closeTime ? +new Date(t.closeTime) : NaN;
    return { ...t, currency: tradeCurrency(t) || t.currency, status: !Number.isFinite(t.pl) ? "unknown" : t.pl >= 0 ? "win" : "loss", dir: tradeDir(t), ret, vol: (t.openPrice || t.closePrice) * t.qty, o, c, dur: Number.isFinite(o) && Number.isFinite(c) ? c - o : NaN };
  });
  const open = positions.filter((p) => p.qty > 0).map((p) => {
    const dates = (p.lots || []).map((l) => +new Date(l.date)).filter(Number.isFinite);
    const o = dates.length ? Math.min(...dates) : NaN;
    return { ticker: p.ticker, name: p.name, brokerSymbol: p.brokerSymbol, qty: p.qty, openPrice: p.avgPrice, closePrice: NaN, currency: p.currency, pl: NaN, status: "open", dir: "long", ret: NaN, vol: p.qty * (p.avgPrice || 0), o, c: NaN, dur: Number.isFinite(o) ? now - o : NaN, brokerId: p.brokerId, brokerName: p.brokerName };
  });
  let rows = [...closed, ...open];
  const key = (r) => (Number.isFinite(r.c) ? r.c : Number.isFinite(r.o) ? r.o : 0);
  const num = (v, d) => (Number.isFinite(v) ? v : d);
  const cmp = {
    new: (a, b) => key(b) - key(a),
    best: (a, b) => num(b.pl, -Infinity) - num(a.pl, -Infinity),
    worst: (a, b) => num(a.pl, Infinity) - num(b.pl, Infinity),
    hiPct: (a, b) => num(b.ret, -Infinity) - num(a.ret, -Infinity),
    loPct: (a, b) => num(a.ret, Infinity) - num(b.ret, Infinity),
    long: (a, b) => (a.dir === "long" ? 0 : 1) - (b.dir === "long" ? 0 : 1) || key(b) - key(a),
    short: (a, b) => (a.dir === "short" ? 0 : 1) - (b.dir === "short" ? 0 : 1) || key(b) - key(a),
    open: (a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1) || key(b) - key(a),
    az: (a, b) => a.ticker.localeCompare(b.ticker),
  };
  rows.sort(cmp[sort]);
  const shown = all ? rows : rows.slice(0, 20);
  const logos = useLogos([...new Set(rows.map((r) => r.ticker))]);
  const maxPl = Math.max(1, ...rows.map((r) => Math.abs(num(r.pl, 0))));
  const dur = (ms) => { if (!Number.isFinite(ms)) return "—"; const h = Math.round(ms / 3600000); return h >= 24 ? `${Math.floor(h / 24)} ${T.d} ${h % 24} ${T.h}` : `${h} ${T.h}`; };
  const dt = (ms) => (Number.isFinite(ms) ? fmtDate(new Date(ms).toISOString().slice(0, 10), lang) : "—");

  return (
    <div className="tj">
      <div className="tj-head">
        <div><h4 className="mini-title" style={{ margin: 0 }}>{T.title}</h4><div className="muted small">{T.sub}</div></div>
      </div>
      <div className="tj-sorts"><span className="muted small">{T.sort}</span>
        {Object.entries(T.sorts).map(([k, l]) => <button key={k} className={`tj-chip ${sort === k ? "on" : ""}`} onClick={() => setSort(k)}>{l}</button>)}
      </div>
      <div className="table-wrap">
        <table className="positions tj-table">
          <thead><tr>
            <th>{T.status}</th><th>{T.symbol}</th><th>{T.when}</th><th>{T.dir}</th><th className="num">{T.entry}</th><th className="num">{T.exit}</th>
            <th className="num">{T.vol}</th><th className="num">{T.ret}</th><th className="num">{T.pl}</th><th className="num">{T.dur}</th>
          </tr></thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={i}>
                <td><span className={`tj-st ${r.status}`}><i />{T[r.status === "open" ? "open" : r.status]}</span></td>
                <td><div className="tbs-name"><TickerLogo ticker={r.ticker} name={r.name} url={logos[r.ticker]} size={26} /><div><div className="tk">{r.ticker}</div><div className="sub">{r.name}{showBroker && r.brokerName ? <span className="bk-tag" style={{ "--bk": brokerColor(r.brokerId), marginLeft: 6 }}>{r.brokerName}</span> : null}</div></div></div></td>
                <td className="tj-when"><div>{Number.isFinite(r.o) ? dt(r.o) : <span className="muted small">{r.status === "open" ? T.noOpenDate : "—"}</span>}</div><div className="muted small">{r.status === "open" ? T.stillOpen : dt(r.c)}</div></td>
                <td><span className={`tj-dir ${r.dir}`}>{r.dir.toUpperCase()}</span></td>
                <td className="num">{Number.isFinite(r.openPrice) ? fmtNum(r.openPrice, lang, 2) : "—"}</td>
                <td className="num">{Number.isFinite(r.closePrice) ? fmtNum(r.closePrice, lang, 2) : "—"}</td>
                <td className="num">{r.vol > 0 ? fmtMoney(r.vol, r.currency || "", lang, 0) : "—"}</td>
                <td className={`num ${tone(r.ret)}`}>{Number.isFinite(r.ret) ? fmtPct(r.ret, lang, 2) : "—"}</td>
                <td className="num tj-pl">
                  {Number.isFinite(r.pl) ? <><b className={tone(r.pl)}>{fmtSignedMoney(r.pl, ccy, lang, 0)}</b><span className="tj-plbar"><span className={r.pl >= 0 ? "pos" : "neg"} style={{ width: `${(Math.abs(r.pl) / maxPl) * 100}%` }} /></span></> : <span className="muted">—</span>}
                </td>
                <td className="num muted">{r.status === "open" ? <span className="tj-live">● {dur(r.dur)}</span> : dur(r.dur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 20 && <button className="link-btn" style={{ marginTop: 8 }} onClick={() => setAll(!all)}>{all ? T.less : T.more(rows.length)}</button>}
    </div>
  );
}
