import { useRef, useState } from "react";
import { BROKERS, brokerById, readSpreadsheet } from "../brokers/index.js";
import { buildRows, convertRows, sectorBreakdown } from "../lib/portfolio.js";
import { fxRate } from "../data/provider.js";
import HealthCard from "./HealthCard.jsx";
import TradesSection from "./TradesSection.jsx";
import { mergeTrades } from "../lib/trades.js";
import { fmtMoney, fmtPct, fmtSignedMoney, parseNum, tone } from "../lib/format.js";
import PositionsTable from "./PositionsTable.jsx";
import SectorDonut from "./SectorDonut.jsx";
import StatTiles from "./StatTiles.jsx";

const brokerName = (b, lang) => (lang === "en" && b.nameEn) || b.name;

export default function Portfolio({ portfolio, setPortfolio, quotes, sectorOverrides, setSectorOverride, riskOverrides, setRiskOverride, displayCcy, onOpen, lang, t, toast, openBroker, setOpenBroker }) {
  // account rows converted into the selected display currency
  const view = (acc) => {
    const built = buildRows(acc.positions || [], quotes, acc.accountCurrency, sectorOverrides, riskOverrides);
    const conv = convertRows(built.rows, fxRate(acc.accountCurrency, displayCcy));
    for (const r of conv.rows) r.weight = conv.total.value ? (r.valueAcc / conv.total.value) * 100 : NaN;
    return conv;
  };
  const fileRef = useRef(null);
  const [pendingBroker, setPendingBroker] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [detailView, setDetailView] = useState("positions");
  const accounts = portfolio.brokers || {};

  function pickFile(brokerId) {
    setPendingBroker(brokerId);
    fileRef.current.value = "";
    fileRef.current.click();
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    const b = brokerById(pendingBroker);
    if (!file || !(b?.parse || b?.parseFile)) return;
    try {
      const res = b.parseFile ? await b.parseFile(file) : b.parse(await readSpreadsheet(file), file.name);
      // hide account numbers (long digit runs) in the stored file name
      const safeName = file.name.replace(/\d{6,}/g, "•••");
      if (!res.positions.length) throw new Error("0");
      setPortfolio((p) => {
        const prev = p.brokers?.[b.id] || {};
        // positions: keep the newest statement; trades & cash totals: accumulate over statements
        const newer = !prev.reportDate || !res.reportDate || res.reportDate >= prev.reportDate;
        const statements = { ...(prev.statements || {}), [safeName]: { reportDate: res.reportDate, cashSummary: res.cashSummary || null } };
        return {
          ...p,
          brokers: {
            ...p.brokers,
            [b.id]: {
              ...prev,
              ...(newer || !prev.positions
                ? { accountCurrency: res.accountCurrency, positions: res.positions, reportDate: res.reportDate, cash: res.cash || null, fileName: safeName }
                : {}),
              accountCurrency: prev.accountCurrency || res.accountCurrency,
              trades: mergeTrades(prev.trades, res.trades || []),
              statements,
              importedAt: new Date().toISOString(),
            },
          },
        };
      });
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

  const fileInput = <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.pdf" hidden onChange={onFile} />;

  // ---------- Broker detail ----------
  if (openBroker && accounts[openBroker]) {
    const acc = accounts[openBroker];
    const b = brokerById(openBroker);
    const { rows, total } = view(acc);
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

        <div className="bk-banner" style={{ "--bk": brokerColor(b.id) }}>
          <span className="bk-mono" aria-hidden="true">{brokerName(b, lang).charAt(0)}</span>
          <div className="bk-main">
            <div className="bk-kicker">{lang === "en" ? "Statement from broker" : "Výpis od brokera"}</div>
            <h2 className="bk-name">{brokerName(b, lang)}</h2>
            <div className="bk-meta">
              {periodOf(acc.fileName) && <span>📅 {lang === "en" ? "Period" : "Období"}: <b>{periodOf(acc.fileName)}</b></span>}
              {acc.reportDate && <span>🕒 {t.reportDate}: <b>{new Date(acc.reportDate).toLocaleDateString(lang === "en" ? "en-US" : "cs-CZ")}</b></span>}
              <span>💱 {t.accountCcy}: <b>{acc.accountCurrency}</b></span>
              {acc.cash && Object.entries(acc.cash).filter(([, v]) => v > 0).map(([c, v]) => (
                <span key={c}>💵 {t.cash}: <b>{fmtMoney(v, c, lang, 0)}</b></span>
              ))}
              {acc.fileName && <span className="bk-file" title={acc.fileName}>📄 {acc.fileName}</span>}
            </div>
          </div>
          <div className="bk-actions">
            {(b.parse || b.parseFile) && <button className="btn secondary" onClick={() => pickFile(b.id)}>{t.reupload}</button>}
            <button className="btn secondary danger" onClick={() => removeBroker(b.id)}>{t.removeBroker}</button>
          </div>
        </div>
        {rows.some((r) => !Number.isFinite(r.avgPrice)) && <div className="hint-box">{t.missingAvg}</div>}

        <div className="seg view-switch">
          <button className={detailView === "positions" ? "active" : ""} onClick={() => setDetailView("positions")}>{t.positions} ({rows.length})</button>
          <button className={detailView === "trades" ? "active" : ""} onClick={() => setDetailView("trades")}>{t.trades.title} ({(acc.trades || []).length})</button>
        </div>

        {detailView === "trades" ? (
          <>
            {!acc.trades && b.id !== "manual" && <div className="hint-box" style={{ marginBottom: 12 }}>{t.trades.staleOne}</div>}
            <TradesSection
              trades={(acc.trades || []).map((x) => ({ ...x, pl: x.pl * fxRate(acc.accountCurrency, displayCcy), fees: x.fees * fxRate(acc.accountCurrency, displayCcy) }))}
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
            <SectorDonut data={sectors} currency={displayCcy} lang={lang} title={t.sectors} />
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
          const { total, rows } = view(acc);
          return (
            <button key={id} className="broker-card" onClick={() => setOpenBroker(id)}>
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
          );
        })}
      </div>

      {(showAdd || !connected.length) && (
        <div className="panel" style={{ marginTop: 16 }}>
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
                    {b.howto && <div className="muted tiny">{t.howto}: {b.howto[lang] || b.howto.cz}</div>}
                  </>
                )}
                {b.id === "manual" && (
                  <button className="btn small" onClick={() => ensureManual(setPortfolio, setOpenBroker)}>{t.add}</button>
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

// accent colour per broker (simple brand-like hues, no logos)
const BK_COLORS = { xtb: "#e0313b", revolut: "#3b7bff", trading212: "#1aa3e8", ibkr: "#d6282e", tastytrade: "#f05a28", etoro: "#13c636", degiro: "#2a9df4", fio: "#1f5fbf", portu: "#00b386", manual: "#8b7cf6" };
function brokerColor(id) { return BK_COLORS[id] || "#8b7cf6"; }
// statement period from a file name like ..._2026-10-05_2026-11-05.xlsx
function periodOf(name) {
  const m = String(name || "").match(/(\d{4})-(\d{2})-(\d{2})_(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${+m[3]}. ${+m[2]}. ${m[1]} – ${+m[6]}. ${+m[5]}. ${m[4]}` : "";
}

// adds up cash-operation totals of all uploaded statements, converted by k
export function sumCash(statements, k = 1) {
  const list = Object.values(statements || {}).map((s) => s.cashSummary).filter(Boolean);
  if (!list.length) return null;
  const out = {};
  for (const c of list) for (const [key, v] of Object.entries(c)) out[key] = (out[key] || 0) + (Number(v) || 0) * k;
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
  setPortfolio((p) => (p.brokers?.manual ? p : { ...p, brokers: { ...p.brokers, manual: { accountCurrency: "CZK", positions: [] } } }));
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
      return { ...p, brokers: { ...p.brokers, manual: { ...m, positions } } };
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
