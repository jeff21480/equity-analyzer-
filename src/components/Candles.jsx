// Mini candlestick chart for table rows. candles: [[o, h, l, c], …]
export default function Candles({ candles: raw, width = 110, height = 30, max = 11 }) {
  if (!raw || raw.length < 2) return <span className="spark-empty">—</span>;
  // merge neighbouring days so the mini chart stays readable
  const n = Math.ceil(raw.length / max);
  const candles = [];
  for (let i = 0; i < raw.length; i += n) {
    const g = raw.slice(i, i + n);
    candles.push([g[0][0], Math.max(...g.map((c) => c[1])), Math.min(...g.map((c) => c[2])), g[g.length - 1][3]]);
  }
  const lo = Math.min(...candles.map((c) => c[2])), hi = Math.max(...candles.map((c) => c[1]));
  const span = hi - lo || 1;
  const step = width / candles.length;
  const bw = Math.max(1.5, step * 0.6);
  const y = (v) => 1 + (1 - (v - lo) / span) * (height - 2);
  return (
    <svg className="candles" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {candles.map(([o, h, l, c], i) => {
        const x = i * step + step / 2;
        const up = c >= o;
        return (
          <g key={i} className={up ? "cu" : "cd"}>
            <line x1={x} x2={x} y1={y(h)} y2={y(l)} />
            <rect x={x - bw / 2} y={y(Math.max(o, c))} width={bw} height={Math.max(1, Math.abs(y(o) - y(c)))} />
          </g>
        );
      })}
    </svg>
  );
}
