import { useState } from "react";
import TradesSection from "./TradesSection.jsx";
import { fxRate } from "../data/provider.js";
import { brokerById } from "../brokers/index.js";
import { sumCash } from "./Portfolio.jsx";

// "Obchody" tab: closed trades of all brokers, with a broker filter.
export default function TradesPage({ portfolio, displayCcy, lang, t, goTab }) {
  const T = t.trades;
  const accounts = portfolio.brokers || {};
  const withTrades = Object.entries(accounts).filter(([, a]) => (a.trades || []).length > 0);
  const stale = Object.entries(accounts).filter(([id, a]) => id !== "manual" && !a.trades);
  const [broker, setBroker] = useState("all");

  const pick = broker === "all" ? withTrades : withTrades.filter(([id]) => id === broker);
  const trades = pick
    .flatMap(([id, acc]) => {
      const k = fxRate(acc.accountCurrency, displayCcy);
      const bn = brokerById(id)?.name || id;
      return acc.trades.map((x) => ({ ...x, pl: x.pl * k, fees: x.fees * k, brokerName: bn }));
    })
    .sort((a, b) => String(b.closeTime).localeCompare(String(a.closeTime)));

  // cash totals only make sense for one broker at a time
  const cash = broker !== "all" && pick[0] ? sumCash(pick[0][1].statements, fxRate(pick[0][1].accountCurrency, displayCcy)) : null;

  return (
    <section className="card">
      <div className="section-head">
        <div>
          <h2>{T.pageTitle}</h2>
          <div className="muted small">{T.pageDesc}</div>
        </div>
        {withTrades.length > 1 && (
          <div className="seg">
            <button className={broker === "all" ? "active" : ""} onClick={() => setBroker("all")}>{T.allBrokers}</button>
            {withTrades.map(([id]) => (
              <button key={id} className={broker === id ? "active" : ""} onClick={() => setBroker(id)}>{brokerById(id)?.name || id}</button>
            ))}
          </div>
        )}
      </div>

      {stale.length > 0 && (
        <div className="hint-box" style={{ marginBottom: 12 }}>
          {T.stale(stale.map(([id]) => brokerById(id)?.name || id).join(", "))}{" "}
          <button className="link-btn" style={{ padding: 0 }} onClick={() => goTab("portfolio")}>{T.goUpload} →</button>
        </div>
      )}

      {!withTrades.length ? (
        <>
          <p className="muted">{Object.keys(accounts).length ? T.noneYet : t.noPortfolio}</p>
          <button className="btn" onClick={() => goTab("portfolio")}>{t.goImport}</button>
        </>
      ) : (
        <TradesSection key={broker} trades={trades} ccy={displayCcy} cashSummary={cash} lang={lang} t={t} showBroker={broker === "all"} />
      )}
    </section>
  );
}
