import { useState } from "react";
import EarningsReport from "./EarningsReport.jsx";
import { earnSummary } from "../lib/earnSummary.js";
import { sk } from "../lib/tr.js";

// Home screen: "📊 Nové výsledky" – fresh quarterly results of held / watched stocks with a short summary.
// items: [{ key, symbol, ticker, name, le }]; a closed one counts as seen (the Události badge goes off too).
export default function EarnAlerts({ items, onClose, onCloseAll, onOpen, lang }) {
  const [open, setOpen] = useState(null);
  if (!items.length) return null;
  const en = lang === "en";
  return (
    <section className="card earn-al" aria-live="polite">
      <div className="earn-al-h">
        <h3 className="card-title">📊 {en ? "New quarterly results" : sk("Nové kvartální výsledky")}</h3>
        {items.length > 1 && <button className="btn secondary small" onClick={onCloseAll}>{en ? "Dismiss all" : sk("Zavřít vše")}</button>}
      </div>
      {items.map((it) => {
        const s = earnSummary(it.le);
        return (
          <div key={it.key} className={`earn-al-i ${s?.verdict || ""}`}>
            <button className="earn-al-x" onClick={() => onClose(it.key)} aria-label={en ? "Dismiss" : sk("Zavřít")}>✕</button>
            <div className="earn-al-t"><b>{it.ticker}</b>{it.name && it.name !== it.ticker ? <span className="muted"> {it.name}</span> : null} · {en ? "results" : sk("výsledky")} {s?.q}</div>
            <div className="earn-al-v">{en ? s?.head : sk(s?.head || "")}</div>
            <p className="earn-al-b">{s?.text}</p>
            <div className="earn-al-a">
              <button className="btn secondary small" onClick={() => setOpen(open === it.key ? null : it.key)}>{open === it.key ? (en ? "Hide report ▴" : sk("Skrýt rozbor ▴")) : (en ? "Full report ▾" : sk("Celý rozbor ▾"))}</button>
              <button className="btn secondary small" onClick={() => onOpen(it)}>{en ? "Open stock →" : sk("Detail akcie →")}</button>
            </div>
            {open === it.key && <div className="er-inline"><EarningsReport symbol={it.symbol || it.ticker} lang={lang} /></div>}
          </div>
        );
      })}
      <p className="muted tiny" style={{ margin: "6px 0 0" }}>{en ? "Actual numbers vs. analysts' estimates (Finnhub). Not investment advice." : sk("Skutečná čísla oproti odhadům analytiků (Finnhub). Nejde o investiční doporučení.")}</p>
    </section>
  );
}
