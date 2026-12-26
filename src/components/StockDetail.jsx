import { useEffect, useState } from "react";
import { exchangeOf, getStats, newsLinks } from "../data/provider.js";
import { stockHealth, vsSector } from "../lib/stockHealth.js";
import PriceAlert from "./PriceAlert.jsx";
import { sectorOf, sectorLabel } from "../lib/sectors.js";
import { fmtDate, fmtMoney, fmtNum, fmtPct, tone, fmtQty } from "../lib/format.js";
import PriceChart from "./PriceChart.jsx";
import AnalystRec from "./AnalystRec.jsx";
import { quoteToPosition, quoteCcyOf } from "../lib/portfolio.js";
import FinancialFlow from "./FinancialFlow.jsx";
import { sk } from "../lib/tr.js";
import TickerLogo from "./TickerLogo.jsx";
import { TargetLine, TargetDialog } from "./TargetPrice.jsx";
import CompanyAbout from "./CompanyAbout.jsx";
import ExtLine from "./ExtLine.jsx";
import FundLots, { TimeTest } from "./FundLots.jsx";
import { isOffline } from "../data/provider.js";

function scoreColor(s) {
  if (!Number.isFinite(s)) return "var(--muted)";
  if (s >= 7) return "var(--up)";
  if (s >= 4.5) return "var(--warn)";
  return "var(--down)";
}

// Stock analysis panel: price + chart, company health 0–10, valuation and profitability.
export default function StockDetail(props) {
  const { stock, holding } = props;
  // a fund / bond without a market price (Erste…) → its own simple detail, no stock analysis
  if (holding?.offline || isOffline(stock.symbol)) return <OfflineDetail {...props} />;
  return <StockDetailInner {...props} />;
}

function OfflineDetail({ stock, holding, quote, onEditHolding, onClose, lang }) {
  const cz = lang !== "en";
  const price = Number.isFinite(holding?.price) ? holding.price : quote?.price;
  useEffect(() => {
    const esc = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="modal-backdrop detail-backdrop" onClick={onClose}>
      <div className="detail card" role="dialog" aria-modal="true" aria-label={stock.name || stock.ticker} onClick={(e) => e.stopPropagation()}>
        <div className="detail-head">
          <TickerLogo ticker={stock.ticker} name={stock.name} size={48} />
          <div className="dh-id">
            <h2>{stock.name || stock.ticker}</h2>
            <div className="muted small">{holding?.category === "BOND" ? (cz ? sk("Dluhopis") : "Bond") : cz ? sk("Podílový fond") : "Mutual fund"}{holding?.isin ? ` · ${holding.isin}` : ""}</div>
          </div>
          <div className="dh-price">
            <div className="dh-p">{fmtMoney(price, holding?.currency || "CZK", lang, price < 10 ? 4 : 2)}</div>
            <span className="muted small">{cz ? sk("cena z výpisu") : "statement price"}</span>
          </div>
          <button className="wl-x dh-close" onClick={onClose} aria-label="×">×</button>
        </div>
        {holding ? <FundLots holding={holding} price={price} lang={lang} onEdit={onEditHolding || (() => {})} /> : null}
      </div>
    </div>
  );
}

function StockDetailInner({ stock, sectorOverrides, alert, onSaveAlert, quote, holding, target, onSetTarget, fair, nextEarnings, inWatch, onToggleWatch, onValuate, onClose, lang, t }) {
  const D = t.detail;
  const [stats, setStats] = useState(null);
  const [full, setFull] = useState(false);
  // one canonical symbol (XTB "NVDA.US" = "NVDA") → the same numbers, analysis and charts from every list
  const sym = String(stock.symbol || stock.ticker || "").replace(/\.US$/i, "");
  const price = quote?.price;
  const ccy = quoteCcyOf(quote, stock.ticker || sym, stock.currency || "USD");
  // my position can be in another currency than the quote (Revolut: Bitcoin bought in CZK, quote in USD;
  // XTB: SK Hynix in USD, quote in EUR) → position numbers in the holding's currency, the chart in the quote's
  const qk = holding?.currency && Number.isFinite(price) ? quoteToPosition(quoteCcyOf(quote, stock.ticker || sym, holding.currency), holding.currency) : 1;
  const priceHold = Number.isFinite(price) ? price * qk : price;
  const chartLots = holding?.lots?.length && qk !== 1 ? holding.lots.map((l) => ({ ...l, price: Number(l.price) / qk })) : holding?.lots || [];
  const chartAvg = Number.isFinite(holding?.avgPrice) ? holding.avgPrice / qk : holding?.avgPrice;
  const chartCcy = qk !== 1 ? ccy : holding?.currency || ccy;

  useEffect(() => {
    setStats(null);
    getStats(sym, price, stock.name).then(setStats);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sym]);

  useEffect(() => {
    const esc = (e) => e.key === "Escape" && (full ? setFull(false) : onClose());
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [full, onClose]);

  // the same sector everywhere (it sets the "vs sector" comparison and the valuation part of the health):
  // the app's sector settings, else the US share's sector for a European listing (NVD.DE → NVDA)
  const sector0 = sectorOf(sym, sectorOverrides || {}, stock.category, stock.name);
  const sector = sector0 === "unknown" && stats?.via ? sectorOf(stats.via, sectorOverrides || {}) : sector0;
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
            {quote?.ext && Number.isFinite(quote.ext.price) && <ExtLine x={quote.ext} lang={lang} mm={(v) => fmtMoney(v, ccy, lang)} />}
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
          <PriceChart symbol={sym} price={price} currency={chartCcy} lang={lang} t={t} onExpand={() => setFull(true)} lots={chartLots} avgPrice={chartAvg} fairValue={fair?.base} />
        </div>

        <AnalystRec symbol={sym} name={stock.name} lang={lang} />
        {onSaveAlert && <PriceAlert key={stock.ticker} price={price} ccy={ccy} alert={alert} onSave={onSaveAlert} lang={lang} />}

        {holding && <MyBuys holding={holding} price={priceHold} qprice={price} lang={lang} D={D} target={target} onSetTarget={onSetTarget} ticker={stock.ticker} qccy={quoteCcyOf(quote, stock.ticker || sym, holding.currency)} />}

        {!/crypt/i.test(stock.category || "") && !/^(BTC|ETH|SOL|XRP|DOGE|ADA)([-/]|$)/i.test(stock.ticker || "") && (
          <CompanyAbout symbol={sym} name={stock.name} nextEarnings={nextEarnings} auto={!!holding} lang={lang} />
        )}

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

        <div style={{ marginTop: 14 }}>
          <FinancialFlow symbol={sym} price={price} currency={holding?.currency || ccy} lang={lang} name={stock.name} />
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
            <PriceChart symbol={sym} price={price} currency={chartCcy} lang={lang} t={t} tall lots={chartLots} avgPrice={chartAvg} fairValue={fair?.base} />
          </div>
        </div>
      )}
    </div>
  );
}

