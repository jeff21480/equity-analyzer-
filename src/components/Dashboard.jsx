import { Fragment, useState } from "react";
import { buildOverview, cashTotal, sectorBreakdown, withCash } from "../lib/portfolio.js";
import { fmtMoney, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";
import StatTiles from "./StatTiles.jsx";
import SectorDonut from "./SectorDonut.jsx";
import HealthCard from "./HealthCard.jsx";
import Dividends, { dividendRows } from "./Dividends.jsx";
import PortfolioFx from "./PortfolioFx.jsx";
import SharePortfolio from "./SharePortfolio.jsx";
import TaxCard from "./TaxCard.jsx";
import TaxReport from "./TaxReport.jsx";
import PortfolioHistory from "./PortfolioHistory.jsx";
import PfOutlook from "./PfOutlook.jsx";
import TickerLogo from "./TickerLogo.jsx";
import { fxRate } from "../data/provider.js";
import { brokerById } from "../brokers/index.js";
import { brokerColor, periodOf, brokerOrder } from "../lib/brokerUi.js";
import { buildRows } from "../lib/portfolio.js";
import { useLogos } from "../lib/useLogos.js";
import { quoteSymbol } from "../data/provider.js";
import { fmtDate, fmtQty, cleanName } from "../lib/format.js";
import { sk } from "../lib/tr.js";
import { TargetLine } from "./TargetPrice.jsx";
import TargetMix from "./TargetMix.jsx";

export default function Dashboard({ only = null, perfExtra = null, mixExtra = null, mixGoal, setMixGoal, divGoal, setDivGoal, targets = {}, setTarget, taxLocked = false, taxArchive, setTaxArchive, onSectorChange, header, pfHistory, fullPortfolio, saved = [], onRemovePosition, toast, onAddBroker, onOpenBroker, onRemoveBroker, onAvgChange, onAddBuy, onOpen, grouped = false, portfolio, quotes, sectorOverrides, riskOverrides, watchTickers, fundamentals, baseCcy, lang, t, goTab }) {
  const { rows, total } = buildOverview(portfolio, quotes, baseCcy, sectorOverrides, riskOverrides);
  const sectors = sectorBreakdown(rows);
  const brokers = Object.keys(portfolio.brokers || {}).length;
  const cash = cashTotal(Object.values(portfolio.brokers || {}), baseCcy);
  const sectorsCash = withCash(sectors, cash);

  // statement without a purchase price (e.g. Tastytrade, bought before the uploaded months) → type it in
  const askAvg = (e, r) => {
    e.stopPropagation();
    const v = window.prompt(lang === "en" ? `Purchase price of ${r.ticker} per share (${r.currency})` : sk`Nákupní cena ${r.ticker} za 1 kus (${r.currency})`);
    if (v != null && String(v).trim()) onAvgChange(r.brokerIds[0], r, v);
  };
  const canAsk = (r) => !Number.isFinite(r.buyPrice) && onAvgChange && r.brokerIds.length === 1;
  const fillBtn = (r) => <button className="pf-fill-avg" onClick={(e) => askAvg(e, r)} title={lang === "en" ? "The statement has no purchase price – type it in" : sk("Výpis nákupní cenu neobsahuje – zadejte ji")}>✏️ {lang === "en" ? "add" : sk("doplnit")}</button>;
  // merge same ticker held at several brokers
  const mergeRows = (keyOf) => {
  const byTicker = new Map();
  for (const r of rows) {
    const k = keyOf(r);
    const cur = byTicker.get(k);
    const bn = brokerById(r.brokerId)?.name || r.brokerId;
    const avgW = Number.isFinite(r.avgPrice) && r.qty > 0 ? r.avgPrice * r.qty : NaN;
    if (!cur) byTicker.set(k, { ...r, brokerNames: [bn], brokerIds: [r.brokerId], _avgSum: avgW, _avgQty: Number.isFinite(avgW) ? r.qty : 0 });
    else {
      if (Number.isFinite(avgW)) { cur._avgSum = (Number.isFinite(cur._avgSum) ? cur._avgSum : 0) + avgW; cur._avgQty += r.qty; }
      if (!cur.brokerNames.includes(bn)) { cur.brokerNames.push(bn); cur.brokerIds.push(r.brokerId); }
      cur.qty = (cur.qty || 0) + (r.qty || 0);
      cur.valueAcc += r.valueAcc;
      cur.investedAcc += r.investedAcc;
      cur.plAcc += r.plAcc;
      cur.dayChangeAcc += r.dayChangeAcc;
    }
  }
  return [...byTicker.values()].sort((a, b) => b.valueAcc - a.valueAcc);
  };
  const stocks = mergeRows((r) => (grouped ? `${r.ticker}|${r.brokerId}` : r.ticker)); // "Dohromady": each broker in its own block
  // the analyses (results, dividends, health, sharing) always count one stock once, even when it is held at several brokers
  const merged = grouped ? mergeRows((r) => r.ticker) : stocks;
  // "Dohromady" view: one block per broker (header with its value and result), not mixed together
  const listGroups = grouped
    ? brokerOrder(portfolio.brokers).map((id) => {
        const list = stocks.filter((r) => r.brokerIds[0] === id);
        const v = list.reduce((s, r) => s + (r.valueAcc || 0), 0);
        const pl = list.reduce((s, r) => s + (Number.isFinite(r.plAcc) ? r.plAcc : 0), 0);
        return { id, rows: list, head: list.length ? (
          <li className="pf-group" style={{ "--bk": brokerColor(id) }}>
            <span className="pf-g-name"><i />{brokerById(id)?.name || id}<span className="muted small"> · {list.length} {lang === "en" ? "positions" : list.length >= 2 && list.length <= 4 ? sk("pozice") : list.length === 1 ? sk("pozice") : sk("pozic")}</span></span>
            <span className="pf-g-sum"><b>{fmtMoney(v, baseCcy, lang, 0)}</b> <span className={tone(pl)}>{fmtSignedMoney(pl, baseCcy, lang, 0)}</span></span>
          </li>) : null };
      })
    : [{ id: "all", rows: stocks, head: null }];
  const [confirmRm, setConfirmRm] = useState(null); // ticker waiting for the 2nd click
  // my saved fair-price valuations (Odhad hodnoty tab), newest per ticker
  const fair = {};
  for (const v of saved) {
    const k = (v.ticker || v.name || "").toUpperCase().replace(/\.(US)$/, "");
    if (k && !fair[k]) fair[k] = v;
  }
  for (const r of grouped ? [...stocks, ...merged] : stocks) {
    const tk = String(r.ticker).toUpperCase();
    r.fv = fair[tk] || fair[tk.replace(/\.[A-Z]+$/, "")] || null;
    if (r.fv && !(r.fv.base > 0)) r.fv = null; // a negative / zero "fair value" means nothing – show "—"
    r.fvUp = r.fv && Number.isFinite(r.fv.base) && r.price > 0 ? (r.fv.base / r.price - 1) * 100 : NaN;
    // more than 4× off the price → almost surely wrong input data (other currency / per ordinary share)
    r.fvOdd = r.fv && r.price > 0 && (r.fv.base / r.price > 4 || r.fv.base / r.price < 0.25);
    // average purchase price per share in the stock's currency
    r.buyPrice = r._avgQty > 0 ? r._avgSum / r._avgQty
      : r.qty > 0 && Number.isFinite(r.investedAcc) ? r.investedAcc / r.qty / fxRate(r.currency, baseCcy) : NaN;
    r.plPct = r.investedAcc ? (r.plAcc / r.investedAcc) * 100 : NaN;
  }
  const logos = useLogos(stocks.map(quoteSymbol));
  const allTrades = Object.entries(portfolio.brokers || {})
    .flatMap(([id, acc]) => {
      const k = fxRate(acc.accountCurrency, baseCcy);
      const bn = brokerById(id)?.name || id;
      return (acc.trades || []).map((x) => ({ ...x, pl: x.pl * k, fees: x.fees * k, brokerName: bn }));
    })
    .sort((a, b) => String(b.closeTime).localeCompare(String(a.closeTime)));

  const divRows = dividendRows(merged, fundamentals);
  const divYear = divRows.reduce((s, r) => s + r.annual, 0);
  const divYield = total.value ? (divYear / total.value) * 100 : NaN;

  return (
    <>
    <div className="dash">
      <section className={`card dash-main ${header ? "one-card" : ""}`}>
        {header ? header(<>
          {rows.length > 0 && <SharePortfolio compact sectors={sectorsCash} stocks={merged} lang={lang} toast={toast} />}
          <button className="pfs-ico pfs-add" onClick={() => onAddBroker?.()} title={lang === "en" ? "Add broker" : sk("Přidat brokera")} aria-label={lang === "en" ? "Add broker" : sk("Přidat brokera")}>＋</button>
        </>) : (
          <div className="section-head">
            <h2>{t.myStocks}</h2>
            <div className="row-actions dash-acts">
              {rows.length > 0 && <SharePortfolio sectors={sectorsCash} stocks={merged} lang={lang} toast={toast} />}
              <button className="btn small add-bk" onClick={() => onAddBroker?.()}>＋ {lang === "en" ? "Add broker" : sk("Přidat brokera")}</button>
            </div>
          </div>
        )}

        {only ? null : !rows.length ? (
          <p className="muted">{t.noPortfolio}</p>
        ) : (
          <>
            {onAddBuy && (() => { const one = grouped ? null : Object.keys(portfolio.brokers || {})[0] || null; const nm = one && one !== "manual" ? brokerById(one)?.name || one : null;
              return <div className="pf-addbuy-bar"><button className="pf-addbuy-btn" onClick={() => onAddBuy(one)}>➕ {lang === "en" ? (nm ? `Add a purchase to ${nm}` : "Add a purchase") : nm ? sk`Přidat nákup do ${nm}` : sk("Přidat nákup")}</button>
                <button className="pf-addbuy-btn pf-addsell-btn" onClick={() => onAddBuy(one, "sell")}>➖ {lang === "en" ? "Add a sale" : sk("Přidat prodej")}</button>
                <span className="muted small">{lang === "en" ? "bought or sold? add it without a statement" : sk("přikoupili nebo prodali jste? zapište to bez nahrávání výpisu")}</span></div>; })()}
            <div className="pf-table">
              <div className="pf-head">
                <span />
                <span>{lang === "en" ? "Stock" : sk("Titul")}</span>
                <span className="pf-c-buy">{lang === "en" ? "Buy price" : sk("Nákupní cena")}</span>
                <span className="pf-c-num">{lang === "en" ? "Price" : sk("Cena")}</span>
                <span className="pf-c-fv">{lang === "en" ? "Estimate" : sk("Odhad")}</span>
                <span className="pf-c-mid">{lang === "en" ? "Today" : sk("Dnes")}</span>
                <span className="pf-c-pl">{lang === "en" ? "Gain / loss" : sk("Zisk / ztráta")}</span>
                <span className="pf-c-num">{lang === "en" ? "Value" : sk("Hodnota")}</span>
                <span />
              </div>
              <ul className="pf-list">
                {listGroups.map((g) => (<Fragment key={g.id}>{g.head}{g.rows.map((r) => (
                  <li key={`${r.ticker}|${r.brokerIds[0]}`} className="pf-row clickable" onClick={() => onOpen({ ticker: r.ticker, symbol: quoteSymbol(r), name: r.name, currency: r.currency, category: r.category }, quotes[quoteSymbol(r)])}>
                    {/* phone layout (watchlist style) – desktop keeps the table cells below */}
                    <div className="pf-m">
                      <div className="wl3-ico"><TickerLogo ticker={r.ticker} symbol={quoteSymbol(r)} name={r.name} url={logos[quoteSymbol(r)]} size={48} /></div>
                      <div className="wl3-main">
                        <div className="wl3-name"><b>{cleanName(r.name, r.ticker) || r.ticker}</b><span className="wl3-pill">{String(r.ticker).replace(/\.[A-Z]+$/, "")}</span></div>
                        <div className="wl3-sub">
                          <span className={`wl3-chg ${tone(r.dayChangePct)}`}>{Number.isFinite(r.dayChangePct) ? `${r.dayChangePct > 0 ? "+" : ""}${fmtPct(r.dayChangePct, lang, 2, false).replace(/\s/g, "")}` : "—"}</span>
                          {Number.isFinite(r.dayChangeAcc) && <span className={`pf-m-day ${tone(r.dayChangeAcc)}`}>{fmtSignedMoney(r.dayChangeAcc, baseCcy, lang, 0)}</span>}
                        </div>
                        <TargetLine price={r.price} target={targets[r.ticker]} ccy={r.currency} lang={lang} className="pf-tgt-m" />
                        <div className="pf-m-meta">{fmtQty(r.qty, lang)} {lang === "en" ? "sh." : sk("ks")} · {fmtMoney(r.price, r.currency, lang)} · {lang === "en" ? "bought" : sk("nákup")} {Number.isFinite(r.buyPrice) ? fmtMoney(r.buyPrice, "", lang) : canAsk(r) ? fillBtn(r) : "—"}</div>
                      </div>
                      <div className="pf-m-right">
                        <b>{fmtMoney(r.valueAcc, baseCcy, lang, 0)}</b>
                        {Number.isFinite(r.plAcc) && <span className={`wl3-pl ${r.plAcc >= 0 ? "up" : "down"}`}>{fmtSignedMoney(r.plAcc, baseCcy, lang, 0)}</span>}
                        {Number.isFinite(r.plPct) && <span className={`pf-m-plpct ${tone(r.plPct)}`}>{fmtPct(r.plPct, lang)}</span>}
                      </div>
                    </div>
                    <TickerLogo ticker={r.ticker} name={r.name} url={logos[quoteSymbol(r)]} size={30} />
                    <div className="pf-id">
                      <div className="tk wl-company">{r.ticker}</div>
                      <div className="sub pf-name" title={r.name}>{cleanName(r.name, r.ticker)}</div>
                      <div className="sub pf-qty">{fmtQty(r.qty, lang)} {lang === "en" ? "sh." : sk("ks")}</div>
                      <TargetLine price={r.price} target={targets[r.ticker]} ccy={r.currency} lang={lang} className="pf-tgt-d" />
                    </div>
                    <div className="pf-c-buy pf-num">{Number.isFinite(r.buyPrice) ? fmtMoney(r.buyPrice, r.currency, lang) : canAsk(r) ? fillBtn(r) : "—"}</div>
                    <div className="pf-c-num pf-num pf-cell-price">
                      <div>{fmtMoney(r.price, r.currency, lang)}</div>
                      <div className="sub pf-buy-m">{lang === "en" ? "bought" : sk("nákup")} {Number.isFinite(r.buyPrice) ? fmtMoney(r.buyPrice, "", lang) : "—"}</div>
                      {r.fv && Number.isFinite(r.fv.base) && <div className={`sub pf-fv-m ${r.fvUp >= 0 ? "up" : "down"}`}>{lang === "en" ? "est." : sk("odh.")} {fmtMoney(r.fv.base, "", lang, r.fv.base < 100 ? 2 : 0)}{Number.isFinite(r.fvUp) ? ` ${r.fvUp >= 0 ? "▲" : "▼"}${fmtPct(Math.abs(r.fvUp), lang, 0, false).replace(" ", "")}` : ""}</div>}
                    </div>
                    <div className="pf-c-fv" title={r.fvOdd ? (lang === "en" ? "More than 4× away from the price – check the inputs" : sk`Odhad se od ceny liší víc než 4× – zkontrolujte vstupní data (${r.fv.modelName || ""} · ${r.fv.date || ""})`) : r.fv ? `${r.fv.modelName || ""} · ${r.fv.date || ""}` : (lang === "en" ? "Not valued yet – use the Fair price tab" : sk("Zatím neoceněno – spočítejte v záložce Odhad hodnoty"))}>
                      {r.fv && Number.isFinite(r.fv.base) ? (
                        <>
                          <div className="wl-fv-v">{fmtMoney(r.fv.base, "", lang, r.fv.base < 100 ? 2 : 0)}</div>
                          {Number.isFinite(r.fvUp) && <div className={`wl-fv-p ${r.fvUp >= 0 ? "up" : "down"}`}>{r.fvUp >= 0 ? "▲" : "▼"}{fmtPct(Math.abs(r.fvUp), lang, 0, false).replace(" ", "")}</div>}
                        </>
                      ) : <span className="muted">—</span>}
                    </div>
                    <div className="pf-c-mid">
                      <span className={`day-pill small ${tone(r.dayChangePct)}`}>{Number.isFinite(r.dayChangePct) ? `${r.dayChangePct > 0 ? "↑" : r.dayChangePct < 0 ? "↓" : ""} ${fmtPct(Math.abs(r.dayChangePct), lang, 2, false)}` : "—"}</span>
                      <div className={`sub ${tone(r.dayChangeAcc)}`}>{Number.isFinite(r.dayChangeAcc) ? fmtSignedMoney(r.dayChangeAcc, baseCcy, lang, 0) : ""}</div>
                    </div>
                    <div className="pf-c-pl pf-num">
                      <div className={tone(r.plAcc)}>{Number.isFinite(r.plAcc) ? fmtSignedMoney(r.plAcc, baseCcy, lang, 0) : "—"}</div>
                      <div className={`sub ${tone(r.plPct)}`}>{Number.isFinite(r.plPct) ? fmtPct(r.plPct, lang) : ""}</div>
                    </div>
                    <div className="pf-c-num pf-num pf-cell-value">
                      <div className="strong">{fmtMoney(r.valueAcc, baseCcy, lang, 0)}</div>
                      <div className={`sub pf-pl-m ${tone(r.plAcc)}`}>{Number.isFinite(r.plAcc) ? fmtSignedMoney(r.plAcc, baseCcy, lang, 0) : ""}</div>
                    </div>
                    <div className="pf-fullname">{cleanName(r.name, r.ticker)}</div>
                    <button className="pf-x" title={lang === "en" ? "Remove from portfolio" : sk("Odebrat z portfolia")} aria-label={lang === "en" ? `Remove ${r.ticker}` : sk`Odebrat ${r.ticker}`}
                      onClick={(e) => { e.stopPropagation(); setConfirmRm(r.ticker); }}>✕</button>
                    {confirmRm === r.ticker && (
                      <div className="pf-confirm" onClick={(e) => e.stopPropagation()}>
                        <span><span className="pf-cf-long">{lang === "en" ? `Remove ${r.ticker} from your portfolio?` : sk`Odebrat ${r.ticker} z portfolia?`}</span><span className="pf-cf-short">{lang === "en" ? `Remove ${r.ticker}?` : sk`Odebrat ${r.ticker}?`}</span></span>
                        <button className="btn small pf-confirm-yes" onClick={() => { setConfirmRm(null); onRemovePosition?.(r.ticker); }}>{lang === "en" ? "Really remove" : sk("Skutečně odebrat")}</button>
                        <button className="btn secondary small" onClick={() => setConfirmRm(null)}>{lang === "en" ? "Cancel" : sk("Zrušit")}</button>
                      </div>
                    )}
                  </li>
                ))}</Fragment>))}
              </ul>
            </div>
          </>
        )}
        {rows.length > 0 && !header && (
          <button className="trades-link" onClick={() => goTab("trades")}>
            <span>
              <b>{t.trades.title}</b>
              <span className="muted small"> · {allTrades.length ? t.trades.linkSummary(allTrades.length) : t.trades.linkEmpty}</span>
            </span>
            <span className="link-arrow">→</span>
          </button>
        )}
      </section>

    </div>
    {rows.length > 0 && only && (
      <div className={`analysis an-only an-${only}`}>
        {only === "perf" && <>
          <section className="card an-history">
            <PortfolioHistory history={pfHistory} baseCcy={baseCcy} lang={lang} />
          </section>
          {perfExtra}
          {total.value > 0 && <section className="card an-outlook"><PfOutlook value={total.value} baseCcy={baseCcy} lang={lang} /></section>}
        </>}
        {only === "mix" && <>
          <section className="card an-sectors">
            <SectorDonut data={sectorsCash} rows={rows} currency={baseCcy} lang={lang} title={t.sectors} onSectorChange={onSectorChange} />
          </section>
          {setMixGoal && <section className="card an-tmix"><TargetMix rows={rows} cash={cash} baseCcy={baseCcy} lang={lang} goal={mixGoal} setGoal={setMixGoal} /></section>}
          {mixExtra}
          <section className="card an-health">
            <HealthCard rows={rows} sectors={sectors} stocks={merged} brokers={brokers} divYield={divYield} lang={lang} t={t} />
          </section>
          <section className="card an-fx">
            <PortfolioFx rows={rows} total={total} ccy={baseCcy} lang={lang} demo={Object.values(quotes).some((q) => q?.demo)} />
          </section>
        </>}
        {only === "div" && <section className="card an-divs">
          <Dividends receivedByMonth={(() => {
            // per month, last 12 months (same source as the total below)
            const from = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })(), out = {};
            for (const acc of Object.values((fullPortfolio || portfolio).brokers || {})) {
              const k = fxRate(acc.accountCurrency, baseCcy), per = {};
              for (const st of Object.values(acc.statements || {})) for (const [m, x] of Object.entries(st.cashSummary?.byMonth || {})) if (m >= from) per[m] = Math.max(per[m] || 0, (x.div || 0) * k);
              for (const [m, v] of Object.entries(per)) out[m] = (out[m] || 0) + v;
            }
            return out;
          })()} received={(() => {
            // dividends actually received in the last 12 months (statements uploaded with the newer import)
            const from = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })();
            let sum = 0, known = false;
            for (const acc of Object.values((fullPortfolio || portfolio).brokers || {})) {
              const k = fxRate(acc.accountCurrency, baseCcy), per = {};
              for (const st of Object.values(acc.statements || {})) for (const [m, x] of Object.entries(st.cashSummary?.byMonth || {})) if (m >= from) { per[m] = Math.max(per[m] || 0, (x.div || 0) * k); known = true; }
              sum += Object.values(per).reduce((a, b) => a + b, 0);
            }
            return known ? sum : NaN;
          })()} divGoal={divGoal} setDivGoal={setDivGoal} stocks={merged} fundamentals={fundamentals} baseCcy={baseCcy} lang={lang} onOpen={(st) => onOpen(st, quotes[st.symbol])} />
        </section>}
        {only === "tax" && <>
          <TaxCard portfolio={portfolio} quotes={quotes} lang={lang} onOpen={(st) => onOpen(st, quotes[st.symbol])} />
          <TaxReport portfolio={fullPortfolio || portfolio} lang={lang} archive={taxArchive} setArchive={setTaxArchive} toast={toast} locked={taxLocked} />
        </>}
      </div>
    )}
    </>
  );
}
