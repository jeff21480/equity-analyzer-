import { useState } from "react";
import { fmtPct, fmtSignedMoney, tone } from "../lib/format.js";
import { fxRate } from "../data/provider.js";
import { tradeCurrency } from "../lib/brokerUi.js";
import { tradeDir } from "./TradesByStock.jsx";
import { sk } from "../lib/tr.js";

const L = {
  cz: {
    title: "Výsledek podle období", day: "Den", month: "Měsíc", year: "Rok", pl: "Zisk / ztráta", n: "Obchodů", chart: "Long vs. short", long: "Long", short: "Short",
    modes: { wd: "Dny v týdnu", m: "Měsíce", y: "Roky" },
    notes: { wd: "Den podle data otevření obchodu (kde chybí, podle uzavření).", m: "Podle data uzavření obchodu, posledních 12 měsíců s obchody.", y: "Podle data uzavření obchodu." },
    pctNote: "% = zisk nebo ztráta vůči penězům vloženým do těchto obchodů.",
    days: ["Pondělí", "Úterý", "Středa", "Čtvrtek", "Pátek", "Sobota", "Neděle"], sh: ["po", "út", "st", "čt", "pá", "so", "ne"],
    mon: ["led", "úno", "bře", "dub", "kvě", "čvn", "čvc", "srp", "zář", "říj", "lis", "pro"],
  },
  en: {
    title: "Result by period", day: "Day", month: "Month", year: "Year", pl: "P/L", n: "Trades", chart: "Long vs. short", long: "Long", short: "Short",
    modes: { wd: "Weekdays", m: "Months", y: "Years" },
    notes: { wd: "Day of the trade's open date (close date where missing).", m: "By close date, last 12 months with trades.", y: "By close date." },
    pctNote: "% = profit or loss relative to the money invested in these trades.",
    days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], sh: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
    mon: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  },
};

