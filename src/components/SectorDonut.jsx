import { useState } from "react";
import { sectorLabel } from "../lib/sectors.js";
import { fmtMoney, fmtPct } from "../lib/format.js";
import Donut from "./Donut.jsx";

// rows (optional): positions with { ticker, name, sector, valueAcc } – clicking a sector lists its stocks
export default function SectorDonut({ data, rows = [], currency, lang, title }) {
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
        totalLabel={lang === "en" ? "Total" : "Celkem"}
        otherLabel={lang === "en" ? "Other" : "Ostatní"}
        onPick={rows.length ? (p) => setPick(pick === p.key ? null : p.key) : undefined}
      />
      {rows.length > 0 && !pick && <p className="muted tiny" style={{ marginTop: 6 }}>{lang === "en" ? "Tap a sector to see its stocks." : "Klepnutím na sektor zobrazíte jeho akcie."}</p>}
      {inSector.length > 0 && (
        <div className="sd-list">
          <div className="sd-head"><b>{sectorLabel(pick, lang)}</b><button className="wl-x" onClick={() => setPick(null)} aria-label="×">×</button></div>
          <ul>
            {inSector.map((r) => (
              <li key={r.brokerSymbol || r.ticker}><b>{r.ticker}</b><span className="muted small">{r.name}</span><span className="sd-v">{fmtPct((r.valueAcc / total) * 100, lang, 1, false)}</span><span className="muted small sd-m">{fmtMoney(r.valueAcc, currency, lang, 0)}</span></li>
            ))}
          </ul>
          {pick === "unknown" && <p className="muted tiny">{lang === "en" ? "Set the sector in the broker's positions table (Sector column)." : "Sektor nastavíte v tabulce pozic u brokera (sloupec Sektor)."}</p>}
        </div>
      )}
    </div>
  );
}
