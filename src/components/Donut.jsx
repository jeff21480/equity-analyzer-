import { useState } from "react";
import { fmtMoney, fmtPct } from "../lib/format.js";

// Validated categorical palette (dark surface).
export const DONUT_COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef"];
const OTHER = "#6b6880";
const CASH = "#a3b1c2"; // neutral grey-blue for cash

function arc(cx, cy, r0, r1, a0, a1) {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
  return `M${x0} ${y0} A${r1} ${r1} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 ${large} 0 ${x3} ${y3} Z`;
}

// Generic donut: items [{key, label, value}], sorted largest → smallest, legend under the ring.
const EXTRA = [...DONUT_COLORS, "#2ec4d6", "#c96bd8", "#8aa83a", "#d65a4a", "#4a7bd6"];
export default function Donut({ items, currency, lang, totalLabel, otherLabel, maxSlices = 12, valueDigits = 0, onPick }) {
  const [hover, setHover] = useState(null);
  const clean = items.filter((d) => Number.isFinite(d.value) && d.value > 0);
  if (!clean.length) return null;
  const sum = clean.reduce((s, d) => s + d.value, 0);
  let slices = [...clean].sort((a, b) => b.value - a.value).map((d, i) => ({ ...d, pct: (d.value / sum) * 100 }));
  let ci = 0;
  slices = slices.map((d) => ({ ...d, color: d.key === "cash" ? CASH : EXTRA[ci++ % EXTRA.length] }));
  if (slices.length > maxSlices) {
    const rest = slices.slice(maxSlices - 1);
    slices = slices.slice(0, maxSlices - 1);
    const v = rest.reduce((s, d) => s + d.value, 0);
    slices.push({ key: "__other", label: `${otherLabel}: ${rest.map((x) => x.label).join(", ")}`, value: v, pct: (v / sum) * 100, color: OTHER });
  }

  const size = 260, cx = 130, cy = 130, r1 = 112, r0 = 72;
  const gap = slices.length > 1 ? 0.012 : 0;
  let a = 0;
  const paths = slices.map((s) => {
    const a0 = a, a1 = a + (s.value / sum) * Math.PI * 2;
    a = a1;
    const mid = (a0 + a1) / 2, rm = (r0 + r1) / 2;
    return {
      ...s,
      d: slices.length === 1 ? null : arc(cx, cy, r0, r1, a0 + gap, Math.max(a0 + gap, a1 - gap)),
      dx: Math.sin(mid) * 7, dy: -Math.cos(mid) * 7,
      lx: cx + rm * Math.sin(mid), ly: cy - rm * Math.cos(mid),
    };
  });
  const h = hover != null ? paths[hover] : null;

  return (
    <div className="donut2">
      <svg viewBox={`0 0 ${size} ${size}`} className="donut2-svg" role="img" aria-label={totalLabel}>
        <defs>
          {paths.map((p, i) => (
            <radialGradient key={i} id={`dg-${p.key}-${i}`} cx={cx} cy={cy} r={r1} gradientUnits="userSpaceOnUse">
              <stop offset={r0 / r1} stopColor={p.color} stopOpacity="0.78" />
              <stop offset="1" stopColor={p.color} />
            </radialGradient>
          ))}
        </defs>
        <circle cx={cx} cy={cy} r={(r0 + r1) / 2} fill="none" stroke="rgba(255,255,255,.04)" strokeWidth={r1 - r0 + 14} />
        {paths.map((p, i) =>
          p.d ? (
            <path key={p.key} d={p.d} fill={`url(#dg-${p.key}-${i})`}
              transform={hover === i ? `translate(${p.dx} ${p.dy})` : undefined}
              className={`donut2-slice ${hover != null && hover !== i ? "dim" : ""}`}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
              onClick={() => { setHover(hover === i ? null : i); onPick?.(p); }} />
          ) : (
            <circle key={p.key} cx={cx} cy={cy} r={(r0 + r1) / 2} fill="none" stroke={p.color} strokeWidth={r1 - r0} />
          )
        )}
        {paths.map((p, i) => p.pct >= 7 && (
          <text key={"l" + p.key} x={p.lx + (hover === i ? p.dx : 0)} y={p.ly + 4 + (hover === i ? p.dy : 0)} textAnchor="middle" className="donut2-pct" pointerEvents="none">{Math.round(p.pct)} %</text>
        ))}
        <text x={cx} y={cy - 12} textAnchor="middle" className="donut2-clabel">{h ? h.label : totalLabel}</text>
        <text x={cx} y={cy + 14} textAnchor="middle" className="donut2-cvalue">{fmtMoney(h ? h.value : sum, "", lang, valueDigits)}</text>
        <text x={cx} y={cy + 32} textAnchor="middle" className="donut2-cccy">{h ? fmtPct(h.pct, lang, 1, false) : currency}</text>
      </svg>
      <ul className="donut2-legend">
        {paths.map((p, i) => (
          <li key={p.key} className={hover === i ? "active" : ""} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => onPick?.(p)}>
            <span className="dl-rank" style={{ background: p.color }}>{p.key === "__other" ? "…" : i + 1}</span>
            <span className="dl-main">
              <span className="dl-top"><span className="dl-label">{p.label}</span><b className="dl-pct">{fmtPct(p.pct, lang, 1, false)}</b></span>
              <span className="dl-bar"><span style={{ width: `${(p.pct / paths[0].pct) * 100}%`, background: p.color }} /></span>
            </span>
            <span className="dl-val">{fmtMoney(p.value, currency, lang, valueDigits)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
