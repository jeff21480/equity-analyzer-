import { useEffect, useRef, useState } from "react";
import { getOhlc } from "../data/provider.js";
import { fmtDate, fmtNum, fmtPct, fmtQty } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const PERIODS = [["1M", 22], ["3M", 66], ["1R", 252], ["5R", 1260]];
// candles per period: daily for short ranges, weekly / monthly for long ones
const GROUP = { "1M": 1, "3M": 1, "1R": 5, "5R": 21 };
const SMA_COLORS = { 50: "#f2a600", 200: "#9887ef" };

function sma(closes, n) {
  const out = new Array(closes.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < closes.length; i++) {
    sum += closes[i];
    if (i >= n) sum -= closes[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

// groups daily candles; keeps the last date and the SMA value at the group end
function group(rows, n) {
  if (n <= 1) return rows;
  const out = [];
  for (let i = 0; i < rows.length; i += n) {
    const g = rows.slice(i, i + n);
    const last = g[g.length - 1];
    out.push({ o: g[0].o, h: Math.max(...g.map((x) => x.h)), l: Math.min(...g.map((x) => x.l)), c: last.c, date: last.date, from: g[0].date, s50: last.s50, s200: last.s200, v: g.reduce((a, x) => a + (x.v || 0), 0) });
  }
  return out;
}

/**
 * Candlestick / line chart with moving averages and the user's purchases.
 * lots: [{ date, qty, price, broker }], avgPrice: number (optional)
 */
export default function PriceChart({ symbol, price, currency, lang, t, tall = false, onExpand, lots = [], avgPrice, fairValue: fvIn }) {
  // a saved estimate more than 4× off the price is wrong input data → do not draw it
  const fairValue = Number.isFinite(fvIn) && !(price > 0 && (fvIn / price > 4 || fvIn / price < 0.25)) ? fvIn : NaN;
  const C = t.detail;
  const [period, setPeriod] = useState(lots.length ? "1R" : "3M");
  const [mode, setMode] = useState("line");
  const [show, setShowRaw] = useState(() => {
    let vp = true;
    try { vp = localStorage.getItem("ea_vprofile_v1") !== "0"; } catch { /* private mode */ }
    return { s50: true, s200: true, buys: true, fair: true, vp };
  });
  const setShow = (v) => { setShowRaw(v); try { localStorage.setItem("ea_vprofile_v1", v.vp ? "1" : "0"); } catch { /* private mode */ } };
  const [series, setSeries] = useState(null);
  const [daily, setDaily] = useState([]);
  const [hover, setHover] = useState(null);
  const [w, setW] = useState(640);
  const box = useRef(null);
  const H = tall ? 500 : 300;

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const days = PERIODS.find((p) => p[0] === period)[1];
    setSeries(null);
    setHover(null);
    // 200 extra days so the 200-day average exists from the first visible candle
    getOhlc([symbol], { [symbol]: price }, days + 200).then((h) => {
      const raw = (h[symbol] || []).map(([o, hi, lo, c, date, v]) => ({ o, h: hi, l: lo, c, date, v: v || 0 }));
      const closes = raw.map((r) => r.c);
      const a50 = sma(closes, 50), a200 = sma(closes, 200);
      raw.forEach((r, i) => { r.s50 = a50[i]; r.s200 = a200[i]; });
      setDaily(raw.slice(-days));
      setSeries(group(raw.slice(-days), GROUP[period]));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, period, price, retry]);
  useEffect(() => {
    if (!series || series.length || retry >= 5) return;
    const id = setTimeout(() => setRetry((r) => r + 1), 65_000);
    return () => clearTimeout(id);
  }, [series, retry]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const padL = 8, padR = 68, padT = 12, padB = 24;
  const VOL_H = (H - padT - padB) * 0.18; // volume band at the bottom
  const cnd = series || [];
  const n = cnd.length;
  const firstDate = cnd[0]?.from || cnd[0]?.date;
  // purchases inside the visible range, mapped to their candle
  const buys = show.buys ? lots.filter((l) => l.date && firstDate && l.date.slice(0, 10) >= firstDate).map((l) => {
    const d = l.date.slice(0, 10);
    let idx = cnd.findIndex((c) => (c.from || c.date) <= d && d <= c.date);
    if (idx < 0) idx = cnd.findIndex((c) => c.date >= d);
    return { ...l, idx: idx < 0 ? n - 1 : idx };
  }) : [];
  const extra = [
    ...(show.s50 ? cnd.map((c) => c.s50) : []),
    ...(show.s200 ? cnd.map((c) => c.s200) : []),
    ...buys.map((b) => b.price),
    ...(Number.isFinite(avgPrice) && show.buys && lots.length ? [avgPrice] : []),
    ...(Number.isFinite(fairValue) && show.fair ? [fairValue] : []),
  ].filter(Number.isFinite);
  const lows = mode === "candles" ? cnd.map((c) => c.l) : cnd.map((c) => c.c);
  const highs = mode === "candles" ? cnd.map((c) => c.h) : cnd.map((c) => c.c);
  const min = Math.min(...lows, ...extra), max = Math.max(...highs, ...extra);
  const span = max - min || 1;
  const x = (i) => (mode === "candles" ? padL + ((i + 0.5) / Math.max(1, n)) * (w - padL - padR) : padL + (i / Math.max(1, n - 1)) * (w - padL - padR));
  const y = (v) => padT + (1 - (v - min) / span) * (H - padT - padB - VOL_H - 6);
  const maxVol = Math.max(1, ...cnd.map((c) => c.v || 0));
  const yv = (v) => H - padB - (v / maxVol) * VOL_H;
  const path = (vals) => vals.map((v, i) => (Number.isFinite(v) ? `${i && Number.isFinite(vals[i - 1]) ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}` : "")).join("");
  const line = path(cnd.map((c) => c.c));
  const area = n ? `${line}L${x(n - 1)},${H - padB - VOL_H - 6}L${x(0)},${H - padB - VOL_H - 6}Z` : "";
  const change = n > 1 ? (cnd[n - 1].c / cnd[0].o - 1) * 100 : NaN;
  const up = change >= 0;
  const ticks = [max, (max + min) / 2, min];
  // Volume profile: how many shares changed hands at each price over the shown period.
  // Every day's volume is spread evenly over its low–high range, into horizontal price bands.
  const prof = (() => {
    if (!show.vp || !daily.length) return null;
    const NB = tall ? 40 : 28, bh = span / NB, bins = new Array(NB).fill(0);
    let total = 0;
    for (const d of daily) {
      const v = Number(d.v) || 0;
      if (!(v > 0)) continue;
      const lo = Math.max(min, Math.min(d.l ?? d.c, d.c)), hi = Math.min(max, Math.max(d.h ?? d.c, d.c));
      const a = Math.max(0, Math.min(NB - 1, Math.floor((lo - min) / bh))), b = Math.max(0, Math.min(NB - 1, Math.floor((hi - min) / bh)));
      if (hi <= lo || a === b) { bins[a] += v; total += v; continue; }
      for (let k = a; k <= b; k++) {
        const ov = Math.min(hi, min + (k + 1) * bh) - Math.max(lo, min + k * bh);
        if (ov > 0) bins[k] += (v * ov) / (hi - lo);
      }
      total += v;
    }
    if (!(total > 0)) return null;
    let poc = 0;
    bins.forEach((v, k) => { if (v > bins[poc]) poc = k; });
    // value area = the bands around the busiest price that hold 70 % of all volume
    const va = new Set([poc]);
    let got = bins[poc], lo = poc, hi = poc;
    while (got < total * 0.7 && (lo > 0 || hi < NB - 1)) {
      const dn = lo > 0 ? bins[lo - 1] : -1, upv = hi < NB - 1 ? bins[hi + 1] : -1;
      if (upv >= dn) { hi++; va.add(hi); got += bins[hi]; } else { lo--; va.add(lo); got += bins[lo]; }
    }
    return { bins, bh, poc, va, maxB: bins[poc], pocPrice: min + (poc + 0.5) * bh };
  })();
  const fd = (d) => (d ? fmtDate(d, lang) : "");

  function onMove(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = mode === "candles" ? Math.floor(((px - padL) / (w - padL - padR)) * n) : Math.round(((px - padL) / (w - padL - padR)) * (n - 1));
    if (i >= 0 && i < n) setHover(i);
  }
  const hb = hover != null ? buys.filter((b) => b.idx === hover) : [];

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
      <div className="pchart-toggles">
        <label className="pt-toggle"><input type="checkbox" checked={show.s50} onChange={(e) => setShow({ ...show, s50: e.target.checked })} /><i style={{ background: SMA_COLORS[50] }} />{C.sma50}</label>
        <label className="pt-toggle"><input type="checkbox" checked={show.s200} onChange={(e) => setShow({ ...show, s200: e.target.checked })} /><i style={{ background: SMA_COLORS[200] }} />{C.sma200}</label>
        {lots.length > 0 && (
          <label className="pt-toggle"><input type="checkbox" checked={show.buys} onChange={(e) => setShow({ ...show, buys: e.target.checked })} /><span className="buy-mark-legend">▲</span>{C.myBuys}</label>
        )}
        <label className="pt-toggle" title={lang === "en" ? "Horizontal bars: how much was traded at each price in the shown period" : sk("Vodorovné sloupce: kolik se obchodovalo při jaké ceně za zobrazené období")}><input type="checkbox" checked={show.vp} onChange={(e) => setShow({ ...show, vp: e.target.checked })} /><i className="pt-vp-i" />{lang === "en" ? "Volume profile" : sk("Profil objemu")}</label>
        {prof && <span className="pt-avg pt-poc"><i />{lang === "en" ? "Most traded at" : sk("Nejvíc obchodů při ceně")}: {fmtNum(prof.pocPrice, lang, 2)} {currency}</span>}
        {lots.length > 0 && show.buys && Number.isFinite(avgPrice) && <span className="pt-avg"><i />{C.avgBuy}: {fmtNum(avgPrice, lang, 2)} {currency}</span>}
        {Number.isFinite(fairValue) && (
          <label className="pt-toggle"><input type="checkbox" checked={show.fair} onChange={(e) => setShow({ ...show, fair: e.target.checked })} /><i className="pt-fair-i" /><span>
            {lang === "en" ? "Value estimate" : sk("Odhad hodnoty")}:&nbsp;<span className="nowrap">{fmtNum(fairValue, lang, 2)} {currency}</span>
            {Number.isFinite(price) && price > 0 && <b className={`nowrap ${fairValue >= price ? "up" : "down"}`} style={{ marginLeft: 6 }} title={lang === "en" ? "Difference from the current price" : sk("Rozdíl od aktuální ceny")}>({fairValue >= price ? "+" : "−"}{fmtNum(Math.abs((fairValue / price - 1) * 100), lang, 1)} % {lang === "en" ? "vs price" : sk("od ceny")})</b>}
          </span></label>
        )}
      </div>
      <div ref={box} style={{ position: "relative", height: H }}>
        {!series ? <div className="muted small" style={{ padding: 20 }}>…</div> : !n ? (
          <div className="muted small pc-empty">
            {lang === "en"
              ? "The chart is not available right now – the free data plan sends only a few charts per minute. It will load automatically shortly."
              : sk("Graf teď není k dispozici – bezplatný datový tarif posílá jen pár grafů za minutu. Za chvíli se načte sám.")}
          </div>
        ) : (
          <svg width={w} height={H} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label={C.chart}>
            <defs>
              <linearGradient id={`pg-${up ? "u" : "d"}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={up ? "#3ddc84" : "#ff5c6c"} stopOpacity="0.26" />
                <stop offset="1" stopColor={up ? "#3ddc84" : "#ff5c6c"} stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((v, i) => (
              <g key={i}>
                <line x1={padL} x2={w - padR} y1={y(v)} y2={y(v)} className="pc-grid" />
                <text x={w - padR + 6} y={y(v) + 4} className="pc-axis">{fmtNum(v, lang, v < 100 ? 2 : 0)}</text>
              </g>
            ))}
            {prof && (
              <g className="vprofile">
                {prof.bins.map((v, k) => {
                  if (!(v > 0)) return null;
                  const yTop = y(min + (k + 1) * prof.bh), yBot = y(min + k * prof.bh);
                  const len = (v / prof.maxB) * (w - padL - padR) * 0.3;
                  return <rect key={k} x={w - padR - len} y={yTop + 0.5} width={len} height={Math.max(1, yBot - yTop - 1)} rx="1.5"
                    className={k === prof.poc ? "vp-poc" : prof.va.has(k) ? "vp-va" : "vp-out"} />;
                })}
                <line x1={padL} x2={w - padR} y1={y(prof.pocPrice)} y2={y(prof.pocPrice)} className="vp-poc-line" />
              </g>
            )}
            {mode === "line" ? (
              <>
                <path d={area} fill={`url(#pg-${up ? "u" : "d"})`} />
                <line x1={padL} x2={w - padR} y1={y(cnd[0].o)} y2={y(cnd[0].o)} className="pc-base" />
                <path d={line} fill="none" stroke={up ? "#3ddc84" : "#ff5c6c"} strokeWidth="1.7" strokeLinejoin="round" />
              </>
            ) : (
              <g className="candles">
                {cnd.map((c, i) => {
                  const step = (w - padL - padR) / Math.max(1, n);
                  const bw = Math.max(3, Math.min(20, step * 0.7));
                  const cx = x(i);
                  return (
                    <g key={i} className={c.c >= c.o ? "cu" : "cd"}>
                      <line x1={cx} x2={cx} y1={y(c.h)} y2={y(c.l)} />
                      <rect x={cx - bw / 2} y={y(Math.max(c.o, c.c))} width={bw} height={Math.max(1, Math.abs(y(c.o) - y(c.c)))} rx="1" />
                    </g>
                  );
                })}
              </g>
            )}
            <g className="vol-bars">
              {cnd.map((c, i) => {
                const step = (w - padL - padR) / Math.max(1, n);
                const bw = Math.max(1, Math.min(16, step * 0.7));
                return <rect key={i} x={(mode === "candles" ? x(i) : padL + (i + 0.5) * step) - bw / 2} y={yv(c.v || 0)} width={bw} height={H - padB - yv(c.v || 0)} className={c.c >= c.o ? "vu" : "vd"} />;
              })}
            </g>
            {n > 0 && (
              <g>
                <line x1={padL} x2={w - padR} y1={y(cnd[n - 1].c)} y2={y(cnd[n - 1].c)} className="pc-last" />
                <rect x={w - padR + 2} y={y(cnd[n - 1].c) - 10} width={padR - 4} height="20" rx="4" className={up ? "pc-last-tag up" : "pc-last-tag down"} />
                <text x={w - padR + 6} y={y(cnd[n - 1].c) + 4} className="pc-last-text">{fmtNum(cnd[n - 1].c, lang, cnd[n - 1].c < 100 ? 2 : 0)}</text>
              </g>
            )}
            {show.s200 && <path d={path(cnd.map((c) => c.s200))} fill="none" stroke={SMA_COLORS[200]} strokeWidth="1.3" opacity=".9" />}
            {show.s50 && <path d={path(cnd.map((c) => c.s50))} fill="none" stroke={SMA_COLORS[50]} strokeWidth="1.3" opacity=".9" />}
            {show.buys && Number.isFinite(avgPrice) && lots.length > 0 && (
              <g>
                <line x1={padL} x2={w - padR} y1={y(avgPrice)} y2={y(avgPrice)} className="pc-avg" />
                <rect x={w - padR + 2} y={y(avgPrice) - 9} width={padR - 4} height="18" rx="4" className="pc-avg-tag" />
                <text x={w - padR + 6} y={y(avgPrice) + 4} className="pc-avg-text">{fmtNum(avgPrice, lang, avgPrice < 100 ? 2 : 0)}</text>
              </g>
            )}
            {show.fair && Number.isFinite(fairValue) && (
              <g>
                <line x1={padL} x2={w - padR} y1={y(fairValue)} y2={y(fairValue)} className="pc-fair" />
                <text x={padL + 4} y={y(fairValue) - 5} className="pc-fair-lbl">{lang === "en" ? "Estimate" : sk("Odhad")}</text>
                <rect x={w - padR + 2} y={y(fairValue) - 9} width={padR - 4} height="18" rx="4" className="pc-fair-tag" />
                <text x={w - padR + 6} y={y(fairValue) + 4} className="pc-avg-text">{fmtNum(fairValue, lang, fairValue < 100 ? 2 : 0)}</text>
              </g>
            )}
            {buys.map((b, i) => (
              <g key={i} className="buy-mark">
                <path d={`M${x(b.idx)},${y(b.price) + 3} l-6,11 h12 z`} />
                <circle cx={x(b.idx)} cy={y(b.price)} r="2.5" />
              </g>
            ))}
            {hover != null && <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} className="pc-cross" />}
            {[0, Math.floor(n / 2), n - 1].map((i) => cnd[i] && (
              <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} className="pc-axis">{fd(cnd[i].date)}</text>
            ))}
          </svg>
        )}
        {hover != null && series && cnd[hover] && (
          <div className="pc-tip" style={{ left: Math.min(w - 190, Math.max(0, x(hover) - 85)) }}>
            <b>{fmtNum(cnd[hover].c, lang, 2)} {currency}</b>
            {mode === "candles" && <div className="pc-ohlc">O {fmtNum(cnd[hover].o, lang, 2)} · H {fmtNum(cnd[hover].h, lang, 2)}<br />L {fmtNum(cnd[hover].l, lang, 2)} · C {fmtNum(cnd[hover].c, lang, 2)}</div>}
            {(show.s50 || show.s200) && (
              <div className="pc-ohlc">
                {show.s50 && Number.isFinite(cnd[hover].s50) && <span style={{ color: SMA_COLORS[50] }}>MA50 {fmtNum(cnd[hover].s50, lang, 2)} </span>}
                {show.s200 && Number.isFinite(cnd[hover].s200) && <span style={{ color: SMA_COLORS[200] }}>MA200 {fmtNum(cnd[hover].s200, lang, 2)}</span>}
              </div>
            )}
            {hb.map((b, i) => <div key={i} className="pc-buy">▲ {C.bought} {fmtQty(b.qty, lang, 4)} × {fmtNum(b.price, lang, 2)}{b.broker ? ` (${b.broker})` : ""}</div>)}
            {cnd[hover].v > 0 && <div className="pc-ohlc">{C.volume}: {fmtNum(cnd[hover].v, lang, 0)}</div>}
            <div className="muted">{fd(cnd[hover].date)} · {fmtPct((cnd[hover].c / cnd[0].o - 1) * 100, lang, 1)}</div>
          </div>
        )}
      </div>
      {daily.length > 1 && (() => {
        const last = daily[daily.length - 1], prev = daily[daily.length - 2];
        const vols = daily.map((d) => d.v || 0);
        const avgV = vols.reduce((a, b) => a + b, 0) / vols.length;
        const lo = Math.min(...daily.map((d) => d.l)), hi = Math.max(...daily.map((d) => d.h));
        const vf = (v) => (v >= 1e9 ? `${fmtNum(v / 1e9, lang, 2)} mld.` : v >= 1e6 ? `${fmtNum(v / 1e6, lang, 1)} mil.` : fmtNum(v, lang, 0));
        const nf = (v) => fmtNum(v, lang, 2);
        return (
          <div className="pc-stats">
            <div><span>{C.prevClose}</span><b>{nf(prev.c)}</b></div>
            <div><span>{C.open}</span><b>{nf(last.o)}</b></div>
            <div><span>{C.dayRange}</span><b>{nf(last.l)} – {nf(last.h)}</b></div>
            <div><span>{C.periodRange}</span><b>{nf(lo)} – {nf(hi)}</b></div>
            <div><span>{C.volume}</span><b>{vf(last.v || 0)}</b></div>
            <div><span>{C.avgVolume}</span><b>{vf(avgV)}</b></div>
          </div>
        );
      })()}
    </div>
  );
}
