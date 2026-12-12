import { useState } from "react";
import { sectorLabel, SECTORS } from "../lib/sectors.js";
import { fmtMoney, fmtPct } from "../lib/format.js";
import Donut from "./Donut.jsx";
import { sk } from "../lib/tr.js";

// rows (optional): positions with { ticker, name, sector, valueAcc } – clicking a sector lists its stocks
export default function SectorDonut({ data, rows = [], currency, lang, title, onSectorChange }) {
  const [pick, setPick] = useState(null);
  if (!data.length) return null;
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const inSector = pick && pick !== "cash" ? rows.filter((r) => r.sector === pick).sort((a, b) => b.valueAcc - a.valueAcc) : [];
  return (
    <div className="donut">
      {title && <h3 className="card-title">{title}</h3>}
      <Donut
        items={data.map((d) => ({ key: d.key, label: sectorLabel(d.key, lang), value: d.value }))}
        currency={currency} lang={lang}
        totalLabel={lang === "en" ? "Total" : sk("Celkem")}
        otherLabel={lang === "en" ? "Other" : sk("Ostatní")}
        onPick={rows.length ? (p) => setPick(pick === p.key ? null : p.key) : undefined}
      />
      {rows.length > 0 && !pick && <p className="muted tiny" style={{ marginTop: 6 }}>{lang === "en" ? "Tap a sector to see its stocks." : sk("Klepnutím na sektor zobrazíte jeho akcie.")}</p>}
      {inSector.length > 0 && (
        <div className="sd-list">
          <div className="sd-head"><b>{sectorLabel(pick, lang)}</b><button className="wl-x" onClick={() => setPick(null)} aria-label="×">×</button></div>
          <ul>
            {inSector.map((r) => (
              <li key={r.brokerSymbol || r.ticker}><b>{r.ticker}</b><span className="muted small">{r.name}</span><span className="sd-v">{fmtPct((r.valueAcc / total) * 100, lang, 1, false)}</span><span className="muted small sd-m">{fmtMoney(r.valueAcc, currency, lang, 0)}</span>
                {onSectorChange && (
                  <select className="sd-sel" value={r.sector} onChange={(e) => onSectorChange(r.brokerSymbol || r.ticker, e.target.value)} aria-label={lang === "en" ? "Sector" : sk("Sektor")}>
                    {Object.keys(SECTORS).filter((k) => k !== "cash").map((k) => <option key={k} value={k}>{sectorLabel(k, lang)}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
          {pick === "unknown" && <p className="muted tiny">{lang === "en" ? "Pick the right sector for each stock above – it is saved to your account." : sk("U každé akcie vyberte správný sektor – uloží se do vašeho účtu.")}</p>}
        </div>
      )}
    </div>
  );
}
