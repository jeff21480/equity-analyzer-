import { useEffect, useRef, useState } from "react";
import { BROKERS, brokerById, STATEMENT_ACCEPT } from "../brokers/index.js";
import { buildRows, cashTotal, convertRows, FX_FEE, sectorBreakdown, withCash } from "../lib/portfolio.js";
import { fxRate } from "../data/provider.js";
import HealthCard from "./HealthCard.jsx";
import BrokerBanner from "./BrokerBanner.jsx";
import { brokerColor, periodOf } from "../lib/brokerUi.js";
import TradesSection from "./TradesSection.jsx";
import { importStatement } from "../lib/importStatement.js";
import StatementsBar from "./StatementsBar.jsx";
import { fmtMoney, fmtPct, fmtSignedMoney, parseNum, tone } from "../lib/format.js";
import PositionsTable from "./PositionsTable.jsx";
import SectorDonut from "./SectorDonut.jsx";
import StatTiles from "./StatTiles.jsx";
import { sk } from "../lib/tr.js";

const brokerName = (b, lang) => (lang === "en" && b.nameEn) || b.name;

export default function Portfolio({ portfolio, setPortfolio, quotes, sectorOverrides, setSectorOverride, riskOverrides, setRiskOverride, displayCcy, onOpen, lang, t, toast, openBroker, setOpenBroker, onRemoveBroker, onDemo }) {
  // account rows converted into the selected display currency
  const view = (acc, id) => {
    const built = buildRows(acc.positions || [], quotes, acc.accountCurrency, sectorOverrides, riskOverrides, FX_FEE[id] || 0);
    const conv = convertRows(built.rows, fxRate(acc.accountCurrency, displayCcy));
    for (const r of conv.rows) r.weight = conv.total.value ? (r.valueAcc / conv.total.value) * 100 : NaN;
    return conv;
  };
  const fileRef = useRef(null);
  const [pendingBroker, setPendingBroker] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  useEffect(() => {
    const open = () => { setShowAdd(true); setOpenBroker(null); setTimeout(() => document.querySelector(".broker-grid")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80); };
    window.addEventListener("ea-add-broker", open);
    return () => window.removeEventListener("ea-add-broker", open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [detailView, setDetailView] = useState("positions");
  const accounts = portfolio.brokers || {};

  function pickFile(brokerId) {
    setPendingBroker(brokerId);
    fileRef.current.value = "";
    fileRef.current.click();
  }

  async function onFile(e) {
    const files = [...(e.target.files || [])];
    const file = files.length > 1 ? files : files[0];
    e.target.value = ""; // the same file can be picked again
    const b = brokerById(pendingBroker);
    if (!file || !(b?.parse || b?.parseFile)) return;
    try {
      const res = await importStatement(b, file, setPortfolio);
      toast(t.importOk(res.positions.length));
      setShowAdd(false);
      setOpenBroker(b.id);
    } catch (err) {
      console.error(err);
      toast(`${t.importFail}${err?.message && err.message !== "0" ? ": " + err.message : ""}`);
    }
  }

  function removeBroker(id) {
    if (!window.confirm(t.removeConfirm)) return;
    setPortfolio((p) => {
      const brokers = { ...p.brokers };
      delete brokers[id];
      return { ...p, brokers };
    });
    setOpenBroker(null);
  }

  const fileInput = <input ref={fileRef} type="file" accept={STATEMENT_ACCEPT} multiple hidden onChange={onFile} />;

  // ---------- Broker detail ----------
  if (openBroker && accounts[openBroker]) {
    const acc = accounts[openBroker];
    const b = brokerById(openBroker);
    const { rows, total } = view(acc, openBroker);
    const sectors = sectorBreakdown(rows);
    return (
      <section className="card">
        {fileInput}
        <div className="bk-switch">
          <button className="link-btn" onClick={() => setOpenBroker(null)}>← {t.myBrokers}</button>
          {Object.keys(accounts).length > 1 && (
            <div className="bk-chips">
              {Object.keys(accounts).map((id) => (
                <button key={id} className={`bk-chip ${id === openBroker ? "active" : ""}`} style={{ "--bk": brokerColor(id) }} onClick={() => setOpenBroker(id)}>
                  <span className="bk-dot" />{brokerName(brokerById(id), lang)}
                </button>
              ))}
            </div>
          )}
        </div>

        <BrokerBanner id={b.id} name={brokerName(b, lang)} acc={acc} kicker={lang === "en" ? "Statement from broker" : sk("Výpis od brokera")} lang={lang} t={t}>
          <button className="btn secondary danger" onClick={() => removeBroker(b.id)}>{t.removeBroker}</button>
        </BrokerBanner>
        <StatementsBar b={b} acc={acc} lang={lang} onAdd={() => pickFile(b.id)} />
        {rows.some((r) => !Number.isFinite(r.avgPrice)) && <div className="hint-box">{t.missingAvg}</div>}

        <div className="seg view-switch">
          <button className={detailView === "positions" ? "active" : ""} onClick={() => setDetailView("positions")}>{t.positions} ({rows.length})</button>
          <button className={detailView === "trades" ? "active" : ""} onClick={() => setDetailView("trades")}>{t.trades.title} ({(acc.trades || []).length})</button>
        </div>

        {detailView === "trades" ? (
          <>
            {!acc.trades && b.id !== "manual" && <div className="hint-box" style={{ marginBottom: 12 }}>{t.trades.staleOne}</div>}
            <TradesSection
              positions={acc.positions || []}
              trades={(acc.trades || []).map((x) => { const k = fxRate(acc.accountCurrency, displayCcy); return { ...x, brokerId: openBroker, pl: x.pl * k, fees: x.fees * k, priceEffect: x.priceEffect * k, fxEffect: x.fxEffect * k, costAcc: x.costAcc * k }; })}
              ccy={displayCcy}
              cashSummary={sumCash(acc.statements, fxRate(acc.accountCurrency, displayCcy))}
              lang={lang}
              t={t}
            />
          </>
        ) : (
        <>
        <StatTiles total={total} ccy={displayCcy} lang={lang} t={t} compact />

        <div className="panel">
          <h3 className="card-title">{t.positions} · {brokerName(b, lang)} ({rows.length})</h3>
          <PositionsTable
            rows={rows}
            accCcy={displayCcy}
            lang={lang}
            t={t}
            onSectorChange={setSectorOverride}
            onRiskChange={setRiskOverride}
            onOpen={onOpen}
            onAvgChange={(sym, v) => setAvg(setPortfolio, openBroker, sym, v)}
            onRemove={b.id === "manual" ? (r) => removeManual(setPortfolio, r) : null}
          />
        </div>

        <div className="detail-bottom">
          <div className="panel">
            <HealthCard rows={rows} sectors={sectors} lang={lang} t={t} />
          </div>
          <div className="panel">
            <SectorDonut data={withCash(sectors, cashTotal([acc], displayCcy))} rows={rows} currency={displayCcy} lang={lang} title={t.sectors} />
          </div>
        </div>

        </>
        )}

        {b.id === "manual" && <ManualForm setPortfolio={setPortfolio} lang={lang} t={t} />}
      </section>
    );
  }

  // ---------- Broker list ----------
  const connected = Object.keys(accounts);
  return (
    <section className="card">
      {fileInput}
      <div className="section-head">
        <h2>{t.myBrokers}</h2>
        <button className="btn" onClick={() => setShowAdd((v) => !v)}>{t.addBroker}</button>
      </div>

      {!connected.length && !showAdd && <p className="muted">{t.noPortfolio}</p>}

      <div className="broker-cards">
        {connected.map((id) => {
          const acc = accounts[id];
          const b = brokerById(id);
          const { total, rows } = view(acc, id);
          return (
            <div key={id} className="broker-card-wrap">
            {onRemoveBroker && <button className="bk-del" title={lang === "en" ? "Remove broker" : sk("Odebrat brokera")} onClick={() => onRemoveBroker(id, brokerName(b, lang))}>✕</button>}
            <button className="broker-card" onClick={() => setOpenBroker(id)}>
              <div className="bc-head">
                <span className="bc-name">{brokerName(b, lang)}</span>
                <span className="muted small">{rows.length} {t.positions.toLowerCase()}</span>
              </div>
              <div className="bc-value">{fmtMoney(total.value, displayCcy, lang, 0)}</div>
              <div className="bc-row">
                <span>{t.today}</span>
                <span className={tone(total.day)}>{fmtSignedMoney(total.day, displayCcy, lang, 0)} ({fmtPct(total.dayPct, lang)})</span>
              </div>
              <div className="bc-row">
                <span>{t.totalPl}</span>
                <span className={tone(total.pl)}>{fmtSignedMoney(total.pl, displayCcy, lang, 0)} ({fmtPct(total.plPct, lang)})</span>
              </div>
            </button>
            </div>
          );
        })}
      </div>

      {(showAdd || !connected.length) && (
        <div className="panel" style={{ marginTop: 16 }}>
          {!connected.length && (
            <div className="onb">
              <h3 className="card-title">{lang === "en" ? "How to load your portfolio" : sk("Jak nahrát své portfolio")}</h3>
              <ol className="onb-steps">
                <li>{lang === "en" ? "In your broker, download a statement of your account (Excel, CSV or PDF) – step-by-step guide below." : sk("U svého brokera si stáhněte výpis z účtu (Excel, CSV nebo PDF) – návod krok za krokem je níže.")}</li>
                <li>{lang === "en" ? "Tap “Upload statement” next to your broker and choose the file." : sk("Klepněte na „Nahrát výpis“ u svého brokera a vyberte soubor.")}</li>
                <li>{lang === "en" ? "Done – your stocks, ETFs and crypto appear under “My stocks”." : sk("Hotovo – akcie, ETF i krypto se zobrazí v záložce „Moje akcie“.")}</li>
              </ol>
              {onDemo && (
                <div className="demo-cta">
                  <span>{lang === "en" ? "Want to see what you'll get first?" : sk("Chcete nejdřív vidět, co aplikace umí?")}</span>
                  <button className="btn secondary small" onClick={onDemo}>👀 {lang === "en" ? "Show a sample portfolio" : sk("Ukázat ukázkové portfolio")}</button>
                </div>
              )}
            </div>
          )}
          <h3 className="card-title">{t.supported}</h3>
          <p className="muted small">{t.privacy}</p>
          <div className="broker-grid">
            {BROKERS.map((b) => (
              <div key={b.id} className={`broker-tile ${b.status}`}>
                <div className="bt-name">{brokerName(b, lang)}</div>
                <div className={`badge ${b.status}`}>{b.status === "ready" ? t.ready : t.soon}</div>
                {b.formats && <div className="muted small">{b.formats}</div>}
                {b.status === "ready" && (b.parse || b.parseFile) && (
                  <>
                    <button className="btn small" onClick={() => pickFile(b.id)}>{t.uploadFile}</button>
                    {b.steps ? (
                      <details className="howto-acc">
                        <summary>{lang === "en" ? "How to download the statement" : sk("Jak stáhnout výpis")}</summary>
                        <ol>{(sk(b.steps[lang] || b.steps.cz)).map((st, i) => <li key={i}>{st}</li>)}</ol>
                      </details>
                    ) : b.howto && <div className="muted tiny">{t.howto}: {sk(b.howto[lang] || b.howto.cz)}</div>}
                  </>
                )}
                {b.id === "manual" && (
                  <>
                    <button className="btn small" onClick={() => ensureManual(setPortfolio, setOpenBroker)}>{t.add}</button>
                    <div className="muted tiny">{lang === "en" ? "Type in positions by hand (stocks, ETFs, crypto) – for brokers we can't read yet." : sk("Zadejte pozice ručně (akcie, ETF, krypto) – pro brokery, které zatím neumíme načíst.")}</div>
                  </>
                )}
                {b.status === "soon" && <div className="muted tiny">{t.soonNote}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

// adds up cash-operation totals of all uploaded statements, converted by k
export function sumCash(statements, k = 1) {
  const list = Object.values(statements || {}).map((s) => s.cashSummary).filter(Boolean);
  if (!list.length) return null;
  const out = {};
  for (const c of list) for (const [key, v] of Object.entries(c)) if (typeof v === "number") out[key] = (out[key] || 0) + v * k;
  return out;
}

function setAvg(setPortfolio, brokerId, symbol, value) {
  const avg = parseNum(value);
  if (!Number.isFinite(avg) || avg <= 0) return;
  setPortfolio((p) => {
    const acc = p.brokers[brokerId];
    const positions = acc.positions.map((x) => ((x.brokerSymbol || x.ticker) === symbol ? { ...x, avgPrice: avg, investedAcc: undefined } : x));
    return { ...p, brokers: { ...p.brokers, [brokerId]: { ...acc, positions } } };
  });
}

function ensureManual(setPortfolio, setOpenBroker) {
  setPortfolio((p) => (p.brokers?.manual ? p : { ...p, brokers: { ...p.brokers, manual: { accountCurrency: "CZK", positions: [], importedAt: new Date().toISOString() } } }));
  setOpenBroker("manual");
}

function removeManual(setPortfolio, row) {
  setPortfolio((p) => {
    const m = p.brokers.manual;
    return { ...p, brokers: { ...p.brokers, manual: { ...m, positions: m.positions.filter((x) => x.ticker !== row.ticker) } } };
  });
}

function ManualForm({ setPortfolio, t }) {
  const [f, setF] = useState({ ticker: "", qty: "", avg: "", currency: "USD" });
  function add(e) {
    e.preventDefault();
    const ticker = f.ticker.trim().toUpperCase();
    const qty = parseNum(f.qty), avg = parseNum(f.avg);
    if (!ticker || !Number.isFinite(qty) || !Number.isFinite(avg)) return;
    setPortfolio((p) => {
      const m = p.brokers.manual || { accountCurrency: "CZK", positions: [] };
      const positions = [...m.positions.filter((x) => x.ticker !== ticker), { ticker, brokerSymbol: ticker, name: ticker, qty, avgPrice: avg, currency: f.currency, statementPrice: avg }];
      return { ...p, brokers: { ...p.brokers, manual: { ...m, positions, importedAt: new Date().toISOString() } } };
    });
    setF({ ...f, ticker: "", qty: "", avg: "" });
  }
  return (
    <form className="panel manual-form" onSubmit={add}>
      <h3 className="card-title">{t.manualTitle}</h3>
      <div className="form-row">
        <label>{t.ticker}<input value={f.ticker} onChange={(e) => setF({ ...f, ticker: e.target.value })} placeholder="AAPL" /></label>
        <label>{t.quantity}<input value={f.qty} inputMode="decimal" onChange={(e) => setF({ ...f, qty: e.target.value })} /></label>
        <label>{t.avgPrice}<input value={f.avg} inputMode="decimal" onChange={(e) => setF({ ...f, avg: e.target.value })} /></label>
        <label>{t.currency}
          <select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
            {["USD", "EUR", "CZK", "GBP"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <button className="btn" type="submit">{t.add}</button>
      </div>
    </form>
  );
}
