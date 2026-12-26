import { useEffect, useRef, useState } from "react";
import { BROKERS, brokerById, STATEMENT_ACCEPT } from "../brokers/index.js";
import { buildRows, cashTotal, convertRows, FX_FEE, sectorBreakdown, withCash } from "../lib/portfolio.js";
import { fxRate } from "../data/provider.js";
import BrokerBanner from "./BrokerBanner.jsx";
import { brokerColor, periodOf } from "../lib/brokerUi.js";
import TradesSection from "./TradesSection.jsx";
import { importStatement } from "../lib/importStatement.js";
import StatementsBar from "./StatementsBar.jsx";
import { fmtMoney, fmtPct, fmtSignedMoney, parseNum, tone } from "../lib/format.js";
import PositionsTable from "./PositionsTable.jsx";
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
          {[["brokers", BROKERS.filter((b) => b.group !== "bank")], ["bank", BROKERS.filter((b) => b.group === "bank")]].map(([grp, list]) => list.length > 0 && (
          <div key={grp}>
          {grp === "bank" && <h3 className="card-title broker-group">{lang === "en" ? "Banks and funds" : sk("Banky a fondy")}</h3>}
          {grp === "bank" && <p className="muted small">{lang === "en" ? "Investment products from your bank – mutual funds and bonds. They have no live market price, so the value from the latest statement is used." : sk("Investice u banky – podílové fondy a dluhopisy. Nemají burzovní cenu v reálném čase, počítá se s hodnotou z posledního výpisu.")}</p>}
          <div className="broker-grid">
            {list.map((b) => (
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
                        {b.years && <p className="howto-years">📅 <b>{lang === "en" ? "Several years:" : sk("Více let:")}</b> {lang === "en" ? b.years.en : sk(b.years.cz)}</p>}
                      </details>
                    ) : b.howto && <div className="muted tiny">{t.howto}: {sk(b.howto[lang] || b.howto.cz)}</div>}
                  </>
                )}
                {b.id === "manual" && (
                  <>
                    <button className="btn small" onClick={() => ensureManual(setPortfolio, setOpenBroker)}>{t.add}</button>
                    <div className="muted tiny">{lang === "en" ? "Type in positions by hand: stocks, ETFs, crypto, gold and silver." : sk("Zadejte ručně akcie, ETF, kryptoměny, zlato nebo stříbro – třeba krypto z Revolutu nebo zlaté slitky.")}</div>
                  </>
                )}
                {b.status === "soon" && <div className="muted tiny">{t.soonNote}</div>}
              </div>
            ))}
          </div>
          </div>
          ))}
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
    const positions = acc.positions.map((x) => ((x.brokerSymbol || x.ticker) === symbol ? { ...x, avgPrice: avg, avgManual: true, investedAcc: undefined } : x));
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

