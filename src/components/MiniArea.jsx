let uid = 0;
// Yahoo-style mini chart: line with a soft filled area and a dotted baseline
// (the first value of the period). Green above the baseline, red below.
export default function MiniArea({ values, width = 120, height = 38, baseline }) {
  const vals = (values || []).filter(Number.isFinite);
  if (vals.length < 2) return <span className="spark-empty">—</span>;
  const base = Number.isFinite(baseline) ? baseline : vals[0];
  const min = Math.min(...vals, base), max = Math.max(...vals, base);
  const span = max - min || 1;
  const pad = 2;
  const x = (i) => (i / (vals.length - 1)) * width;
  const y = (v) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const up = vals[vals.length - 1] >= base;
  const color = up ? "#3ddc84" : "#ff5c6c";
  const line = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const id = `ma${++uid}`;
  return (
    <svg className="mini-area" width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.45" />
          <stop offset="1" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={`${line}L${width},${height}L0,${height}Z`} fill={`url(#${id})`} />
      <line x1="0" x2={width} y1={y(base)} y2={y(base)} stroke="rgba(255,255,255,.45)" strokeWidth="1" strokeDasharray="1.5 3" />
      <path d={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
