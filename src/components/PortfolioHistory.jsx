import { useState } from "react";
import { fmtDate, fmtMoney, fmtNum, fmtPct, tone } from "../lib/format.js";
import { fxRate } from "../data/provider.js";
import { sk } from "../lib/tr.js";

// Portfolio value over time from daily snapshots { "YYYY-MM-DD": { v, inv, spy } } (CZK),
// and time-weighted performance vs the S&P 500 (SPY).
const RANGES = [["1M", 31], ["3M", 92], ["1R", 366], ["Vše", 0]];

export function twr(points) {
  // daily return excluding deposits / withdrawals (change in invested amount)
  const out = [0];
  let idx = 1;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    // money put in / taken out between the two days: change of the purchase cost held,
    // minus realised profit (a sale returns cost + profit – the profit is not a withdrawal)
    let flow = Number.isFinite(b.inv) && Number.isFinite(a.inv) ? b.inv - a.inv : 0;
    if (Number.isFinite(b.rl) && Number.isFinite(a.rl)) flow -= b.rl - a.rl;
    if (Number.isFinite(b.cf) && Number.isFinite(a.cf)) flow = b.cf - a.cf; // rebuilt days: flows at the same prices
    const r = a.v > 0 ? (b.v - flow) / a.v : 1;
    idx *= Number.isFinite(r) && r > 0 ? r : 1;
    out.push((idx - 1) * 100);
  }
  return out;
}

