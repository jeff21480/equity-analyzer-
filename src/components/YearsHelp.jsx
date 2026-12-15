// "📅 Jak nahrát další roky?" – per broker: how to upload several years of history.
import { brokerById } from "../brokers/index.js";
import { sk } from "../lib/tr.js";

export default function YearsHelp({ ids, lang, onUpload, busy, onClose }) {
  const cz = lang !== "en";
  const list = ids.map(brokerById).filter((b) => b?.years);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card years-help" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="section-head">
          <h2 style={{ fontSize: 18 }}>📅 {cz ? sk("Jak nahrát více let historie") : "How to upload several years"}</h2>
          <button className="wl-x" onClick={onClose} aria-label={cz ? sk("Zavřít") : "Close"}>×</button>
        </div>
        <p className="small muted">{cz ? sk("Čím delší historii nahrajete, tím přesnější budou nákupní ceny, uzavřené obchody, dividendy i podklady k daním.") : "The longer the history, the more accurate purchase prices, closed trades, dividends and tax data."}</p>
        {list.map((b) => (
          <div key={b.id} className="yh-item">
            <h3>{b.name}</h3>
            <p>{cz ? sk(b.years.cz) : b.years.en}</p>
            {onUpload && b.id !== "degiro" && <button className="pfs-up-btn" disabled={busy} onClick={() => { onClose(); onUpload(b.id); }}>📄 {cz ? sk`Nahrát výpisy ${b.name}` : `Upload ${b.name} statements`}</button>}
          </div>
        ))}
      </div>
    </div>
  );
}
