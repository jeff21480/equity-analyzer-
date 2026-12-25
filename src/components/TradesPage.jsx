import { useEffect, useRef, useState } from "react";
import TradesSection from "./TradesSection.jsx";
import { fxRate } from "../data/provider.js";
import { brokerById, STATEMENT_ACCEPT } from "../brokers/index.js";
import { sumCash } from "./Portfolio.jsx";
import BrokerBanner from "./BrokerBanner.jsx";
import TradeCalc from "./TradeCalc.jsx";
import StatementsBar from "./StatementsBar.jsx";
import { importStatement } from "../lib/importStatement.js";
import TradeCalendar from "./TradeCalendar.jsx";
import TradesInsights from "./TradesInsights.jsx";
import FeesByBroker from "./FeesByBroker.jsx";
import AllTransactions from "./AllTransactions.jsx";
import { buildOverview } from "../lib/portfolio.js";
import { brokerColor, periodOf } from "../lib/brokerUi.js";
import { fmtSignedMoney, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

// "Obchody" tab: closed trades of all brokers, with a broker filter.
export default function TradesPage({ onFocus, portfolio, setPortfolio, toast, quotes = {}, sectorOverrides = {}, displayCcy, lang, t, goTab, pfHistory }) {
  const fileRef = useRef(null);
  const [upFor, setUpFor] = useState(null);
  async function onFile(e) {
    const files = [...(e.target.files || [])];
    const file = files.length > 1 ? files : files[0];
    e.target.value = ""; // the same file can be picked again
    const b = brokerById(upFor);
    if (!file || !b || !setPortfolio) return;
    try { const res = await importStatement(b, file, setPortfolio); toast?.(t.importOk(res.positions.length)); }
    catch (err) { console.error(err); toast?.(`${t.importFail}${err?.message && err.message !== "0" ? ": " + err.message : ""}`); }
  }
  const [view, setView] = useState("closed");
  const T = t.trades;
  const accounts = portfolio.brokers || {};
  const withTrades = Object.entries(accounts).filter(([, a]) => (a.trades || []).length > 0);
  const stale = Object.entries(accounts).filter(([id, a]) => id !== "manual" && !a.trades);
  const [brokerSel, setBroker] = useState(null);
  // big tiles: the page opens with all tiles folded; an opened tile (a broker, Fees, Calculator) fills the page
  const [openT, setOpenT] = useState(null);
  useEffect(() => { onFocus?.(!!openT); }, [openT]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onFocus?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  // every broker is evaluated on its own – never mixed together
  const broker = brokerSel && withTrades.some(([id]) => id === brokerSel) ? brokerSel : withTrades[0]?.[0] || "all";

  const pick = broker === "all" ? withTrades : withTrades.filter(([id]) => id === broker);
  const trades = pick
    .flatMap(([id, acc]) => {
      const k = fxRate(acc.accountCurrency, displayCcy);
      const bn = brokerById(id)?.name || id;
      return acc.trades.map((x) => ({ ...x, pl: x.pl * k, fees: x.fees * k, priceEffect: x.priceEffect * k, fxEffect: x.fxEffect * k, costAcc: x.costAcc * k, brokerName: bn, brokerId: id }));
    })
    .sort((a, b) => String(b.closeTime).localeCompare(String(a.closeTime)));

  // purchases (opened positions) for the calendar: from position lots and closed trades' open time
  const openings = Object.entries(accounts)
    .filter(([id]) => broker === "all" || id === broker)
    .flatMap(([id, acc]) => {
      const bn = brokerById(id)?.name || id;
      const fromLots = (acc.positions || []).flatMap((p) => (p.lots || []).filter((l) => l.date && (!l.side || /buy/i.test(l.side))).map((l) => ({ date: l.date, ticker: p.ticker, qty: l.qty, brokerName: bn })));
      const fromTrades = (acc.trades || []).filter((x) => x.openTime).map((x) => ({ date: x.openTime, ticker: x.ticker, qty: x.qty, brokerName: bn }));
      return [...fromLots, ...fromTrades];
    });

  // cash totals only make sense for one broker at a time
  const cash = broker !== "all" && pick[0] ? sumCash(pick[0][1].statements, fxRate(pick[0][1].accountCurrency, displayCcy)) : null;

  const cz = lang !== "en";
  const openTile = (k) => {
    if (openT === k) { setOpenT(null); return; }
    if (k !== "fees" && k !== "calc" && k !== "tx") { setBroker(k); setView((v) => (v === "fees" || v === "calc" || v === "tx" ? "closed" : v)); }
    else setView(k);
    setOpenT(k);
    window.scrollTo({ top: 0 });
  };
  const tiles = [
    ...withTrades.map(([id, acc]) => {
      const k = fxRate(acc.accountCurrency, displayCcy);
      const net = acc.trades.reduce((s2, x) => s2 + (Number.isFinite(x.pl) ? x.pl * k : 0), 0);
      const n = acc.trades.length;
      return { k: id, bk: brokerColor(id), name: <><i />{brokerById(id)?.name || id}</>, val: <b className={`pfb-val ${tone(net)}`}>{fmtSignedMoney(net, displayCcy, lang, 0)}</b>,
        sub: <><span className="muted">{n} {cz ? (n === 1 ? sk("obchod") : n >= 2 && n <= 4 ? sk("obchody") : sk("obchodů")) : "trades"}</span>{periodOf(acc.fileName) && <span className="muted">📅 {periodOf(acc.fileName)}</span>}</> };
    }),
    { k: "tx", bk: "#2aa8ff", name: <>📋 {cz ? sk("Všechny transakce") : "All transactions"}</>, val: null, sub: <span className="muted">{cz ? sk("každý nákup, prodej a dividenda") : "every buy, sale and dividend"}</span> },
    { k: "fees", bk: "#f59e0b", name: <>💸 {cz ? sk("Poplatky") : "Fees"}</>, val: null, sub: <span className="muted">{cz ? sk("kolik jste zaplatili brokerům") : "what you paid your brokers"}</span> },
    { k: "calc", bk: "#22c55e", name: <>🧮 {cz ? sk("Kalkulačka obchodu") : "Trade calculator"}</>, val: null, sub: <span className="muted">{cz ? sk("spočítejte si obchod předem") : "plan a trade in advance"}</span> },
  ];
  const tileGrid = (
    <div className={`pfb-tiles${openT ? " focus" : ""}`}>
      {tiles.map((x) => {
        const on = openT === x.k;
        return (
          <div key={x.k} className={`pfb-tile${on ? " on" : ""}`} style={{ "--bk": x.bk }} role="button" tabIndex={0} aria-expanded={on}
            onClick={() => openTile(x.k)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTile(x.k); } }}>
            <div className="pfb-h"><span className="pfb-name">{x.name}</span><em className="pfb-x">{on ? (cz ? sk("✕ Zavřít") : "✕ Close") : "▾"}</em></div>
            {x.val}
            <span className="pfb-sub">{x.sub}</span>
          </div>
        );
      })}
    </div>
  );
  const isB = openT && openT !== "fees" && openT !== "calc" && openT !== "tx";

  return (
    <section className="card">
      {!openT && (
        <div className="section-head">
          <div>
            <h2>{T.pageTitle}</h2>
            <div className="muted small">{T.pageDesc}</div>
          </div>
        </div>
      )}
      {tileGrid}
      {!openT && withTrades.length > 0 && <p className="pfb-hint muted small">{cz ? sk("👆 Klepněte na brokera a uvidíte jeho uzavřené obchody, analýzu a kalendář.") : "👆 Tap a broker to see its closed trades, analysis and calendar."}</p>}
      {!openT && stale.length > 0 && (
        <div className="hint-box" style={{ margin: "10px 0 0" }}>
          {T.stale(stale.map(([id]) => brokerById(id)?.name || id).join(", "))}{" "}
          <button className="link-btn" style={{ padding: 0 }} onClick={() => goTab("portfolio")}>{T.goUpload} →</button>
        </div>
      )}
      {!openT && !withTrades.length && (
        <>
          <p className="muted">{Object.keys(accounts).length ? T.noneYet : t.noPortfolio}</p>
          <button className="btn" onClick={() => goTab("portfolio")}>{t.goImport}</button>
        </>
      )}

      {isB && (
      <div className="tp-switch">
        <button className={view === "closed" ? "active" : ""} onClick={() => setView("closed")}>📒 {lang === "en" ? "Closed trades" : sk("Uzavřené obchody")}</button>
        <button className={view === "an" ? "active" : ""} onClick={() => setView("an")}>📊 {lang === "en" ? "Analysis" : sk("Analýza")}</button>
        <button className={view === "cal" ? "active" : ""} onClick={() => setView("cal")}>📅 {lang === "en" ? "Calendar" : sk("Kalendář")}</button>
      </div>
      )}

      {!openT ? null : view === "an" ? (
        <TradesInsights key={broker} portfolio={portfolio} broker={broker} quotes={quotes} sectorOverrides={sectorOverrides} trades={trades} ccy={displayCcy} lang={lang} pfHistory={pfHistory} />
      ) : view === "cal" ? (
        <>
          <TradeCalendar key={broker} trades={trades} openings={openings} ccy={displayCcy} lang={lang} />
        </>
      ) : view === "tx" ? (
        <AllTransactions portfolio={portfolio} ccy={displayCcy} lang={lang} />
      ) : view === "fees" ? (
        <FeesByBroker portfolio={portfolio} quotes={quotes} ccy={displayCcy} lang={lang} />
      ) : view === "calc" ? (
        <TradeCalc lang={lang} quotes={quotes} portfolioValue={buildOverview(portfolio, quotes, displayCcy, sectorOverrides).total.value} portfolioCcy={displayCcy} />
      ) : (<>


      {broker !== "all" && pick[0] && (
        <BrokerBanner id={pick[0][0]} name={brokerById(pick[0][0])?.name || pick[0][0]} acc={pick[0][1]}
          kicker={lang === "en" ? "Closed trades from broker" : sk("Uzavřené obchody od brokera")} lang={lang} t={t}
          extra={<span>🔁 {lang === "en" ? "Trades" : sk("Obchodů")}: <b>{pick[0][1].trades.length}</b></span>} />
      )}
      {broker !== "all" && pick[0] && (
        <>
          <input ref={fileRef} type="file" accept={STATEMENT_ACCEPT} multiple hidden onChange={onFile} />
          <StatementsBar b={brokerById(pick[0][0])} acc={pick[0][1]} lang={lang} onAdd={() => { setUpFor(pick[0][0]); fileRef.current.value = ""; fileRef.current.click(); }} />
        </>
      )}

      {withTrades.length > 0 && (
        <TradesSection key={broker} trades={trades} positions={pick.flatMap(([id, acc]) => (acc.positions || []).map((p) => ({ ...p, brokerId: id, brokerName: brokerById(id)?.name || id })))} ccy={displayCcy} cashSummary={cash} lang={lang} t={t} showBroker={broker === "all"} />
      )}
      </>)}
    </section>
  );
}