export default function PortfolioHistory({ history = {}, baseCcy, lang }) {
  const cz = lang !== "en";
  const [range, setRange] = useState("3M");
  const [mode, setMode] = useState("value");
  const [hover, setHover] = useState(null);
  const all = Object.entries(history).filter(([, x]) => x && x.v > 0).sort(([a], [b]) => a.localeCompare(b)).map(([d, x]) => ({ d, ...x }));
  const days = RANGES.find((r) => r[0] === range)[1];
  const since = days ? new Date(Date.now() - days * 86400000).toISOString().slice(0, 10) : "";
  const pts = all.filter((p) => p.d >= since);
  const k = fxRate("CZK", baseCcy);
  const W = 640, H = 200, pad = 6;

  let series = [], bench = null;
  if (mode === "value") series = pts.map((p) => p.v * k);
  else {
    series = twr(pts);
    // S&P 500 converted to CZK (USD/CZK of that day), so it compares like-for-like with the portfolio in CZK
    const usdNow = fxRate("USD", "CZK");
    const spyCzk = (p) => (p.spy > 0 ? p.spy * (p.usd > 0 ? p.usd : usdNow) : NaN);
    const s0 = pts.map(spyCzk).find((v) => v > 0);
    bench = s0 ? pts.map((p) => (spyCzk(p) > 0 ? (spyCzk(p) / s0 - 1) * 100 : NaN)) : null;
  }
  const inv = mode === "value" ? pts.map((p) => (Number.isFinite(p.inv) ? p.inv * k : NaN)) : null;
  const vals = [...series, ...(bench || []), ...(inv || [])].filter(Number.isFinite);
  const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
  const x = (i) => (pts.length > 1 ? (i / (pts.length - 1)) * W : W / 2);
  const y = (v) => pad + (1 - (v - min) / span) * (H - pad * 2);
  const path = (arr) => arr.map((v, i) => (Number.isFinite(v) ? `${i && Number.isFinite(arr[i - 1]) ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}` : "")).join("");
  const last = series[series.length - 1], first = series[0];
  const chg = mode === "value" ? (first ? (last / first - 1) * 100 : NaN) : last;
  const up = (mode === "value" ? last >= first : last >= 0);
  const fmtV = (v) => (mode === "value" ? fmtMoney(v, baseCcy, lang, 0) : fmtPct(v, lang, 1));

  return (
    <>
      <div className="section-head" style={{ marginBottom: 6, flexWrap: "wrap", gap: 8 }}>
        <h3 className="card-title" style={{ margin: 0 }}>📈 {cz ? sk("Vývoj portfolia") : "Portfolio over time"}</h3>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <div className="seg">
            <button className={mode === "value" ? "active" : ""} onClick={() => setMode("value")}>{cz ? sk("Hodnota") : "Value"}</button>
            <button className={mode === "perf" ? "active" : ""} onClick={() => setMode("perf")}>{cz ? sk("vs S&P 500") : "vs S&P 500"}</button>
          </div>
          <div className="seg">{RANGES.map(([l]) => <button key={l} className={range === l ? "active" : ""} onClick={() => setRange(l)}>{cz ? l : l === "Vše" ? "All" : l.replace("R", "Y")}</button>)}</div>
        </div>
      </div>
      {pts.length < 2 ? (
        <div className="hint-box">
          {cz
            ? sk`Graf se plní postupně: aplikace si každý den, kdy ji otevřete, uloží hodnotu portfolia. ${all.length ? sk`Zatím uloženo dní: ${all.length} (od ${fmtDate(all[0].d, lang)}).` : sk("První záznam se uloží, jakmile se načtou ceny.")} Za pár dní tu uvidíte křivku a srovnání s indexem S&P 500.`
            : "The chart fills up day by day as you open the app. Come back in a few days."}
        </div>
      ) : (
        <>
          <div className="ph-head">
            <b>{fmtV(hover != null ? series[hover] : last)}</b>
            {mode === "value" && <span className={tone(chg)}>{fmtPct(chg, lang, 1)}</span>}
            {mode === "perf" && bench && <span className="muted small">S&P 500: <b className={tone(bench[hover ?? bench.length - 1])}>{fmtPct(bench[hover ?? bench.length - 1], lang, 1)}</b></span>}
            <span className="muted small">{fmtDate((hover != null ? pts[hover] : pts[pts.length - 1]).d, lang)}</span>
          </div>
          {mode === "perf" && bench && (() => {
            const b = [...bench].reverse().find(Number.isFinite), diff = last - b;
            if (!Number.isFinite(diff) || pts.length < 5) return null;
            const pb = Math.abs(diff).toFixed(1).replace(".", cz ? "," : ".");
            return <p className={`ph-verdict ${diff >= 0 ? "up" : "down"}`}>{diff >= 0 ? "🏆 " : "📉 "}{cz
              ? (diff >= 0 ? sk`Za zvolené období je vaše portfolio lepší než index S&P 500 o ${pb} procentního bodu.` : sk`Za zvolené období jste za indexem S&P 500 o ${pb} procentního bodu – stejně by vydělal levný ETF fond na S&P 500.`)
              : (diff >= 0 ? `You beat the S&P 500 by ${pb} pp.` : `You trail the S&P 500 by ${pb} pp.`)}</p>;
          })()}
          <svg className="ph-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onMouseLeave={() => setHover(null)}
            onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1)); if (i >= 0 && i < pts.length) setHover(i); }}
            onTouchMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.round(((e.touches[0].clientX - r.left) / r.width) * (pts.length - 1)); if (i >= 0 && i < pts.length) setHover(i); }}>
            {mode === "perf" && min < 0 && max > 0 && <line x1="0" x2={W} y1={y(0)} y2={y(0)} className="pc-base" />}
            {inv && <path d={path(inv)} fill="none" stroke="#9887ef" strokeWidth="1.4" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />}
            {bench && <path d={path(bench)} fill="none" stroke="#f2a600" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />}
            <path d={path(series)} fill="none" stroke={up ? "#3ddc84" : "#ff5c6c"} strokeWidth="2.2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {hover != null && <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} className="pc-cross" vectorEffect="non-scaling-stroke" />}
          </svg>
          <div className="ph-legend muted small">
            {mode === "value"
              ? <><span><i style={{ background: up ? "#3ddc84" : "#ff5c6c" }} />{cz ? sk("hodnota") : "value"}</span><span><i className="dash" />{cz ? sk("investováno") : "invested"}</span></>
              : <><span><i style={{ background: up ? "#3ddc84" : "#ff5c6c" }} />{cz ? sk("moje portfolio (bez vkladů)") : "my portfolio"}</span><span><i style={{ background: "#f2a600" }} />{cz ? sk("S&P 500 (v Kč)") : "S&P 500 (in CZK)"}</span></>}
            <span>{cz ? sk`${fmtNum(pts.length, lang, 0)} dní` : `${pts.length} days`}</span>
          </div>
        </>
      )}
    </>
  );
}
