import { tradeStats } from "../lib/trades.js";
import { fmtNum, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";
import { tradeDir } from "./TradesByStock.jsx";
import { sk } from "../lib/tr.js";

const L = {
  cz: { title: "Long / Short statistiky", count: "Počet obchodů", pl: "Zisk / ztráta", win: "Úspěšnost", avgW: "Průměrný zisk", avgL: "Průměrná ztráta", maxW: "Největší zisk", maxL: "Největší ztráta", payoff: "Poměr zisk / ztráta", donut: "Long oproti short", total: "obchodů celkem", onlyLong: "Všechny obchody jsou long (nákup a pozdější prodej)." },
  en: { title: "Long / Short statistics", count: "Trades", pl: "P/L", win: "Win rate", avgW: "Average win", avgL: "Average loss", maxW: "Largest win", maxL: "Largest loss", payoff: "Win / loss ratio", donut: "Long vs. short", total: "trades in total", onlyLong: "All trades are long (buy, then sell)." },
};

export default function TradesLongShort({ trades, ccy, lang }) {
  const T = sk(L[lang] || L.cz);
  const lo = trades.filter((t) => tradeDir(t) === "long"), sh = trades.filter((t) => tradeDir(t) === "short");
  if (!trades.length) return null;
  const S = [tradeStats(lo), tradeStats(sh)];
  const ext = (list, f) => { const k = list.filter((t) => Number.isFinite(t.pl)).map((t) => t.pl); return k.length ? f(...k) : NaN; };
  const maxW = [ext(lo, Math.max), ext(sh, Math.max)], maxL = [ext(lo, Math.min), ext(sh, Math.min)];
  const sm = (v) => (Number.isFinite(v) ? fmtSignedMoney(v, ccy, lang, 0) : "—");
  const rows = [
    [T.count, (i) => <b>{[lo, sh][i].length}</b>],
    [T.pl, (i) => <b className={tone(S[i].net)}>{[lo, sh][i].length ? sm(S[i].net) : "—"}</b>],
    [T.win, (i) => <b>{fmtPct(S[i].winRate, lang, 1, false)}</b>],
    [T.avgW, (i) => <b className="up">{sm(S[i].avgWin)}</b>],
    [T.avgL, (i) => <b className="down">{sm(S[i].avgLoss)}</b>],
    [T.maxW, (i) => <b className={tone(maxW[i])}>{sm(maxW[i] > 0 ? maxW[i] : NaN)}</b>],
    [T.maxL, (i) => <b className={tone(maxL[i])}>{sm(maxL[i] < 0 ? maxL[i] : NaN)}</b>],
    [T.payoff, (i) => <b>{Number.isFinite(S[i].avgWin) && Number.isFinite(S[i].avgLoss) && S[i].avgLoss ? fmtNum(S[i].avgWin / Math.abs(S[i].avgLoss), lang, 2) : "—"}</b>],
  ];
  const n = trades.length, pl = lo.length / n;
  const C = 2 * Math.PI * 52;
  return (
    <div className="tls">
      <h4 className="mini-title">{T.title}</h4>
      <div className="tls-grid">
        <div className="panel">
          <table className="tbw-table">
            <thead><tr><th /><th className="num">Long</th><th className="num">Short</th></tr></thead>
            <tbody>{rows.map(([label, f]) => <tr key={label}><td>{label}</td><td className="num">{f(0)}</td><td className="num">{f(1)}</td></tr>)}</tbody>
          </table>
          {!sh.length && <p className="muted tiny" style={{ marginBottom: 0 }}>{T.onlyLong}</p>}
        </div>
        <div className="panel tls-donut">
          <span className="muted small">{T.donut}</span>
          <div className="tls-dbody">
            <svg viewBox="0 0 130 130" width="150" height="150">
              <circle cx="65" cy="65" r="52" fill="none" stroke="#b48cff" strokeWidth="14" />
              <circle cx="65" cy="65" r="52" fill="none" stroke="#2aa8ff" strokeWidth="14" strokeDasharray={`${pl * C} ${C}`} transform="rotate(-90 65 65)" />
              <text x="65" y="66" textAnchor="middle" className="tls-n">{n}</text>
              <text x="65" y="84" textAnchor="middle" className="tls-t">{T.total}</text>
            </svg>
            <ul className="tls-leg">
              <li><i style={{ background: "#2aa8ff" }} />Long <b>{lo.length}</b> <span className="muted">{fmtPct(pl * 100, lang, 0, false)}</span></li>
              <li><i style={{ background: "#b48cff" }} />Short <b>{sh.length}</b> <span className="muted">{fmtPct((1 - pl) * 100, lang, 0, false)}</span></li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