// The user's own purchases of this stock (from imported statements).
function MyBuys({ holding, price, qprice = price, lang, D, target, onSetTarget, ticker, qccy }) {
  const [tgtOpen, setTgtOpen] = useState(false);
  const ccy = holding.currency;
  const value = Number.isFinite(price) ? holding.qty * price : NaN;
  const cost = holding.qty * holding.avgPrice;
  const pl = value - cost;
  const lots = [...holding.lots].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return (
    <div className="panel mybuys" style={{ marginTop: 14 }}>
      <div className="section-head" style={{ marginBottom: 10 }}>
        <h3 className="card-title" style={{ margin: 0 }}>{D.myPosition}</h3>
        <div className="mb-brokers">{holding.brokers.map((b) => <span key={b} className="broker-chip">{b}</span>)}</div>
      </div>
      <div className="mybuys-stats">
        <div><span>{D.held}</span><b>{fmtQty(holding.qty, lang, 4)}</b></div>
        <div><span>{D.avgBuy}</span><b>{fmtMoney(holding.avgPrice, ccy, lang)}</b></div>
        <div><span>{D.costBasis}</span><b>{fmtMoney(cost, ccy, lang, 0)}</b></div>
        <div><span>{D.nowValue}</span><b>{fmtMoney(value, ccy, lang, 0)}</b></div>
        <div><span>{D.result}</span><b className={tone(pl)}>{Number.isFinite(pl) ? `${pl >= 0 ? "+" : "−"}${fmtMoney(Math.abs(pl), ccy, lang, 0)}` : "—"} <small>{fmtPct((pl / cost) * 100, lang, 1)}</small></b></div>
      </div>
      {onSetTarget && (
        <div className="sd-target">
          {Number.isFinite(target) ? <TargetLine price={qprice} target={target} ccy={qccy} lang={lang} /> : <span className="muted small">🏁 {lang === "en" ? "No target price yet – the price at which you want to sell." : sk("Zatím bez cílové ceny – za kolik chcete akcii prodat.")}</span>}
          <button className="btn secondary small" onClick={() => setTgtOpen(true)}>{Number.isFinite(target) ? (lang === "en" ? "Change" : sk("Změnit")) : (lang === "en" ? "🏁 Set target price" : sk("🏁 Nastavit cílovou cenu"))}</button>
        </div>
      )}
      {tgtOpen && <TargetDialog ticker={ticker} price={qprice} ccy={qccy} value={target} onSave={onSetTarget} onClose={() => setTgtOpen(false)} lang={lang} />}
      {lots.length ? (
        <div className="table-wrap" style={{ marginTop: 10 }}>
          <table className="positions">
            <thead><tr><th>{D.buyDate}</th><th>{D.broker}</th><th className="num">{D.qty}</th><th className="num">{D.buyPrice}</th><th className="num">{D.lotCost}</th><th className="num">{D.lotNow}</th><th className="num">{D.result}</th><th>{lang === "en" ? "3-year test" : sk("Časový test")}</th></tr></thead>
            <tbody>
              {lots.map((l, i) => {
                const lc = l.qty * l.price, lv = Number.isFinite(price) ? l.qty * price : NaN, lp = lv - lc;
                return (
                  <tr key={i}>
                    <td>{l.date ? fmtDate(l.date.slice(0, 10), lang) : "—"}</td>
                    <td>{l.broker}</td>
                    <td className="num">{fmtQty(l.qty, lang, 4)}</td>
                    <td className="num">{fmtMoney(l.price, ccy, lang)}</td>
                    <td className="num">{fmtMoney(lc, ccy, lang, 0)}</td>
                    <td className="num">{fmtMoney(lv, ccy, lang, 0)}</td>
                    <td className={`num strong ${tone(lp)}`}>{fmtPct((lp / lc) * 100, lang, 1)}</td>
                    <td><TimeTest date={l.date} lang={lang} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted small">{D.noLots}</p>
      )}
    </div>
  );
}
