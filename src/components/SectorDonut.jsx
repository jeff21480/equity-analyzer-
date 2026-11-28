import { useState } from "react";
import { sectorLabel } from "../lib/sectors.js";
import { fmtMoney, fmtPct } from "../lib/format.js";

// Categorical palette (validated against the app's dark surface).
const COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef"];
const OTHER = "#6b6880";
const MAX_SLICES = 7;

function arc(cx, cy, r0, r1, a0, a1) {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
  return `M${x0} ${y0} A${r1} ${r1} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 ${large} 0 ${x3} ${y3} Z`;
}

export default function SectorDonut({ data, currency, lang, title }) {
  const [hover, setHover] = useState(null);
  if (!data.length) return null;

  let slices = [...data].sort((a, b) => b.value - a.value).map((d, i) => ({ ...d, label: sectorLabel(d.key, lang), color: COLORS[i] }));
  if (slices.length > MAX_SLICES) {
    const rest = slices.slice(MAX_SLICES - 1);
    slices = slices.slice(0, MAX_SLICES - 1);
    slices.push({
      key: "other",
      label: lang === "en" ? "Other" : "Ostatní",
      value: rest.reduce((s, d) => s + d.value, 0),
      pct: rest.reduce((s, d) => s + d.pct, 0),
      color: OTHER,
    });
  }
  const total = slices.reduce((s, d) => s + d.value, 0);

  const size = 220, cx = 110, cy = 110, r1 = 100, r0 = 66;
  let a = 0;
  const paths = slices.map((s) => {
    const a0 = a;
    const a1 = a + (s.value / total) * Math.PI * 2;
    a = a1;
    const full = slices.length === 1;
    const mid = (a0 + a1) / 2, rm = (r0 + r1) / 2;
    return {
      ...s,
      d: full ? null : arc(cx, cy, r0, r1, a0, Math.max(a0, a1 - 0.0001)),
      lx: full ? cx : cx + rm * Math.sin(mid),
      ly: full ? cy - rm : cy - rm * Math.cos(mid),
    };
  });
  const h = hover != null ? paths[hover] : null;

  return (
    <div className="donut">
      {title && <h3 className="card-title">{title}</h3>}
      <div className="donut-body">
        <svg viewBox={`0 0 ${size} ${size}`} className="donut-svg" role="img" aria-label={title || "Sektory"}>
          {paths.map((p, i) =>
            p.d ? (
              <path
                key={p.key}
                d={p.d}
                fill={p.color}
                stroke="var(--surface)"
                strokeWidth="2"
                opacity={hover == null || hover === i ? 1 : 0.45}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setHover(hover === i ? null : i)}
              />
            ) : (
              <circle key={p.key} cx={cx} cy={cy} r={(r0 + r1) / 2} fill="none" stroke={p.color} strokeWidth={r1 - r0} />
            )
          )}
          {paths.map((p) =>
            p.pct >= 6 ? (
              <text key={"l" + p.key} x={p.lx} y={p.ly + 4} textAnchor="middle" className="donut-slice-label" pointerEvents="none">
                {Math.round(p.pct)} %
              </text>
            ) : null
          )}
          <text x={cx} y={cy - 6} textAnchor="middle" className="donut-center-label">
            {h ? h.label : lang === "en" ? "Total" : "Celkem"}
          </text>
          <text x={cx} y={cy + 16} textAnchor="middle" className="donut-center-value">
            {h ? fmtPct(h.pct, lang, 1, false) : fmtMoney(total, "", lang, 0)}
          </text>
        </svg>
        <ul className="legend">
          {paths.map((p, i) => (
            <li
              key={p.key}
              className={hover === i ? "active" : ""}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <span className="legend-rank">{p.key === "other" ? "" : i + 1}</span>
              <span className="swatch" style={{ background: p.color }} />
              <span className="legend-label">{p.label}<span className="legend-bar"><span style={{ width: `${(p.pct / paths[0].pct) * 100}%`, background: p.color }} /></span></span>
              <span className="legend-pct">{fmtPct(p.pct, lang, 1, false)}</span>
              <span className="legend-val">{fmtMoney(p.value, currency, lang, 0)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
