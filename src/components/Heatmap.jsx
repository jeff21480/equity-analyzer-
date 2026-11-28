import { useEffect, useMemo, useRef, useState } from "react";
import { SP500, SP_SECTORS } from "../data/sp500.js";
import { squarify } from "../lib/treemap.js";
import { getQuotes } from "../data/provider.js";
import { fmtPct } from "../lib/format.js";

// Diverging scale: red ← neutral grey → green (equal steps per arm).
const STEPS = [
  [-3, "#a8323f"], [-2, "#c4485a"], [-1, "#8c4352"], [-0.25, "#4a3f55"],
  [0.25, "#3c4a52"], [1, "#2e6b48"], [2, "#2f9150"], [3, "#33ad59"],
];
function colorFor(p) {
  if (!Number.isFinite(p)) return "#2a2540";
  if (p <= -3) return STEPS[0][1];
  if (p >= 3) return STEPS[7][1];
  if (p <= -2) return STEPS[1][1];
  if (p <= -1) return STEPS[2][1];
  if (p < -0.25) return STEPS[3][1];
  if (p <= 0.25) return "#3a3550";
  if (p < 1) return STEPS[4][1];
  if (p < 2) return STEPS[5][1];
  return STEPS[6][1];
}

export default function Heatmap({ lang, t, onOpen }) {
  const Hm = t.heat;
  const [quotes, setQuotes] = useState({});
  const [source, setSource] = useState("demo");
  const [zoom, setZoom] = useState(null); // sector key
  const [hover, setHover] = useState(null);
  const [size, setSize] = useState({ w: 1000, h: 600 });
  const box = useRef(null);

  useEffect(() => {
    const load = () => getQuotes(SP500.map((s) => s[0])).then((r) => { setQuotes(r.quotes); setSource(r.source); });
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.max(320, e.contentRect.width);
      setSize({ w, h: w < 600 ? Math.round(w * 1.35) : Math.round(Math.min(680, w * 0.58)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const sectors = useMemo(() => {
    const m = {};
    for (const [tk, sec, cap] of SP500) {
      (m[sec] ||= { key: sec, value: 0, items: [] }).items.push({ key: tk, value: cap, ticker: tk });
      m[sec].value += cap;
    }
    for (const s of Object.values(m)) {
      // cap-weighted daily change of the sector
      let w = 0, sum = 0;
      for (const it of s.items) { const c = quotes[it.ticker]?.changePct; if (Number.isFinite(c)) { sum += c * it.value; w += it.value; } }
      s.change = w ? sum / w : NaN;
    }
    return Object.values(m);
  }, [quotes]);

  const HEADER = 18, GAP = 2;
  const tiles = useMemo(() => {
    const list = zoom ? sectors.filter((s) => s.key === zoom) : sectors;
    const secRects = squarify(list, 0, 0, size.w, size.h);
    const out = [];
    for (const s of secRects) {
      const inner = squarify(s.items, s.x + GAP, s.y + HEADER, s.w - GAP * 2, s.h - HEADER - GAP);
      out.push({ type: "sector", ...s });
      for (const it of inner) out.push({ type: "stock", sector: s.key, ...it });
    }
    return out;
  }, [sectors, zoom, size]);

  const all = SP500.map(([tk]) => quotes[tk]?.changePct).filter(Number.isFinite);
  const up = all.filter((c) => c > 0).length;
  const avg = (() => {
    let w = 0, s = 0;
    for (const [tk, , cap] of SP500) { const c = quotes[tk]?.changePct; if (Number.isFinite(c)) { s += c * cap; w += cap; } }
    return w ? s / w : NaN;
  })();
  const h = hover ? quotes[hover.ticker] : null;

  return (
    <section className="card">
      <div className="section-head">
        <div>
          <h2>{Hm.title}</h2>
          <div className="muted small">{Hm.desc}</div>
        </div>
        <div className="heat-summary">
          <span className={`day-pill ${avg > 0 ? "up" : avg < 0 ? "down" : ""}`}>{Hm.weighted}: {fmtPct(avg, lang, 2)}</span>
          <span className="muted small">{Hm.breadth(up, all.length - up)}</span>
        </div>
      </div>

      <div className="heat-bar">
        {zoom ? (
          <button className="link-btn" onClick={() => setZoom(null)}>← {Hm.allSectors}</button>
        ) : (
          <span className="muted small">{Hm.clickHint}</span>
        )}
        <div className="heat-scale" aria-label={Hm.scale}>
          {[["−3", STEPS[0][1]], ["−2", STEPS[1][1]], ["−1", STEPS[2][1]], ["0", "#3a3550"], ["+1", STEPS[5][1]], ["+2", STEPS[6][1]], ["+3", STEPS[7][1]]].map(([l, c]) => (
            <span key={l}><i style={{ background: c }} />{l}</span>
          ))}
        </div>
      </div>

      {source === "demo" && <div className="hint-box" style={{ marginBottom: 10 }}>{Hm.demo}</div>}

      <div className="heat-wrap" ref={box} style={{ height: size.h }} onMouseLeave={() => setHover(null)}>
        <svg width={size.w} height={size.h} role="img" aria-label={Hm.title}>
          {tiles.map((n) =>
            n.type === "sector" ? (
              <g key={"s" + n.key} className="heat-sector" onClick={() => setZoom(zoom ? null : n.key)}>
                <rect x={n.x} y={n.y} width={n.w} height={n.h} fill="var(--bg0)" />
                <text x={n.x + 5} y={n.y + 13} className="heat-sec-label">
                  {n.w > 90 ? (SP_SECTORS[n.key][lang] || SP_SECTORS[n.key].cz) : ""}{n.w > 170 && Number.isFinite(n.change) ? `  ${fmtPct(n.change, lang, 2)}` : ""}
                </text>
              </g>
            ) : (
              <g key={n.key} onMouseEnter={() => setHover(n)} onClick={() => onOpen({ ticker: n.ticker, symbol: n.ticker, name: n.ticker, currency: "USD" }, quotes[n.ticker])} className="heat-tile">
                <rect x={n.x + 1} y={n.y + 1} width={Math.max(0, n.w - 2)} height={Math.max(0, n.h - 2)} rx="3" fill={colorFor(quotes[n.ticker]?.changePct)} stroke={hover?.key === n.key ? "#fff" : "none"} strokeWidth="1.5" />
                {n.w > 34 && n.h > 18 && (
                  <text x={n.x + n.w / 2} y={n.y + n.h / 2 - (n.h > 38 ? 4 : -4)} textAnchor="middle" className="heat-tk" style={{ fontSize: Math.min(18, Math.max(10, Math.sqrt(n.w * n.h) / 7)) }}>{n.ticker}</text>
                )}
                {n.w > 44 && n.h > 38 && (
                  <text x={n.x + n.w / 2} y={n.y + n.h / 2 + 13} textAnchor="middle" className="heat-pct">{fmtPct(quotes[n.ticker]?.changePct, lang, 2)}</text>
                )}
              </g>
            )
          )}
        </svg>
        {hover && h && (
          <div className="heat-tip" style={{ left: Math.min(size.w - 190, Math.max(0, hover.x + hover.w / 2 - 90)), top: Math.max(0, hover.y - 64) }}>
            <b>{hover.ticker}</b> · {SP_SECTORS[hover.sector][lang] || SP_SECTORS[hover.sector].cz}
            <div>{h.price?.toFixed(2)} $ <span className={h.changePct > 0 ? "up" : h.changePct < 0 ? "down" : ""}>{fmtPct(h.changePct, lang, 2)}</span></div>
          </div>
        )}
      </div>
      <p className="muted tiny" style={{ marginTop: 8 }}>{Hm.note(SP500.length)}</p>
    </section>
  );
}
