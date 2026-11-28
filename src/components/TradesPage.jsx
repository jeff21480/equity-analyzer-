import { useState } from "react";
import TradesSection from "./TradesSection.jsx";
import { fxRate } from "../data/provider.js";
import { brokerById } from "../brokers/index.js";
import { sumCash } from "./Portfolio.jsx";
import BrokerBanner from "./BrokerBanner.jsx";
import { brokerColor, periodOf } from "../lib/brokerUi.js";
import { fmtSignedMoney, tone } from "../lib/format.js";

// "Obchody" tab: closed trades of all brokers, with a broker filter.
export default function TradesPage({ portfolio, displayCcy, lang, t, goTab }) {
  const T = t.trades;
  const accounts = portfolio.brokers || {};
  const withTrades = Object.entries(accounts).filter(([, a]) => (a.trades || []).length > 0);
  const stale = Object.entries(accounts).filter(([id, a]) => id !== "manual" && !a.trades);
  const [broker, setBroker] = useState(withTrades.length === 1 ? withTrades[0][0] : "all");

  const pick = broker === "all" ? withTrades : withTrades.filter(([id]) => id === broker);
  const trades = pick
    .flatMap(([id, acc]) => {
      const k = fxRate(acc.accountCurrency, displayCcy);
      const bn = brokerById(id)?.name || id;
      return acc.trades.map((x) => ({ ...x, pl: x.pl * k, fees: x.fees * k, brokerName: bn, brokerId: id }));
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
      </div>

      {withTrades.length > 1 && (
        <div className="bk-chips" style={{ marginBottom: 12 }}>
          <button className={`bk-chip ${broker === "all" ? "active" : ""}`} style={{ "--bk": "#8b7cf6" }} onClick={() => setBroker("all")}>{T.allBrokers}</button>
          {withTrades.map(([id]) => (
            <button key={id} className={`bk-chip ${broker === id ? "active" : ""}`} style={{ "--bk": brokerColor(id) }} onClick={() => setBroker(id)}>
              <span className="bk-dot" />{brokerById(id)?.name || id}
            </button>
          ))}
        </div>
      )}

      {broker !== "all" && pick[0] && (
        <BrokerBanner id={pick[0][0]} name={brokerById(pick[0][0])?.name || pick[0][0]} acc={pick[0][1]}
          kicker={lang === "en" ? "Closed trades from broker" : "Uzavřené obchody od brokera"} lang={lang} t={t}
          extra={<span>🔁 {lang === "en" ? "Trades" : "Obchodů"}: <b>{pick[0][1].trades.length}</b></span>} />
      )}

      {broker === "all" && withTrades.length > 1 && (
        <div className="bk-sources">
          <div className="bk-kicker">{lang === "en" ? "Trades from these statements" : "Obchody z těchto výpisů"}</div>
          <div className="bk-src-list">
            {withTrades.map(([id, acc]) => {
              const k = fxRate(acc.accountCurrency, displayCcy);
              const net = acc.trades.reduce((s2, x) => s2 + (Number.isFinite(x.pl) ? x.pl * k : 0), 0);
              return (
                <button key={id} className="bk-src" style={{ "--bk": brokerColor(id) }} onClick={() => setBroker(id)}>
                  <span className="bk-mono sm">{(brokerById(id)?.name || id).charAt(0)}</span>
                  <span className="bk-src-main">
                    <b>{brokerById(id)?.name || id}</b>
                    <span className="muted small">{acc.trades.length} {lang === "en" ? "trades" : "obchodů"}</span>
                    {periodOf(acc.fileName) && <span className="muted small nowrap">📅 {periodOf(acc.fileName)}</span>}
                  </span>
                  <b className={tone(net)}>{fmtSignedMoney(net, displayCcy, lang, 0)}</b>
                </button>
              );
            })}
          </div>
        </div>
      )}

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
