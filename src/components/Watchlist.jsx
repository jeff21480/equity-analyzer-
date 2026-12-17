import { useMemo, useState } from "react";
import { daysUntil, fmtDate, fmtMoney, fmtNum, fmtPct, tone, fmtQty } from "../lib/format.js";
import { buildOverview } from "../lib/portfolio.js";
import { fxRate, quoteSymbol } from "../data/provider.js";
import { sk } from "../lib/tr.js";
import EarningsReport from "./EarningsReport.jsx";

export default function Watchlist({
  onOpen,
  watchTickers, setWatchTickers, saved, setSaved, quotes, fundamentals, portfolio, sectorOverrides, displayCcy, lang, t, onLoadSaved, section, earnNew,
}) {
  const [repOpen, setRepOpen] = useState(null); // ticker whose quarterly report is unfolded under its event
  const [input, setInput] = useState("");
  const [mode, setMode] = useState("watch"); // watch | holdings
  const W = t.wl;

  // holdings across all brokers, merged per ticker
  const holdings = useMemo(() => {
    const { rows } = buildOverview(portfolio, quotes, displayCcy, sectorOverrides);
    const m = new Map();
    for (const r of rows) {
      const cur = m.get(r.ticker);
      if (cur) { cur.qty += r.qty; cur.valueAcc += r.valueAcc; }
      else m.set(r.ticker, { ticker: r.ticker, name: r.name, symbol: quoteSymbol(r), currency: r.currency, qty: r.qty, valueAcc: r.valueAcc, price: r.price });
    }
    return m;
  }, [portfolio, quotes, displayCcy, sectorOverrides]);

  // latest saved fair value per ticker
  const fair = {};
  for (const s of saved) {
    const k = (s.ticker || s.name || "").toUpperCase();
    if (k && !fair[k]) fair[k] = s;
  }

  const list =
    mode === "watch"
      ? watchTickers.map((tk) => ({ ticker: tk, symbol: tk, held: holdings.get(tk) }))
      : [...holdings.values()].sort((a, b) => b.valueAcc - a.valueAcc).map((h) => ({ ticker: h.ticker, symbol: h.symbol, held: h, name: h.name }));

  const rows = list.map((it) => {
    const q = quotes[it.symbol];
    const f0 = fundamentals[it.symbol] || {};
    // derive per-share dividend from yield × price when the source lacks it
    const f = { ...f0 };
    if (!Number.isFinite(f.dividendAnnual) && f.dividendYield > 0 && Number.isFinite(q?.price)) {
      f.dividendAnnual = (q.price * f.dividendYield) / 100;
      f.dividendPerPayment = f.frequency ? f.dividendAnnual / f.frequency : NaN;
    }
    const ccy = q?.currency || it.held?.currency || fair[it.ticker]?.currency || "";
    const price = q?.price;
    const k = it.held ? fxRate(it.held.currency, displayCcy) : NaN;
    const myIncome = it.held && Number.isFinite(f.dividendAnnual) ? it.held.qty * f.dividendAnnual * k : NaN;
    const myPayment = it.held && Number.isFinite(f.dividendPerPayment) ? it.held.qty * f.dividendPerPayment * k : NaN;
    const fv = fair[it.ticker];
    const upside = fv && Number.isFinite(price) && price > 0 ? (fv.base / price - 1) * 100 : NaN;
    return { ...it, q, f, ccy, price, myIncome, myPayment, fv, upside };
  });

  // upcoming events (next 45 days)
  const events = [];
  for (const r of rows) {
    const de = daysUntil(r.f.nextEarnings);
    if (de >= 0 && de <= 45) events.push({ type: "earn", ticker: r.ticker, date: r.f.nextEarnings, days: de });
    const dp = daysUntil(r.f.payDate);
    if (dp >= 0 && dp <= 45) events.push({ type: "div", ticker: r.ticker, date: r.f.payDate, days: dp, amount: r.myPayment, perShare: r.f.dividendPerPayment, ccy: r.ccy });
  }
  events.sort((a, b) => a.days - b.days);
  // quarterly results already published in the last 14 days (newest first, above the upcoming ones)
  const done = [];
  for (const r of [...holdings.values(), ...watchTickers.map((tk) => ({ ticker: tk, symbol: tk }))]) { // held + watched, whichever list is shown
    const f = fundamentals[r.symbol] || fundamentals[r.ticker];
    const le = f?.lastEarnings;
    if (!le?.date || f?.demo) continue;
    const ago = -daysUntil(le.date);
    if (ago >= 0 && ago <= 14 && !done.some((x) => x.ticker === r.ticker)) done.push({ ...le, ticker: r.ticker, symbol: r.symbol, ago, key: `${r.symbol || r.ticker}:${le.date}` });
  }
  done.sort((a, b) => a.ago - b.ago);
  const totalIncome = rows.reduce((s, r) => s + (Number.isFinite(r.myIncome) ? r.myIncome : 0), 0);
  const heldValue = rows.reduce((s, r) => s + (r.held && Number.isFinite(r.myIncome) ? r.held.valueAcc : 0), 0);

  function add(e) {
    e.preventDefault();
    const tk = input.trim().toUpperCase();
    if (!tk) return;
    if (!watchTickers.includes(tk)) setWatchTickers([...watchTickers, tk]);
    setInput("");
  }

  function exportCsv() {
    const header = ["date", "ticker", "currency", "base", "bear", "bull", "price", "upside"];
    const out = saved.map((it) => [it.date, it.ticker || it.name, it.currency, it.base, it.bear, it.bull, it.price ?? "", it.upside ?? ""]);
    const csv = [header, ...out].map((r) => r.map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "equity-analyzer-watchlist.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const inDays = (d) => (d === 0 ? W.todayLbl : d === 1 ? W.tomorrow : W.inDays(d));
  const anyDemo = Object.values(fundamentals).some((f) => f?.demo);

  const show = (k) => !section || section === k;
  return (
    <>
      {show("table") && <section className="card">
        <div className="section-head">
          <div>
            <h2>{t.watchlist}</h2>
            {anyDemo && <div className="muted small">{W.demoNote}</div>}
          </div>
          <div className="seg">
            <button className={mode === "watch" ? "active" : ""} onClick={() => setMode("watch")}>{W.modeWatch}</button>
            <button className={mode === "holdings" ? "active" : ""} onClick={() => setMode("holdings")}>{W.modeHoldings}</button>
          </div>
        </div>

        {mode === "watch" && (
          <form className="form-row" onSubmit={add}>
            <label className="grow">{t.addTicker}<input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t.tickerPh} /></label>
            <button className="btn" type="submit">{t.add}</button>
          </form>
        )}

        {!rows.length ? (
          <p className="muted">{mode === "watch" ? t.noWatch : t.noPortfolio}</p>
        ) : (
          <div className="table-wrap">
            <table className="positions">
              <thead>
                <tr>
                  <th>{t.ticker}</th>
                  <th className="num">{t.cols.price}</th>
                  <th className="num">{t.cols.day}</th>
                  <th>{W.earnings}</th>
                  <th className="num">{W.yield}</th>
                  <th className="num">{W.divPerShare}</th>
                  <th>{W.exDate}</th>
                  <th>{W.payDate}</th>
                  <th className="num">{W.held}</th>
                  <th className="num">{W.myIncome}</th>
                  {mode === "watch" && <th className="num">{t.fairValue}</th>}
                  {mode === "watch" && <th className="num">{t.upside}</th>}
                  {mode === "watch" && <th />}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const de = daysUntil(r.f.nextEarnings);
                  return (
                    <tr key={r.ticker}>
                      <td className="clickable" onClick={() => onOpen && onOpen({ ticker: r.ticker, symbol: r.symbol, name: r.name, currency: r.ccy }, r.q)}><div className="tk wl-company">{r.ticker}</div>{r.name && <div className="sub">{r.name}</div>}</td>
                      <td className="num">{fmtMoney(r.price, r.ccy, lang)}</td>
                      <td className={`num ${tone(r.q?.changePct)}`}>{fmtPct(r.q?.changePct, lang)}</td>
                      <td>
                        {r.f.nextEarnings ? (
                          <>
                            <div>{fmtDate(r.f.nextEarnings, lang)}</div>
                            <div className={`sub ${de <= 7 ? "soon-txt" : ""}`}>{inDays(de)}</div>
                          </>
                        ) : "—"}
                      </td>
                      <td className="num">{r.f.dividendYield > 0 ? fmtPct(r.f.dividendYield, lang, 2, false) : W.noDiv}</td>
                      <td className="num">
                        {r.f.dividendYield > 0 ? (
                          <>
                            <div>{fmtMoney(r.f.dividendAnnual, r.ccy, lang)}</div>
                            <div className="sub">{W.perPayment(fmtMoney(r.f.dividendPerPayment, r.ccy, lang), r.f.frequency)}</div>
                          </>
                        ) : "—"}
                      </td>
                      <td>{fmtDate(r.f.exDate, lang)}</td>
                      <td>{fmtDate(r.f.payDate, lang)}</td>
                      <td className="num">{r.held ? fmtQty(r.held.qty, lang, 4) : "—"}</td>
                      <td className="num">
                        {Number.isFinite(r.myIncome) && r.myIncome > 0 ? (
                          <>
                            <div className="up strong">{fmtMoney(r.myIncome, displayCcy, lang, 0)}</div>
                            <div className="sub">{W.fromValue(fmtMoney(r.held.valueAcc, displayCcy, lang, 0))}</div>
                          </>
                        ) : "—"}
                      </td>
                      {mode === "watch" && <td className="num">{r.fv ? fmtMoney(r.fv.base, r.fv.currency, lang) : "—"}</td>}
                      {mode === "watch" && <td className={`num ${tone(r.upside)}`}>{fmtPct(r.upside, lang)}</td>}
                      {mode === "watch" && (
                        <td><button className="mini danger" onClick={() => setWatchTickers(watchTickers.filter((x) => x !== r.ticker))}>{t.remove}</button></td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalIncome > 0 && (
          <div className="income-box">
            {W.incomeTotal(fmtMoney(totalIncome, displayCcy, lang, 0), fmtMoney(heldValue, displayCcy, lang, 0), fmtPct(heldValue ? (totalIncome / heldValue) * 100 : NaN, lang, 2, false))}
          </div>
        )}
      </section>}

      {section === "events" && !events.length && !done.length && <p className="muted" style={{ margin: "8px 0" }}>{lang === "en" ? "No results or dividends coming up for your stocks in the next weeks." : sk("U vašich akcií teď v nejbližších týdnech nejsou žádné výsledky ani dividendy.")}</p>}
      {show("events") && done.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: 12 }}>{lang === "en" ? "Results published" : sk("Zveřejněné výsledky")}</h2>
          <ul className="events ev-done">
            {done.map((e) => {
              const cz = lang !== "en";
              const surp = Number.isFinite(e.epsActual) && Number.isFinite(e.epsEstimate) && e.epsEstimate !== 0 ? ((e.epsActual - e.epsEstimate) / Math.abs(e.epsEstimate)) * 100 : NaN;
              const revSurp = Number.isFinite(e.revenueActual) && Number.isFinite(e.revenueEstimate) && e.revenueEstimate ? ((e.revenueActual - e.revenueEstimate) / e.revenueEstimate) * 100 : NaN;
              const bn = (v) => (v >= 1e9 ? `${fmtNum(v / 1e9, cz ? "cz" : "en", 2)} ${cz ? sk("mld.") : "B"} $` : `${fmtNum(v / 1e6, cz ? "cz" : "en", 0)} ${cz ? sk("mil.") : "M"} $`);
              const isNew = earnNew?.has(e.key);
              const open = repOpen === e.ticker;
              return (
                <li key={e.key} className={`ev-done-li${isNew ? " new" : ""}`}>
                  <button className="ev-done-btn" onClick={() => setRepOpen(open ? null : e.ticker)} aria-expanded={open}>
                    <span className="ev-badge done">{cz ? sk("Výsledky") : "Results"}{e.quarter ? ` Q${e.quarter}` : ""}</span>
                    <span className="tk">{e.ticker}{isNew && <em className="ev-new">{cz ? sk("NOVÉ") : "NEW"}</em>}</span>
                    <span className="ev-done-txt">
                      <span className="muted">{fmtDate(e.date, lang)} · {e.ago === 0 ? (cz ? sk("dnes") : "today") : e.ago === 1 ? (cz ? sk("včera") : "yesterday") : (cz ? sk`před ${e.ago} dny` : `${e.ago} days ago`)}</span>
                      {Number.isFinite(e.epsActual) && <span>{cz ? sk("Zisk na akcii") : "EPS"} <b>{fmtNum(e.epsActual, cz ? "cz" : "en", 2)} $</b>{Number.isFinite(e.epsEstimate) && <> {cz ? sk("vs. odhad") : "vs. est."} {fmtNum(e.epsEstimate, cz ? "cz" : "en", 2)} $</>}{Number.isFinite(surp) && <b className={tone(surp)}> ({surp > 0 ? "+" : ""}{fmtPct(surp, lang, 1, false)})</b>}</span>}
                      {Number.isFinite(e.revenueActual) && <span>{cz ? sk("Tržby") : "Revenue"} <b>{bn(e.revenueActual)}</b>{Number.isFinite(revSurp) && <b className={tone(revSurp)}> ({revSurp > 0 ? "+" : ""}{fmtPct(revSurp, lang, 1, false)} {cz ? sk("vs. odhad") : "vs. est."})</b>}</span>}
                      {Number.isFinite(surp) && (() => {
                        const mixed = Number.isFinite(revSurp) && Math.sign(revSurp) !== Math.sign(surp) && Math.abs(revSurp) >= 0.1;
                        if (mixed) return <span className="ev-verdict">{surp > 0 ? (cz ? sk("⚖️ Zisk lepší, tržby horší, než analytici čekali") : "⚖️ EPS beat, revenue missed") : (cz ? sk("⚖️ Tržby lepší, zisk horší, než analytici čekali") : "⚖️ Revenue beat, EPS missed")}</span>;
                        return <span className={`ev-verdict ${tone(surp)}`}>{surp > 0 ? (cz ? sk("👍 Lepší, než analytici čekali") : "👍 Beat expectations") : surp < 0 ? (cz ? sk("👎 Horší, než analytici čekali") : "👎 Missed expectations") : (cz ? sk("Přesně podle odhadu") : "In line")}</span>;
                      })()}
                    </span>
                    <i aria-hidden="true">{open ? "▴" : "▾"}</i>
                  </button>
                  {open && (
                    <div className="ev-rep">
                      <EarningsReport symbol={e.symbol || e.ticker} lang={lang} />
                      {onOpen && <button className="link-btn" onClick={() => onOpen({ ticker: e.ticker, symbol: e.symbol || e.ticker })}>{cz ? sk("Otevřít detail akcie →") : "Open stock detail →"}</button>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {show("events") && events.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: 12 }}>{W.upcoming}</h2>
          <ul className="events">
            {events.map((e, i) => (
              <li key={i}>
                <span className={`ev-badge ${e.type}`}>{e.type === "earn" ? W.evEarn : W.evDiv}</span>
                <span className="tk">{e.ticker}</span>
                <span className="muted">{fmtDate(e.date, lang)} · {inDays(e.days)}</span>
                <span className="num">
                  {e.type === "div"
                    ? Number.isFinite(e.amount) && e.amount > 0
                      ? <span className="up strong">+{fmtMoney(e.amount, displayCcy, lang, 0)}</span>
                      : W.perShare(fmtMoney(e.perShare, e.ccy, lang))
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {show("saved") && saved.length > 0 && <section className="card">
        <div className="section-head">
          <h2>{t.savedDcf}</h2>
          <div className="row-actions">
            <button className="btn secondary small" onClick={exportCsv} disabled={!saved.length}>{t.exportCsv}</button>
            <button className="btn secondary small danger" onClick={() => setSaved([])} disabled={!saved.length}>{t.clear}</button>
          </div>
        </div>
        {!saved.length ? (
          <p className="muted">{t.noSaved}</p>
        ) : (
          <div className="table-wrap">
            <table className="positions">
              <thead>
                <tr>
                  <th>{t.ticker}</th>
                  <th className="num">{t.fairValue}</th>
                  <th className="num">Bear → Bull</th>
                  <th className="num">{t.cols.price}</th>
                  <th className="num">{t.upside}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {saved.map((it, i) => (
                  <tr key={i}>
                    <td><div className="sv-tk"><button className="sv-del" onClick={() => { if (window.confirm(lang === "en" ? `Remove the valuation of ${it.ticker || it.name}?` : sk`Odebrat ocenění ${it.ticker || it.name}?`)) setSaved(saved.filter((_, j) => j !== i)); }} aria-label={t.remove} title={t.remove}>✕</button><div><div className="tk">{it.ticker || it.name}</div><div className="sub">{it.date}{it.modelName ? ` · ${it.modelName}` : ""}</div></div></div></td>
                    <td className="num strong">{fmtMoney(it.base, it.currency, lang)}</td>
                    <td className="num">{fmtMoney(it.bear, "", lang)} → {fmtMoney(it.bull, "", lang)}</td>
                    <td className="num">{it.price != null ? fmtMoney(it.price, it.currency, lang) : "—"}</td>
                    <td className={`num ${tone(it.upside)}`}>{it.upside != null ? fmtPct(it.upside, lang) : "—"}</td>
                    <td className="nowrap">
                      <button className="mini" onClick={() => onLoadSaved(it)}>{t.load}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}
    </>
  );
}
