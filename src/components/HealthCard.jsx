import { portfolioHealth, RISK_LABELS } from "../lib/risk.js";
import { fmtNum, fmtPct } from "../lib/format.js";
import { sectorLabel } from "../lib/sectors.js";

// 1–10 scale: red → amber → green
function scoreColor(s) {
  if (s >= 7.5) return "var(--up)";
  if (s >= 5) return "var(--warn)";
  return "var(--down)";
}

export default function HealthCard({ rows, sectors, lang, t }) {
  const h = portfolioHealth(rows, sectors);
  if (!h) return null;
  const R = t.risk;
  const risky = [...rows].filter((r) => r.risk >= 4).sort((a, b) => b.valueAcc - a.valueAcc);

  const factorText = (f) => {
    switch (f.id) {
      case "risk": return R.fRisk(fmtNum(f.value, lang, 1));
      case "single": return R.fSingle(f.ticker, fmtPct(f.value, lang, 1, false));
      case "sector": return R.fSector(sectorLabel(f.sector, lang), fmtPct(f.value, lang, 1, false));
      case "count": return R.fCount(f.value);
      case "highRisk": return R.fHighRisk(fmtPct(f.value, lang, 1, false));
      default: return "";
    }
  };

  return (
    <div className="health">
      <h3 className="card-title">{R.title}</h3>
      <div className="health-score">
        <span className="score-num" style={{ color: scoreColor(h.score) }}>{fmtNum(h.score, lang, 1)}</span>
        <span className="score-of">/ 10</span>
        <span className="score-label" style={{ color: scoreColor(h.score) }}>
          {h.score >= 7.5 ? R.good : h.score >= 5 ? R.ok : R.bad}
        </span>
      </div>
      <div className="scale" role="img" aria-label={`${R.title}: ${h.score} / 10`}>
        <div className="scale-bar" />
        <div className="scale-marker" style={{ left: `${((h.score - 1) / 9) * 100}%` }} />
        <div className="scale-ticks">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <span key={n}>{n}</span>)}
        </div>
      </div>
      <div className="muted small" style={{ marginTop: 8 }}>
        {R.avgRisk}: <b>{fmtNum(h.weightedRisk, lang, 1)} / 5</b> ({RISK_LABELS[lang][Math.round(h.weightedRisk)]})
      </div>
      <ul className="factors">
        {h.factors.filter((f) => f.penalty > 0.05).map((f) => (
          <li key={f.id}><span className="down">−{fmtNum(f.penalty, lang, 1)}</span> {factorText(f)}</li>
        ))}
        {h.factors.every((f) => f.penalty <= 0.05) && <li className="up">{R.allGood}</li>}
      </ul>
      {risky.length > 0 && (
        <>
          <h4 className="mini-title">{R.riskyList}</h4>
          <div className="chips">
            {risky.map((r) => (
              <span key={r.brokerSymbol || r.ticker} className={`risk-chip r${r.risk}`}>{r.ticker} · {r.risk}/5</span>
            ))}
          </div>
        </>
      )}
      <p className="muted tiny" style={{ marginTop: 10 }}>{R.disclaimer}</p>
    </div>
  );
}
