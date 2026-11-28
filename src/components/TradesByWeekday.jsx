import { fmtSignedMoney, tone } from "../lib/format.js";
import { tradeDir } from "./TradesByStock.jsx";

const L = {
  cz: { title: "Výsledek podle dnů v týdnu", note: "Den podle data otevření obchodu (kde chybí, podle uzavření).", day: "Den", pl: "Zisk / ztráta", n: "Obchodů", chart: "Long vs. short podle dnů", long: "Long", short: "Short",
    days: ["Pondělí", "Úterý", "Středa", "Čtvrtek", "Pátek", "Sobota", "Neděle"], sh: ["po", "út", "st", "čt", "pá", "so", "ne"], best: "Nejlepší den" },
  en: { title: "Result by weekday", note: "Day of the trade's open date (close date where missing).", day: "Day", pl: "P/L", n: "Trades", chart: "Long vs. short by weekday", long: "Long", short: "Short",
    days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], sh: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], best: "Best day" },
};

export default function TradesByWeekday({ trades, ccy, lang }) {
  const T = L[lang] || L.cz;
  const d = Array.from({ length: 7 }, () => ({ all: 0, long: 0, short: 0, n: 0 }));
  for (const t of trades) {
    const when = t.openTime || t.closeTime;
    if (!when || !Number.isFinite(t.pl)) continue;
    const i = (new Date(when).getDay() + 6) % 7;
    d[i].all += t.pl; d[i].n++;
    d[i][tradeDir(t)] += t.pl;
  }
  if (!d.some((x) => x.n)) return null;
  const anyShort = trades.some((t) => tradeDir(t) === "short");
  const max = Math.max(1, ...d.flatMap((x) => [Math.abs(x.long), Math.abs(x.short)]));
  const W = 560, H = 270, mid = 125, half = 100;
  const slot = (W - 20) / 7;
  const bw = anyShort ? slot * 0.28 : slot * 0.45;
  const sm = (v) => fmtSignedMoney(v, ccy, lang, 0);
  const bar = (x, v, cls) => {
    const h = (Math.abs(v) / max) * half;
    return <rect x={x} y={v >= 0 ? mid - h : mid} width={bw} height={Math.max(1.5, h)} rx="4" className={`${cls} ${v >= 0 ? "pos" : "neg"}`}><title>{sm(v)}</title></rect>;
  };
  return (
    <div className="tbw">
      <h4 className="mini-title">{T.title}</h4>
      <div className="tbw-grid">
        <div className="panel">
          <table className="tbw-table">
            <thead><tr><th>{T.day}</th><th className="num">{T.n}</th><th className="num">{T.pl}</th></tr></thead>
            <tbody>
              {d.map((x, i) => (
                <tr key={i}><td>{T.days[i]}</td><td className="num muted">{x.n || "—"}</td><td className={`num strong ${tone(x.all)}`}>{x.n ? sm(x.all) : "—"}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="muted tiny" style={{ marginBottom: 0 }}>{T.note}</p>
        </div>
        <div className="panel">
          <div className="tbw-chead">
            <span className="muted small">{T.chart}</span>
            <span className="tbw-legend">{anyShort && <>L = {T.long} · S = {T.short}</>}<i className="lg" />{lang === "en" ? "Profit" : "Zisk"}<i className="sg" />{lang === "en" ? "Loss" : "Ztráta"}</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="tbw-svg">
            <line x1="10" x2={W - 10} y1={mid} y2={mid} className="tbw-axis" />
            {d.map((x, i) => {
              const cx = 10 + slot * i + slot / 2;
              return (
                <g key={i}>
                  {anyShort ? <>{bar(cx - bw - 2, x.long, "lb")}{bar(cx + 2, x.short, "sb")}</> : bar(cx - bw / 2, x.long, "lb")}
                  <text x={cx} y={H - 8} textAnchor="middle" className="tbw-lbl">{T.sh[i]}</text>
                  {anyShort && <><text x={cx - bw / 2 - 2} y={H - 26} textAnchor="middle" className="tbw-ls">L</text><text x={cx + bw / 2 + 2} y={H - 26} textAnchor="middle" className="tbw-ls">S</text></>}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