export default function TradesByWeekday({ trades, ccy, lang }) {
  const T = sk(L[lang] || L.cz);
  const [mode, setMode] = useState("wd");
  const known = trades.filter((t) => Number.isFinite(t.pl));
  // buckets: [{ key, label, short, all, long, short, n }]
  let buckets;
  // invested amount of a trade in the display currency (buy price × qty)
  // prefer the cost basis from the statement (account currency, already converted); else price × qty × FX
  const costOf = (t) => {
    const tc = tradeCurrency(t);
    // without a known cost basis or currency we cannot compute a percentage – skip rather than guess
    const c = t.costAcc > 0 ? t.costAcc : tc ? t.openPrice * t.qty * fxRate(tc, ccy) : NaN;
    if (!(Number.isFinite(c) && c > 0)) return 0;
    // a long position cannot lose more than it cost – if it seems to, the cost is wrong: skip it
    if (tradeDir(t) === "long" && t.pl < -c * 1.05) return 0;
    return c;
  };
  const add = (b, t) => { b.all += t.pl; b.n++; b[tradeDir(t)] += t.pl; const c = costOf(t); if (c) { b.cost += c; b.plc += t.pl; } };
  const empty = (key, label, sh) => ({ key, label, sh, all: 0, long: 0, short: 0, n: 0, cost: 0, plc: 0 });
  const pctOf = (b) => (b.cost > 0 ? (b.plc / b.cost) * 100 : NaN);
  if (mode === "wd") {
    buckets = T.days.map((d, i) => empty(i, d, T.sh[i]));
    for (const t of known) { const w = t.openTime || t.closeTime; if (w) add(buckets[(new Date(w).getDay() + 6) % 7], t); }
  } else {
    const m = new Map();
    for (const t of known) {
      if (!t.closeTime) continue;
      const d = new Date(t.closeTime);
      const key = mode === "m" ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` : String(d.getFullYear());
      if (!m.has(key)) {
        const label = mode === "m" ? d.toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"), { month: "long", year: "numeric" }) : key;
        const sh = mode === "m" ? `${T.mon[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` : key;
        m.set(key, empty(key, label, sh));
      }
      add(m.get(key), t);
    }
    buckets = [...m.values()].sort((a, b) => String(a.key).localeCompare(String(b.key)));
    if (mode === "m") buckets = buckets.slice(-12);
  }
  if (!buckets.some((x) => x.n)) return null;
  const anyShort = trades.some((t) => tradeDir(t) === "short");
  const max = Math.max(1, ...buckets.flatMap((x) => (anyShort ? [Math.abs(x.long), Math.abs(x.short)] : [Math.abs(x.all)])));
  const W = 560, H = 270, mid = 125, half = 100;
  const slot = (W - 20) / Math.max(buckets.length, 3);
  const bw = Math.min(46, anyShort ? slot * 0.3 : slot * 0.5);
  const sm = (v) => fmtSignedMoney(v, ccy, lang, 0);
  const bar = (x, v, cls) => {
    const h = (Math.abs(v) / max) * half;
    return <rect x={x} y={v >= 0 ? mid - h : mid} width={bw} height={Math.max(1.5, h)} rx="4" className={`${cls} ${v >= 0 ? "pos" : "neg"}`}><title>{sm(v)}</title></rect>;
  };
  const off = (W - 20 - slot * buckets.length) / 2;
  const fs = buckets.length > 8 ? 12 : 17;
  // table newest first for months/years
  const tableRows = mode === "wd" ? buckets : [...buckets].reverse();

  return (
    <div className="tbw">
      <div className="tbw-head">
        <h4 className="mini-title" style={{ margin: 0 }}>{T.title}</h4>
        <div className="seg small">
          {Object.entries(T.modes).map(([k, l]) => <button key={k} className={mode === k ? "active" : ""} onClick={() => setMode(k)}>{l}</button>)}
        </div>
      </div>
      <div className="tbw-grid">
        <div className="panel">
          <div className="tbw-tscroll">
            <table className="tbw-table">
              <thead><tr><th>{mode === "wd" ? T.day : mode === "m" ? T.month : T.year}</th><th className="num">{T.n}</th><th className="num">{T.pl}</th><th className="num">%</th></tr></thead>
              <tbody>
                {tableRows.map((x) => (
                  <tr key={x.key}><td>{x.label}</td><td className="num muted">{x.n || "—"}</td><td className={`num strong ${tone(x.all)}`}>{x.n ? sm(x.all) : "—"}</td><td className={`num ${tone(pctOf(x))}`}>{x.n ? fmtPct(pctOf(x), lang, 1) : "—"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted tiny" style={{ marginBottom: 0 }}>{T.notes[mode]} {T.pctNote}</p>
        </div>
        <div className="panel">
          <div className="tbw-chead">
            <span className="muted small">{anyShort ? T.chart : T.pl}</span>
            <span className="tbw-legend">{anyShort && <>L = {T.long} · S = {T.short}</>}<i className="lg" />{lang === "en" ? "Profit" : sk("Zisk")}<i className="sg" />{lang === "en" ? "Loss" : sk("Ztráta")}</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="tbw-svg">
            <line x1="10" x2={W - 10} y1={mid} y2={mid} className="tbw-axis" />
            {buckets.map((x, i) => {
              const cx = 10 + off + slot * i + slot / 2;
              return (
                <g key={x.key}>
                  {anyShort ? <>{bar(cx - bw - 2, x.long, "lb")}{bar(cx + 2, x.short, "sb")}</> : bar(cx - bw / 2, x.all, "lb")}
                  <text x={cx} y={H - 8} textAnchor="middle" className="tbw-lbl" style={{ fontSize: fs }}>{x.sh}</text>
                  {x.n > 0 && Number.isFinite(pctOf(x)) && (() => {
                    const v = anyShort ? Math.max(Math.abs(x.long), Math.abs(x.short)) * Math.sign(x.all || 1) : x.all;
                    const h = (Math.abs(v) / max) * half;
                    const y = x.all >= 0 ? mid - h - 6 : mid + h + 15;
                    return <text x={cx} y={y} textAnchor="middle" className={`tbw-pct ${x.all >= 0 ? "pos" : "neg"}`} style={{ fontSize: buckets.length > 8 ? 10 : 13 }}>{fmtPct(pctOf(x), lang, 1)}</text>;
                  })()}
                  {anyShort && <><text x={cx - bw / 2 - 2} y={H - 30} textAnchor="middle" className="tbw-ls">L</text><text x={cx + bw / 2 + 2} y={H - 30} textAnchor="middle" className="tbw-ls">S</text></>}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