const COIN_NAMES = { BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", XRP: "XRP", ADA: "Cardano", DOGE: "Dogecoin", LTC: "Litecoin", DOT: "Polkadot", LINK: "Chainlink", AVAX: "Avalanche", BNB: "BNB", TRX: "Tron", XLM: "Stellar", SHIB: "Shiba Inu", BCH: "Bitcoin Cash", MATIC: "Polygon", ATOM: "Cosmos", UNI: "Uniswap" };
const COIN_BY_NAME = Object.fromEntries(Object.entries(COIN_NAMES).map(([k, v]) => [v.toUpperCase().replace(/\s/g, ""), k]));
const METALS = { gold: { sym: "XAU/USD", ticker: "XAU", cz: "Zlato", en: "Gold" }, silver: { sym: "XAG/USD", ticker: "XAG", cz: "Stříbro", en: "Silver" } };
const OZ = 31.1034768; // grams in a troy ounce (metal prices are per troy ounce)
const UNIT_G = { g: 1 / OZ, oz: 1, kg: 1000 / OZ };

function ManualForm({ setPortfolio, lang, t }) {
  const en = lang === "en";
  const [f, setF] = useState({ kind: "stock", ticker: "", qty: "", avg: "", currency: "USD", unit: "g" });
  const metal = METALS[f.kind];
  function add(e) {
    e.preventDefault();
    let qty = parseNum(f.qty), avg = parseNum(f.avg);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(avg)) return;
    let pos;
    if (metal) {
      const k = UNIT_G[f.unit] || 1; // units → troy ounces
      const grams = qty * k * OZ;
      qty = qty * k; avg = avg / k;
      const amt = grams >= 1000 ? `${(grams / 1000).toLocaleString("cs-CZ", { maximumFractionDigits: 3 })} kg` : `${Math.round(grams * 10) / 10} g`;
      pos = { ticker: metal.ticker, brokerSymbol: metal.sym, name: `${en ? metal.en : metal.cz} · ${amt}`, category: "commodity", qty, avgPrice: avg, currency: f.currency, statementPrice: avg };
    } else {
      const raw = f.ticker.trim().toUpperCase().replace(/\s/g, "");
      if (!raw) return;
      if (f.kind === "crypto") {
        const coin = COIN_BY_NAME[raw] || raw.replace(/[-/]?(USDT?|EUR)$/, "");
        pos = { ticker: coin, brokerSymbol: `${coin}/USD`, name: COIN_NAMES[coin] || coin, category: "crypto", qty, avgPrice: avg, currency: f.currency, statementPrice: avg };
      } else pos = { ticker: raw, brokerSymbol: raw, name: raw, qty, avgPrice: avg, currency: f.currency, statementPrice: avg };
    }
    setPortfolio((p) => {
      const m = p.brokers.manual || { accountCurrency: "CZK", positions: [] };
      const positions = [...m.positions.filter((x) => x.ticker !== pos.ticker), pos];
      return { ...p, brokers: { ...p.brokers, manual: { ...m, positions, importedAt: new Date().toISOString() } } };
    });
    setF({ ...f, ticker: "", qty: "", avg: "" });
  }
  const kinds = [["stock", en ? "Stock / ETF" : sk("Akcie / ETF")], ["crypto", en ? "Crypto" : sk("Kryptoměna")], ["gold", en ? "Gold" : sk("Zlato")], ["silver", en ? "Silver" : sk("Stříbro")]];
  const unitLabel = { g: en ? "grams" : sk("gramy"), oz: en ? "troy ounces" : sk("trojské unce"), kg: en ? "kilograms" : sk("kilogramy") };
  return (
    <form className="panel manual-form" onSubmit={add}>
      <h3 className="card-title">{t.manualTitle}</h3>
      <div className="seg manual-kind" role="group" aria-label={en ? "Type" : sk("Druh")}>
        {kinds.map(([k, l]) => <button key={k} type="button" className={f.kind === k ? "active" : ""} onClick={() => setF({ ...f, kind: k, currency: k === "gold" || k === "silver" ? "CZK" : f.currency })}>{l}</button>)}
      </div>
      <div className="form-row">
        {!metal && <label>{f.kind === "crypto" ? (en ? "Coin" : sk("Mince")) : t.ticker}<input value={f.ticker} onChange={(e) => setF({ ...f, ticker: e.target.value })} placeholder={f.kind === "crypto" ? "BTC, ETH, SOL…" : "AAPL"} /></label>}
        <label>{metal ? (en ? "Amount" : sk("Množství")) : f.kind === "crypto" ? (en ? "Amount (e.g. 0.05)" : sk("Množství (např. 0,05)")) : t.quantity}<input value={f.qty} inputMode="decimal" onChange={(e) => setF({ ...f, qty: e.target.value })} /></label>
        {metal && <label>{en ? "Unit" : sk("Jednotka")}
          <select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>{Object.keys(UNIT_G).map((u) => <option key={u} value={u}>{unitLabel[u]}</option>)}</select>
        </label>}
        <label>{metal ? (en ? `Average cost per ${f.unit}` : sk("Průměrná nákupní cena za jednotku")) : f.kind === "crypto" ? (en ? "Average cost per 1 coin" : sk("Průměrná nákupní cena za 1 minci")) : t.avgPrice}<input value={f.avg} inputMode="decimal" onChange={(e) => setF({ ...f, avg: e.target.value })} /></label>
        <label>{t.currency}
          <select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
            {["USD", "EUR", "CZK", "GBP"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <button className="btn" type="submit">{t.add}</button>
      </div>
      {f.kind !== "stock" && <p className="muted tiny">{metal ? (en ? "Physical gold or silver (bars, coins). The value follows the current world price." : sk("Fyzické zlato nebo stříbro (slitky, mince). Hodnota se počítá podle aktuální světové ceny.")) : (en ? "Crypto from Revolut, Binance, Coinbase or a wallet. The value follows the current price." : sk("Krypto z Revolutu, Binance, Coinbase nebo peněženky. Hodnota se počítá podle aktuální ceny."))}</p>}
    </form>
  );
}
