import { useEffect, useMemo, useRef, useState } from "react";
import { SP500, SP_SECTORS } from "../data/sp500.js";
import { squarify } from "../lib/treemap.js";
import { getQuotes } from "../data/provider.js";
import { fmtPct } from "../lib/format.js";
import { sk } from "../lib/tr.js";

// Diverging scale: vivid red ← dark neutral → vivid green, interpolated smoothly.
const NEUTRAL = "#2a2d36";
const STOPS = [
  [-3, "#f23645"], [-2, "#c62a3a"], [-1, "#8e2433"], [-0.2, "#4a2430"],
  [0, NEUTRAL],
  [0.2, "#1e4632"], [1, "#16753f"], [2, "#13a04f"], [3, "#1fc95f"],
];
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function colorFor(p) {
  if (!Number.isFinite(p)) return "#1c1e26";
  if (p <= STOPS[0][0]) return STOPS[0][1];
  if (p >= STOPS[STOPS.length - 1][0]) return STOPS[STOPS.length - 1][1];
  for (let i = 1; i < STOPS.length; i++) {
    const [p1, c1] = STOPS[i];
    if (p <= p1) {
      const [p0, c0] = STOPS[i - 1];
      const k = (p - p0) / (p1 - p0);
      const a = hex(c0), b = hex(c1);
      return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * k)).join(",")})`;
    }
  }
  return NEUTRAL;
}

// before the open / after the close: colour by the pre-market / after-hours move
const pct = (q) => (q?.ext && Number.isFinite(q.ext.changePct) ? q.ext.changePct : q?.changePct);

export default function Heatmap({ lang, t, onOpen }) {
  const Hm = t.heat;
  const [quotes, setQuotes] = useState({});
  const [source, setSource] = useState("demo");
  const [zoom, setZoom] = useState(null); // sector key
  const [hover, setHover] = useState(null);
  const [size, setSize] = useState({ w: 1000, h: 600 });
  const box = useRef(null);

  useEffect(() => {
    const load = () => getQuotes(SP500.map((s) => s[0]), {}, { bulk: true }).then((r) => { setQuotes(r.quotes); setSource(r.source); });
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
      for (const it of s.items) { const c = pct(quotes[it.ticker]); if (Number.isFinite(c)) { sum += c * it.value; w += it.value; } }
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

  const all = SP500.map(([tk]) => pct(quotes[tk])).filter(Number.isFinite);
  const up = all.filter((c) => c > 0).length;
  const avg = (() => {
    let w = 0, s = 0;
    for (const [tk, , cap] of SP500) { const c = pct(quotes[tk]); if (Number.isFinite(c)) { s += c * cap; w += cap; } }
    return w ? s / w : NaN;
  })();
  const h = hover ? quotes[hover.ticker] : null;
  const extList = Object.values(quotes).filter((q) => q?.ext);
  const extN = extList.length;
  const extSess = extN ? extList[0].ext.session : null;

  return (
    <section className="card">
      {extSess && <p className={`heat-ext ${extSess}`}>{extSess === "pre"
        ? (lang === "en" ? `🌅 Pre-market – colours show the move since yesterday's close (${extN} of ${SP500.length} stocks)` : sk`🌅 Před otevřením burzy – barvy ukazují pohyb od včerejšího závěru (${extN} z ${SP500.length} akcií)`)
        : (lang === "en" ? `🌙 After hours – colours show the move since today's close (${extN} of ${SP500.length} stocks)` : sk`🌙 Po zavření burzy – barvy ukazují pohyb od dnešního závěru (${extN} z ${SP500.length} akcií)`)}</p>}
      {zoom && <button className="link-btn" style={{ marginBottom: 8 }} onClick={() => setZoom(null)}>← {Hm.allSectors}</button>}
      <div className="heat-wrap" ref={box} style={{ height: size.h }} onMouseLeave={() => setHover(null)}>
        <svg className="hm-svg" width={size.w} height={size.h} role="img" aria-label={Hm.title}>
          {tiles.map((n) =>
            n.type === "sector" ? (
              <g key={"s" + n.key} className="heat-sector" onClick={() => setZoom(zoom ? null : n.key)}>
                <rect x={n.x} y={n.y} width={n.w} height={n.h} fill="#050508" />
                <text x={n.x + 5} y={n.y + 13} className="heat-sec-label">
                  {n.w > 90 ? (sk(SP_SECTORS[n.key][lang] || SP_SECTORS[n.key].cz)) : ""}{n.w > 170 && Number.isFinite(n.change) ? `  ${fmtPct(n.change, lang, 2)}` : ""}
                </text>
              </g>
            ) : (
              <g key={n.key} onMouseEnter={() => setHover(n)} onClick={() => onOpen({ ticker: n.ticker, symbol: n.ticker, name: n.ticker, currency: "USD" }, quotes[n.ticker])} className="heat-tile">
                <rect x={n.x + 1} y={n.y + 1} width={Math.max(0, n.w - 2)} height={Math.max(0, n.h - 2)} rx="3" fill={colorFor(pct(quotes[n.ticker]))} stroke={hover?.key === n.key ? "#fff" : "none"} strokeWidth="1.5" />
                {n.w > 34 && n.h > 18 && (
                  <text x={n.x + n.w / 2} y={n.y + n.h / 2 - (n.h > 38 ? 4 : -4)} textAnchor="middle" className="heat-tk" style={{ fontSize: Math.min(18, Math.max(10, Math.sqrt(n.w * n.h) / 7)) }}>{n.ticker}</text>
                )}
                {n.w > 44 && n.h > 38 && (
                  <text x={n.x + n.w / 2} y={n.y + n.h / 2 + 13} textAnchor="middle" className="heat-pct">{fmtPct(pct(quotes[n.ticker]), lang, 2)}</text>
                )}
              </g>
            )
          )}
        </svg>
        {hover && h && (
          <div className="heat-tip" style={{ left: Math.min(size.w - 190, Math.max(0, hover.x + hover.w / 2 - 90)), top: Math.max(0, hover.y - 64) }}>
            <b>{hover.ticker}</b> · {sk(SP_SECTORS[hover.sector][lang] || SP_SECTORS[hover.sector].cz)}
            {h.ext ? <>
              <div>{h.ext.session === "pre" ? (lang === "en" ? "Pre-market" : sk("Před otevřením")) : (lang === "en" ? "After hours" : sk("Po zavření"))}: {h.ext.price?.toFixed(2)} $ <span className={h.ext.changePct > 0 ? "up" : h.ext.changePct < 0 ? "down" : ""}>{fmtPct(h.ext.changePct, lang, 2)}</span></div>
              <div className="muted tiny">{h.ext.session === "pre" ? (lang === "en" ? "Yesterday's close" : sk("Včerejší závěr")) : (lang === "en" ? "Today's close" : sk("Dnešní závěr"))} {h.ext.base?.toFixed(2)} $</div>
            </> : <div>{h.price?.toFixed(2)} $ <span className={h.changePct > 0 ? "up" : h.changePct < 0 ? "down" : ""}>{fmtPct(h.changePct, lang, 2)}</span></div>}
          </div>
        )}
      </div>
    </section>
  );
}
