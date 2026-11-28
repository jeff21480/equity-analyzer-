import { buildOverview, sectorBreakdown } from "../lib/portfolio.js";
import { fmtMoney, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";
import StatTiles from "./StatTiles.jsx";
import SectorDonut from "./SectorDonut.jsx";
import HealthCard from "./HealthCard.jsx";
import Dividends, { dividendRows } from "./Dividends.jsx";
import TickerLogo from "./TickerLogo.jsx";
import { fxRate } from "../data/provider.js";
import { brokerById } from "../brokers/index.js";
import { useLogos } from "../lib/useLogos.js";
import { quoteSymbol } from "../data/provider.js";
import { fmtDate } from "../lib/format.js";

export default function Dashboard({ onOpen, portfolio, quotes, sectorOverrides, riskOverrides, watchTickers, fundamentals, baseCcy, lang, t, goTab }) {
  const { rows, total } = buildOverview(portfolio, quotes, baseCcy, sectorOverrides, riskOverrides);
  const sectors = sectorBreakdown(rows);
  const brokers = Object.keys(portfolio.brokers || {}).length;

  // merge same ticker held at several brokers
  const byTicker = new Map();
  for (const r of rows) {
    const k = r.ticker;
    const cur = byTicker.get(k);
    const bn = brokerById(r.brokerId)?.name || r.brokerId;
    if (!cur) byTicker.set(k, { ...r, brokerNames: [bn] });
    else {
      if (!cur.brokerNames.includes(bn)) cur.brokerNames.push(bn);
      cur.qty = (cur.qty || 0) + (r.qty || 0);
      cur.valueAcc += r.valueAcc;
      cur.investedAcc += r.investedAcc;
      cur.plAcc += r.plAcc;
      cur.dayChangeAcc += r.dayChangeAcc;
    }
  }
  const stocks = [...byTicker.values()].sort((a, b) => b.valueAcc - a.valueAcc);
  const logos = useLogos(stocks.map(quoteSymbol));
  const allTrades = Object.entries(portfolio.brokers || {})
    .flatMap(([id, acc]) => {
      const k = fxRate(acc.accountCurrency, baseCcy);
      const bn = brokerById(id)?.name || id;
      return (acc.trades || []).map((x) => ({ ...x, pl: x.pl * k, fees: x.fees * k, brokerName: bn }));
    })
    .sort((a, b) => String(b.closeTime).localeCompare(String(a.closeTime)));

  const divRows = dividendRows(stocks, fundamentals);
  const divYear = divRows.reduce((s, r) => s + r.annual, 0);
  const divYield = total.value ? (divYear / total.value) * 100 : NaN;

  return (
    <>
    <div className="dash">
      <section className="card dash-main">
        <div className="section-head">
          <div>
            <h2>{t.myStocks}</h2>
            {brokers > 0 && <div className="muted small">{t.brokersCount(brokers)} · {baseCcy}</div>}
          </div>
          <button className="btn secondary" onClick={() => goTab("portfolio")}>{brokers ? t.tabs.portfolio : t.goImport}</button>
        </div>

        {!rows.length ? (
          <p className="muted">{t.noPortfolio}</p>
        ) : (
          <>
            <StatTiles total={total} ccy={baseCcy} lang={lang} t={t} compact />
            <ul className="ticker-list">
              {stocks.map((r) => (
                <li key={r.ticker}>
                  <div className="name-cell clickable" onClick={() => onOpen({ ticker: r.ticker, symbol: quoteSymbol(r), name: r.name, currency: r.currency, category: r.category }, quotes[quoteSymbol(r)])}>
                    <TickerLogo ticker={r.ticker} name={r.name} url={logos[quoteSymbol(r)]} size={30} />
                    <div style={{ minWidth: 0 }}>
                      <div className="tk wl-company">{r.ticker}</div>
                      <div className="sub">{r.name} {r.brokerNames.map((b) => <span key={b} className="broker-chip">{b}</span>)}</div>
                    </div>
                  </div>
                  <div className="num">
                    <div>{fmtMoney(r.price, r.currency, lang)}</div>
                    <div className={`sub ${tone(r.dayChangePct)}`}>{fmtPct(r.dayChangePct, lang)}</div>
                  </div>
                  <div className="num">
                    <div className="strong">{fmtMoney(r.valueAcc, baseCcy, lang, 0)}</div>
                    <div className={`sub ${tone(r.plAcc)}`}>{fmtSignedMoney(r.plAcc, baseCcy, lang, 0)}</div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {rows.length > 0 && (
          <button className="trades-link" onClick={() => goTab("trades")}>
            <span>
              <b>{t.trades.title}</b>
              <span className="muted small"> · {allTrades.length ? t.trades.linkSummary(allTrades.length) : t.trades.linkEmpty}</span>
            </span>
            <span className="link-arrow">→</span>
          </button>
        )}
      </section>

      <aside className="dash-side">
        <section className="card">
          <div className="section-head">
            <h2>{t.watchlist}</h2>
            <button className="btn secondary small" onClick={() => goTab("watchlist")}>{t.showAll}</button>
          </div>
          {!watchTickers.length ? (
            <p className="muted small">{t.noWatch}</p>
          ) : (
            <ul className="ticker-list compact">
              {watchTickers.map((tk) => {
                const q = quotes[tk];
                const f = fundamentals[tk];
                return (
                  <li key={tk}>
                    <div>
                      <div className="tk">{tk}</div>
                      {f?.nextEarnings && <div className="sub">{t.earningsShort}: {fmtDate(f.nextEarnings, lang)}</div>}
                    </div>
                    <div className="num">{q ? fmtMoney(q.price, q.currency || "", lang) : "—"}</div>
                    <div className={`num ${tone(q?.changePct)}`}>{fmtPct(q?.changePct, lang)}</div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

      </aside>
    </div>
    {rows.length > 0 && (
      <div className="analysis">
        <section className="card an-sectors">
          <SectorDonut data={sectors} currency={baseCcy} lang={lang} title={t.sectors} />
        </section>
        <section className="card an-divs">
          <Dividends stocks={stocks} fundamentals={fundamentals} baseCcy={baseCcy} lang={lang} onOpen={(st) => onOpen(st, quotes[st.symbol])} />
        </section>
        <section className="card an-health">
          <HealthCard rows={rows} sectors={sectors} stocks={stocks} brokers={brokers} divYield={divYield} lang={lang} t={t} />
        </section>
      </div>
    )}
    </>
  );
}
