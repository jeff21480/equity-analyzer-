import { brokerColor, periodOf } from "../lib/brokerUi.js";
import { fmtMoney } from "../lib/format.js";
import { sk } from "../lib/tr.js";

// Coloured header that makes it obvious which broker's statement is shown.
export default function BrokerBanner({ id, name, acc, kicker, lang, t, children, extra }) {
  return (
    <div className="bk-banner" style={{ "--bk": brokerColor(id) }}>
      <span className="bk-mono" aria-hidden="true">{name.charAt(0)}</span>
      <div className="bk-main">
        <div className="bk-kicker">{kicker}</div>
        <h2 className="bk-name">{name}</h2>
        <div className="bk-meta">
          {extra}
          {periodOf(acc.fileName) && <span>📅 {lang === "en" ? "Period" : sk("Období")}: <b>{periodOf(acc.fileName)}</b></span>}
          {acc.reportDate && <span>🕒 {t.reportDate}: <b>{new Date(acc.reportDate).toLocaleDateString(lang === "en" ? "en-US" : sk("cs-CZ"))}</b></span>}
          <span>💱 {t.accountCcy}: <b>{acc.accountCurrency}</b></span>
          {acc.cash && Object.entries(acc.cash).filter(([, v]) => v > 0).map(([c, v]) => (
            <span key={c}>💵 {t.cash}: <b>{fmtMoney(v, c, lang, 0)}</b></span>
          ))}
          {acc.fileName && <span className="bk-file" title={acc.fileName}>📄 {acc.fileName}</span>}
        </div>
      </div>
      {children && <div className="bk-actions">{children}</div>}
    </div>
  );
}
