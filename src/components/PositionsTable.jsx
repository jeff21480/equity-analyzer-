import { useMemo, useState } from "react";
import { fmtMoney, fmtNum, fmtPct, fmtSignedMoney, tone, fmtQty } from "../lib/format.js";
import { SECTORS, sectorLabel } from "../lib/sectors.js";
import { RISK_LABELS } from "../lib/risk.js";
import { useLogos } from "../lib/useLogos.js";
import { quoteSymbol } from "../data/provider.js";
import TickerLogo from "./TickerLogo.jsx";
import { sk } from "../lib/tr.js";

const NUM_COLS = ["risk", "qty", "avgPrice", "price", "dayChangePct", "investedAcc", "valueAcc", "plAcc", "plPct", "weight"];

export default function PositionsTable({ rows, accCcy, lang, t, onSectorChange, onRiskChange, onAvgChange, onRemove, onOpen }) {
  const [sort, setSort] = useState({ key: "valueAcc", dir: -1 });
  const logos = useLogos(rows.map(quoteSymbol));

  const sorted = useMemo(() => {
    const k = sort.key;
    return [...rows].sort((a, b) => {
      const va = a[k], vb = b[k];
      if (typeof va === "string" || typeof vb === "string") return String(va).localeCompare(String(vb)) * sort.dir;
      const na = Number.isFinite(va) ? va : -Infinity, nb = Number.isFinite(vb) ? vb : -Infinity;
      return (na - nb) * sort.dir;
    });
  }, [rows, sort]);

  const th = (key, label) => (
    <th
      className={`${NUM_COLS.includes(key) ? "num" : ""} sortable ${sort.key === key ? "sorted" : ""}`}
      onClick={() => setSort((s) => ({ key, dir: s.key === key ? -s.dir : -1 }))}
    >
      {label}
      {sort.key === key ? (sort.dir < 0 ? " ↓" : " ↑") : ""}
    </th>
  );

  const c = t.cols;
  return (
    <div className="table-wrap">
      <table className="positions">
        <thead>
          <tr>
            {th("ticker", c.name)}
            {th("qty", c.qty)}
            {th("avgPrice", c.avg)}
            {th("price", c.price)}
            {th("dayChangePct", c.day)}
            {th("investedAcc", c.invested)}
            {th("valueAcc", c.value)}
            {th("plAcc", c.pl)}
            {th("plPct", c.plPct)}
            {th("weight", c.weight)}
            {th("sector", c.sector)}
            {th("risk", c.risk)}
            {onRemove && <th />}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.brokerSymbol || r.ticker}>
              <td>
                <div className={`name-cell ${onOpen ? "clickable" : ""}`} onClick={() => onOpen && onOpen({ ticker: r.ticker, symbol: quoteSymbol(r), name: r.name, currency: r.currency, category: r.category })}>
                  <TickerLogo ticker={r.ticker} name={r.name} url={logos[quoteSymbol(r)]} size={28} />
                  <div>
                    <div className="tk wl-company">{r.ticker}</div>
                    <div className="sub">{r.name}</div>
                  </div>
                </div>
              </td>
              <td className="num">{fmtQty(r.qty, lang, 4)}</td>
              <td className="num">
                {Number.isFinite(r.avgPrice) || !onAvgChange ? (
                  fmtMoney(r.avgPrice, r.currency, lang)
                ) : (
                  <input
                    className="avg-input"
                    inputMode="decimal"
                    placeholder={t.fillAvg}
                    onKeyDown={(e) => e.key === "Enter" && onAvgChange(r.brokerSymbol || r.ticker, e.currentTarget.value)}
                    onBlur={(e) => e.currentTarget.value && onAvgChange(r.brokerSymbol || r.ticker, e.currentTarget.value)}
                  />
                )}
              </td>
              <td className="num">{fmtMoney(r.price, r.currency, lang)}</td>
              <td className={`num ${tone(r.dayChangePct)}`}>{fmtPct(r.dayChangePct, lang)}</td>
              <td className="num">{fmtMoney(r.investedAcc, accCcy, lang, 0)}</td>
              <td className="num strong">{fmtMoney(r.valueAcc, accCcy, lang, 0)}</td>
              <td className={`num ${tone(r.plAcc)}`}>{fmtSignedMoney(r.plAcc, accCcy, lang, 0)}</td>
              <td className={`num ${tone(r.plPct)}`}>{fmtPct(r.plPct, lang)}</td>
              <td className="num">{fmtPct(r.weight, lang, 1, false)}</td>
              <td>
                {onSectorChange ? (
                  <select
                    className="sector-select"
                    value={r.sector}
                    onChange={(e) => onSectorChange(r.brokerSymbol || r.ticker, e.target.value)}
                  >
                    {Object.keys(SECTORS).map((k) => (
                      <option key={k} value={k}>{sectorLabel(k, lang)}</option>
                    ))}
                  </select>
                ) : (
                  sectorLabel(r.sector, lang)
                )}
              </td>
              <td>
                {onRiskChange ? (
                  <select
                    className={`risk-select r${r.risk}`}
                    value={r.risk}
                    title={sk(RISK_LABELS[lang] || RISK_LABELS.cz)[r.risk]}
                    onChange={(e) => onRiskChange(r.brokerSymbol || r.ticker, e.target.value)}
                  >
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} – {sk(RISK_LABELS[lang] || RISK_LABELS.cz)[n]}</option>)}
                  </select>
                ) : (
                  <span className={`risk-chip r${r.risk}`}>{r.risk}/5</span>
                )}
              </td>
              {onRemove && (
                <td>
                  <button className="mini danger" onClick={() => onRemove(r)}>{t.remove}</button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
