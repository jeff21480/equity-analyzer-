import { buildOverview, sectorBreakdown } from "../lib/portfolio.js";
import { fmtMoney, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";
import StatTiles from "./StatTiles.jsx";
import SectorDonut from "./SectorDonut.jsx";

export default function Dashboard({ portfolio, quotes, sectorOverrides, watchTickers, baseCcy, lang, t, goTab }) {
  const { rows, total } = buildOverview(portfolio, quotes, baseCcy, sectorOverrides);
  const brokers = Object.keys(portfolio.brokers || {}).length;

  // merge same ticker held at several brokers
  const byTicker = new Map();
  for (const r of rows) {
    const k = r.ticker;
    const cur = byTicker.get(k);
    if (!cur) byTicker.set(k, { ...r });
    else {
      cur.valueAcc += r.valueAcc;
      cur.investedAcc += r.investedAcc;
      cur.plAcc += r.plAcc;
      cur.dayChangeAcc += r.dayChangeAcc;
    }
  }
  const stocks = [...byTicker.values()].sort((a, b) => b.valueAcc - a.valueAcc);

  return (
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
            <StatTiles total={total} ccy={baseCcy} lang={lang} t={t} />
            <ul className="ticker-list">
              {stocks.map((r) => (
                <li key={r.ticker}>
                  <div>
                    <div className="tk">{r.ticker}</div>
                    <div className="sub">{r.name}</div>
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
                return (
                  <li key={tk}>
                    <div className="tk">{tk}</div>
                    <div className="num">{q ? fmtMoney(q.price, q.currency || "", lang) : "—"}</div>
                    <div className={`num ${tone(q?.changePct)}`}>{fmtPct(q?.changePct, lang)}</div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {rows.length > 0 && (
          <section className="card">
            <SectorDonut data={sectorBreakdown(rows)} currency={baseCcy} lang={lang} title={t.sectors} />
          </section>
        )}
      </aside>
    </div>
  );
}
