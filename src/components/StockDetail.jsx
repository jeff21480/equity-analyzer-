import { useEffect, useState } from "react";
import { exchangeOf, getStats, newsLinks } from "../data/provider.js";
import { stockHealth, vsSector } from "../lib/stockHealth.js";
import { sectorOf, sectorLabel } from "../lib/sectors.js";
import { fmtMoney, fmtNum, fmtPct, tone } from "../lib/format.js";
import PriceChart from "./PriceChart.jsx";
import TickerLogo from "./TickerLogo.jsx";

function scoreColor(s) {
  if (!Number.isFinite(s)) return "var(--muted)";
  if (s >= 7) return "var(--up)";
  if (s >= 4.5) return "var(--warn)";
  return "var(--down)";
}

// Stock analysis panel: price + chart, company health 0–10, valuation and profitability.
export default function StockDetail({ stock, quote, inWatch, onToggleWatch, onValuate, onClose, lang, t }) {
  const D = t.detail;
  const [stats, setStats] = useState(null);
  const [full, setFull] = useState(false);
  const sym = stock.symbol || stock.ticker;
  const sector = sectorOf(sym, {}, stock.category);
  const price = quote?.price;
  const ccy = quote?.currency || stock.currency || "USD";

  useEffect(() => {
    setStats(null);
    getStats(sym, price).then(setStats);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sym]);

  useEffect(() => {
    const esc = (e) => e.key === "Escape" && (full ? setFull(false) : onClose());
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [full, onClose]);

  const h = stockHealth(stats, sector);
  const total = h?.total;
  const R = 46, CIRC = 2 * Math.PI * R;

  const metric = (label, value, fmt, key, lowerBetter, tip) => {
    const vs = key ? vsSector(value, key, sector, lowerBetter) : null;
    return (
      <div className="m-tile" title={tip}>
        <div className="m-label">{label}</div>
        <div className="m-value">{Number.isFinite(value) ? fmt(value) : "—"}</div>
        {vs && vs.label !== "same" && <div className={`m-vs ${vs.label}`}>{vs.label === "better" ? D.better : D.worse}</div>}
        {vs && vs.label === "same" && <div className="m-vs same">{D.same}</div>}
      </div>
    );
  };
  const x = (v) => `${fmtNum(v, lang, 1)}×`;
  const p = (v) => fmtPct(v, lang, 1, false);
  const money = (v) => fmtMoney(v, ccy, lang);

  return (
    <div className="modal-backdrop detail-backdrop" onClick={onClose}>
      <div className="detail card" role="dialog" aria-modal="true" aria-label={stock.name || stock.ticker} onClick={(e) => e.stopPropagation()}>
        <div className="detail-head">
          <TickerLogo ticker={stock.ticker} name={stock.name} size={48} />
          <div className="dh-id">
            <h2>{stock.name || stock.ticker}</h2>
            <div className="muted small">{stock.ticker} · {exchangeOf(sym, quote)} · {sectorLabel(sector, lang)}</div>
          </div>
          <div className="dh-price">
            <div className="dh-p">{fmtMoney(price, ccy, lang)}</div>
            <span className={`day-pill ${tone(quote?.changePct)}`}>{D.today} {fmtPct(quote?.changePct, lang, 2)}</span>
          </div>
          <button className="wl-x dh-close" onClick={onClose} aria-label={D.close}>×</button>
        </div>

        <div className="detail-actions">
          <button className="btn small" onClick={onToggleWatch}>{inWatch ? `★ ${D.inWatch}` : `☆ ${D.addWatch}`}</button>
          <button className="btn secondary small" onClick={onValuate}>🧮 {D.valuate}</button>
          <a className="btn secondary small" href={newsLinks(sym).yahoo} target="_blank" rel="noopener noreferrer">📰 {D.news}</a>
        </div>

        {stats?.demo && <div className="hint-box" style={{ margin: "10px 0" }}>{D.demo}</div>}

        <div className="panel" style={{ marginTop: 12 }}>
          <PriceChart symbol={sym} price={price} currency={ccy} lang={lang} t={t} onExpand={() => setFull(true)} />
        </div>

        <div className="detail-grid2">
          <div className="panel health-panel">
            <h3 className="card-title">{D.health}</h3>
            <div className="hp-body">
              <svg width="120" height="120" viewBox="0 0 120 120" className="hp-ring" aria-label={`${D.health} ${fmtNum(total, lang, 1)} / 10`}>
                <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="10" />
                <circle cx="60" cy="60" r={R} fill="none" stroke={scoreColor(total)} strokeWidth="10" strokeLinecap="round"
                  strokeDasharray={`${(Number.isFinite(total) ? total / 10 : 0) * CIRC} ${CIRC}`} transform="rotate(-90 60 60)" />
                <text x="60" y="58" textAnchor="middle" className="hp-num" fill={scoreColor(total)}>{Number.isFinite(total) ? fmtNum(total, lang, 1) : "—"}</text>
                <text x="60" y="78" textAnchor="middle" className="hp-of">/ 10</text>
              </svg>
              <div className="hp-parts">
                {h && Object.entries(h.parts).map(([k, v]) => (
                  <div key={k} className="hp-row" title={D.partTips[k]}>
                    <div className="hp-row-head"><span>{D.parts[k]}</span><b style={{ color: scoreColor(v) }}>{Number.isFinite(v) ? Math.round(v) : "—"}</b></div>
                    <div className="hp-track"><span style={{ width: `${Number.isFinite(v) ? v * 10 : 0}%`, background: scoreColor(v) }} /></div>
                  </div>
                ))}
                {!stats && <div className="muted small">…</div>}
              </div>
            </div>
            <div className={`hp-verdict`} style={{ color: scoreColor(total) }}>
              {Number.isFinite(total) ? (total >= 7 ? D.vGood : total >= 4.5 ? D.vOk : D.vBad) : ""}
            </div>
          </div>

          <div className="panel">
            <h3 className="card-title">{D.valuation}</h3>
            <div className="m-grid">
              {metric("P/E", stats?.pe, x, "pe", true, D.tips.pe)}
              {metric("Forward P/E", stats?.fpe, x, null, true, D.tips.fpe)}
              {metric("PEG", stats?.peg, (v) => fmtNum(v, lang, 2), null, true, D.tips.peg)}
              {metric("P/S", stats?.ps, x, "ps", true, D.tips.ps)}
              {metric("P/B", stats?.pb, x, null, true, D.tips.pb)}
              {metric("EV/EBITDA", stats?.evEbitda, x, "evEbitda", true, D.tips.evEbitda)}
              {metric(D.evSales, stats?.evSales, x, null, true, D.tips.evSales)}
            </div>
          </div>
        </div>

        <div className="panel" style={{ marginTop: 14 }}>
          <h3 className="card-title">{D.profitability}</h3>
          <div className="m-grid wide">
            {metric("ROE", stats?.roe, p, "roe", false, D.tips.roe)}
            {metric(D.netMargin, stats?.netMargin, p, "netMargin", false, D.tips.netMargin)}
            {metric(D.grossMargin, stats?.grossMargin, p, "grossMargin", false, D.tips.grossMargin)}
            {metric(D.fcfMargin, stats?.fcfMargin, p, "fcfMargin", false, D.tips.fcfMargin)}
            {metric("EPS (TTM)", stats?.eps, money, null, false, D.tips.eps)}
            {metric(D.fcfPerShare, stats?.fcfPerShare, money, null, false, D.tips.fcfPerShare)}
            {metric(D.revGrowth, stats?.revGrowth, (v) => fmtPct(v, lang, 1), null, false, D.tips.revGrowth)}
            {metric(D.debtEq, stats?.debtToEquity, (v) => `${fmtNum(v, lang, 0)} %`, null, true, D.tips.debtEq)}
          </div>
        </div>

        <p className="muted tiny" style={{ marginTop: 12 }}>{D.disclaimer}</p>
      </div>

      {full && (
        <div className="modal-backdrop chart-full" onClick={(e) => { e.stopPropagation(); setFull(false); }}>
          <div className="card chart-full-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-head">
              <h2>{stock.name || stock.ticker} <span className="muted small">{stock.ticker}</span></h2>
              <button className="wl-x" onClick={() => setFull(false)} aria-label={D.close}>×</button>
            </div>
            <PriceChart symbol={sym} price={price} currency={ccy} lang={lang} t={t} tall />
          </div>
        </div>
      )}
    </div>
  );
}
