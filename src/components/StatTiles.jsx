import { fmtMoney, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";

export default function StatTiles({ total, ccy, lang, t, compact = false }) {
  return (
    <div className={`tiles ${compact ? "compact" : ""}`}>
      <div className="tile">
        <div className="tile-label">{t.totalValue}</div>
        <div className="tile-value">{fmtMoney(total.value, ccy, lang, 0)}</div>
        <div className="tile-sub">{t.invested}: {fmtMoney(total.invested, ccy, lang, 0)}</div>
      </div>
      <div className="tile">
        <div className="tile-label">{t.today}</div>
        <div className={`tile-value ${tone(total.day)}`}>{fmtSignedMoney(total.day, ccy, lang, 0)}</div>
        <div className={`tile-sub ${tone(total.dayPct)}`}>{fmtPct(total.dayPct, lang)}</div>
      </div>
      <div className="tile">
        <div className="tile-label">{t.totalPl}</div>
        <div className={`tile-value ${tone(total.pl)}`}>{fmtSignedMoney(total.pl, ccy, lang, 0)}</div>
        <div className={`tile-sub ${tone(total.plPct)}`}>{fmtPct(total.plPct, lang)}</div>
      </div>
    </div>
  );
}
