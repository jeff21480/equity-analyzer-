import { useEffect, useRef, useState } from "react";
import { getOhlc } from "../data/provider.js";
import { fmtNum, fmtPct } from "../lib/format.js";

const PERIODS = [["1M", 22], ["3M", 66], ["1R", 252], ["5R", 1260]];
// candles per period: daily for short ranges, weekly / monthly for long ones
const GROUP = { "1M": 1, "3M": 1, "1R": 5, "5R": 21 };
function group(c, n) {
  if (n <= 1) return c;
  const out = [];
  for (let i = 0; i < c.length; i += n) {
    const g = c.slice(i, i + n);
    out.push([g[0][0], Math.max(...g.map((x) => x[1])), Math.min(...g.map((x) => x[2])), g[g.length - 1][3]]);
  }
  return out;
}

// Area chart of daily closes with crosshair tooltip and period switch.
export default function PriceChart({ symbol, price, currency, lang, t, tall = false, onExpand }) {
  const C = t.detail;
  const [period, setPeriod] = useState("3M");
  const [series, setSeries] = useState(null);
  const [mode, setMode] = useState("candles");
  const [hover, setHover] = useState(null);
  const [w, setW] = useState(640);
  const box = useRef(null);
  const H = tall ? 460 : 240;

  useEffect(() => {
    const days = PERIODS.find((p) => p[0] === period)[1];
    setSeries(null);
    getOhlc([symbol], { [symbol]: price }, days).then((h) => setSeries(group(h[symbol] || [], GROUP[period])));
  }, [symbol, period, price]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const padL = 8, padR = 56, padT = 12, padB = 24;
  const cnd = series || [];
  const vals = cnd.map((c) => c[3]);
  const min = mode === "candles" ? Math.min(...cnd.map((c) => c[2])) : Math.min(...vals);
  const max = mode === "candles" ? Math.max(...cnd.map((c) => c[1])) : Math.max(...vals);
  const span = max - min || 1;
  const x = (i) => mode === "candles" ? padL + ((i + 0.5) / Math.max(1, vals.length)) * (w - padL - padR) : padL + (i / Math.max(1, vals.length - 1)) * (w - padL - padR);
  const y = (v) => padT + (1 - (v - min) / span) * (H - padT - padB);
  const line = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const area = vals.length ? `${line}L${x(vals.length - 1)},${H - padB}L${x(0)},${H - padB}Z` : "";
  const change = cnd.length > 1 ? (cnd[cnd.length - 1][3] / cnd[0][0] - 1) * 100 : NaN;
  const up = change >= 0;
  const ticks = [max, (max + min) / 2, min];
  const days = PERIODS.find((p) => p[0] === period)[1];
  const dateAt = (i) => {
    // trading days back from today (approximate, weekends skipped)
    const back = (vals.length - 1 - i) * GROUP[period];
    const d = new Date();
    let n = 0;
    while (n < back) { d.setDate(d.getDate() - 1); if (d.getDay() % 6 !== 0) n++; }
    return d.toLocaleDateString(lang === "en" ? "en-GB" : "cs-CZ", { day: "numeric", month: "numeric", year: days > 66 ? "2-digit" : undefined });
  };

  function onMove(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = mode === "candles" ? Math.floor(((px - padL) / (w - padL - padR)) * vals.length) : Math.round(((px - padL) / (w - padL - padR)) * (vals.length - 1));
    if (i >= 0 && i < vals.length) setHover(i);
  }

  return (
    <div className="pchart">
      <div className="pchart-head">
        <span className={`day-pill ${up ? "up" : "down"}`}>{C.periodChange}: {fmtPct(change, lang, 1)}</span>
        <div className="pchart-ctrl">
          <div className="seg">
            {PERIODS.map(([k]) => <button key={k} className={period === k ? "active" : ""} onClick={() => setPeriod(k)}>{C.periods[k]}</button>)}
          </div>
          <div className="seg">
            <button className={mode === "candles" ? "active" : ""} onClick={() => setMode("candles")} title={C.candles}>🕯</button>
            <button className={mode === "line" ? "active" : ""} onClick={() => setMode("line")} title={C.line}>〰</button>
          </div>
          {onExpand && <button className="btn secondary small" onClick={onExpand}>⤢ {C.expand}</button>}
        </div>
      </div>
      <div ref={box} style={{ position: "relative", height: H }}>
        {!series ? <div className="muted small" style={{ padding: 20 }}>…</div> : (
          <svg width={w} height={H} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label={C.chart}>
            <defs>
              <linearGradient id={`pg-${up ? "u" : "d"}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={up ? "#53c556" : "#ff6b81"} stopOpacity="0.28" />
                <stop offset="1" stopColor={up ? "#53c556" : "#ff6b81"} stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((v, i) => (
              <g key={i}>
                <line x1={padL} x2={w - padR} y1={y(v)} y2={y(v)} className="pc-grid" />
                <text x={w - padR + 6} y={y(v) + 4} className="pc-axis">{fmtNum(v, lang, v < 100 ? 2 : 0)}</text>
              </g>
            ))}
            {mode === "line" ? (
              <>
                <path d={area} fill={`url(#pg-${up ? "u" : "d"})`} />
                <path d={line} fill="none" stroke={up ? "#53c556" : "#ff6b81"} strokeWidth="2" strokeLinejoin="round" />
              </>
            ) : (
              <g className="candles">
                {cnd.map(([o, hh, l, c], i) => {
                  const step = (w - padL - padR) / Math.max(1, cnd.length);
                  const bw = Math.max(2, Math.min(14, step * 0.65));
                  const cx = x(i);
                  return (
                    <g key={i} className={c >= o ? "cu" : "cd"}>
                      <line x1={cx} x2={cx} y1={y(hh)} y2={y(l)} />
                      <rect x={cx - bw / 2} y={y(Math.max(o, c))} width={bw} height={Math.max(1, Math.abs(y(o) - y(c)))} rx="1" />
                    </g>
                  );
                })}
              </g>
            )}
            {[0, Math.floor(vals.length / 2), vals.length - 1].map((i) => (
              <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === vals.length - 1 ? "end" : "middle"} className="pc-axis">{dateAt(i)}</text>
            ))}
            {hover != null && (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} className="pc-cross" />
                {mode === "line" && <circle cx={x(hover)} cy={y(vals[hover])} r="4.5" fill={up ? "#53c556" : "#ff6b81"} stroke="var(--surface)" strokeWidth="2" />}
              </g>
            )}
          </svg>
        )}
        {hover != null && series && (
          <div className="pc-tip" style={{ left: Math.min(w - 150, Math.max(0, x(hover) - 70)) }}>
            <b>{fmtNum(vals[hover], lang, 2)} {currency}</b>
            {mode === "candles" && <div className="pc-ohlc">O {fmtNum(cnd[hover][0], lang, 2)} · H {fmtNum(cnd[hover][1], lang, 2)}<br />L {fmtNum(cnd[hover][2], lang, 2)} · C {fmtNum(cnd[hover][3], lang, 2)}</div>}
            <div className="muted">{dateAt(hover)} · {fmtPct((vals[hover] / cnd[0][0] - 1) * 100, lang, 1)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
