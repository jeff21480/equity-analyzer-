import { useEffect, useMemo, useState } from "react";
import { daysUntil, fmtDate, fmtMoney, fmtPct, tone } from "../lib/format.js";
import { getLogos, quoteSymbol } from "../data/provider.js";
import TickerLogo from "./TickerLogo.jsx";
import { MAG7, EXCHANGES } from "../data/markets.js";
import { upcomingClosures } from "../data/holidays.js";

// Home: stocks from imported statements first (automatic), then the watchlist.
export default function Home({ portfolio, watchTickers, setWatchTickers, quotes, fundamentals, saved, lang, t }) {
  const H = t.home;
  const [input, setInput] = useState("");

  // holdings across brokers, one tile per ticker
  const holdings = useMemo(() => {
    const m = new Map();
    for (const acc of Object.values(portfolio.brokers || {})) {
      for (const p of acc.positions || []) {
        if (!m.has(p.ticker)) m.set(p.ticker, { ticker: p.ticker, name: p.name, symbol: quoteSymbol(p), currency: p.currency });
      }
    }
    return [...m.values()];
  }, [portfolio]);

  const fair = {};
  for (const s of saved) {
    const k = (s.ticker || s.name || "").toUpperCase();
    if (k && !fair[k]) fair[k] = s;
  }

  const heldSet = new Set(holdings.map((h) => h.ticker));
  const watchOnly = watchTickers.filter((tk) => !heldSet.has(tk));
  const shown = new Set([...heldSet, ...watchOnly]);
  // order: my holdings → my watchlist → Magnificent 7 (always present)
  const tiles = [
    ...holdings.map((h) => ({ ...h, held: true })),
    ...watchOnly.map((tk) => ({ ticker: tk, symbol: tk, name: MAG7.find((m) => m.ticker === tk)?.name, held: false })),
    ...MAG7.filter((m) => !shown.has(m.ticker)).map((m) => ({ ticker: m.ticker, symbol: m.ticker, name: m.name, mag7: true })),
  ];

  const [logos, setLogos] = useState({});
  const logoKey = tiles.map((x) => x.symbol).join(",");
  useEffect(() => {
    if (logoKey) getLogos(logoKey.split(",")).then(setLogos);
  }, [logoKey]);

  function add(e) {
    e.preventDefault();
    const tk = input.trim().toUpperCase();
    if (tk && !watchTickers.includes(tk)) setWatchTickers([...watchTickers, tk]);
    setInput("");
  }

  const gainers = tiles.filter((x) => quotes[x.symbol]?.changePct > 0).length;
  const losers = tiles.filter((x) => quotes[x.symbol]?.changePct < 0).length;

  const closures = upcomingClosures(EXCHANGES, 3);
  const when = (c) => {
    const d = new Date(c.date + "T12:00:00Z").toLocaleDateString(lang === "en" ? "en-GB" : "cs-CZ", { weekday: "long", day: "numeric", month: "numeric", timeZone: "UTC" });
    return c.inDays === 0 ? `${H.todayCap} (${d})` : c.inDays === 1 ? `${H.tomorrowCap} (${d})` : d;
  };

  return (
    <>
    {closures.length > 0 && (
      <div className="closure-box">
        {closures.map((c, i) => (
          <div key={i} className="closure-row">
            <span className="closure-ico" aria-hidden="true">{c.closed ? "⛔" : "⏰"}</span>
            <span>
              <b>{when(c)}</b>{" "}
              {c.closed ? H.exClosed(c.ex.label) : H.exEarly(c.ex.label, c.early)}
              {" – "}{c.name[lang] || c.name.cz}
            </span>
          </div>
        ))}
        <div className="muted tiny" style={{ marginTop: 4 }}>{H.holidayNote}</div>
      </div>
    )}
    <section className="card">
      <div className="section-head">
        <div>
          <h2>{H.myWatchlist}</h2>
          {tiles.length > 0 && <div className="muted small">{H.summary(gainers, losers)}</div>}
        </div>
      </div>

      <form className="form-row" onSubmit={add}>
        <label className="grow">
          {t.addTicker}
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t.tickerPh} />
        </label>
        <button className="btn" type="submit">{t.add}</button>
      </form>

      {!tiles.length ? (
        <p className="muted">{H.emptyWatch}</p>
      ) : (
        <ul className="wl-list">
          {tiles.map((it) => {
            const q = quotes[it.symbol];
            const f = fundamentals[it.symbol] || {};
            const fv = fair[it.ticker];
            const up = fv && q?.price ? (fv.base / q.price - 1) * 100 : NaN;
            const de = daysUntil(f.nextEarnings);
            return (
              <li key={it.ticker} className="wl-row">
                <TickerLogo ticker={it.ticker} name={it.name} url={logos[it.symbol]} />
                <div className="wl-id">
                  <div className="wl-name-line">
                    <span className="tk">{it.ticker}</span>
                    {it.held && <span className="held-badge">{H.inPortfolio}</span>}
                    {it.mag7 && <span className="mag7-badge" title="Magnificent 7">Mag 7</span>}
                  </div>
                  <div className="sub">{it.name || ""}</div>
                </div>
                <div className="wl-info">
                  {f.nextEarnings && (
                    <span className={de <= 7 ? "soon-txt" : ""}>{t.earningsShort}: {fmtDate(f.nextEarnings, lang)}</span>
                  )}
                  {f.dividendYield > 0 && <span>{t.wl.yield}: {fmtPct(f.dividendYield, lang, 2, false)}</span>}
                  {fv && <span className={tone(up)}>{t.fairValue}: {fmtMoney(fv.base, fv.currency, lang, 0)} ({fmtPct(up, lang, 0)})</span>}
                </div>
                <div className="wl-quote">
                  <div className="wl-price">{q ? fmtMoney(q.price, q.currency || it.currency || "", lang) : "—"}</div>
                  <div className={`wl-chg ${tone(q?.changePct)}`}>
                    {q ? `${q.changePct > 0 ? "▲ " : q.changePct < 0 ? "▼ " : ""}${fmtPct(q.changePct, lang)}` : "—"}
                  </div>
                </div>
                <div className="wl-act">
                  {!it.held && !it.mag7 && (
                    <button className="wl-x" title={t.remove} onClick={() => setWatchTickers(watchTickers.filter((x) => x !== it.ticker))}>×</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
    </>
  );
}
