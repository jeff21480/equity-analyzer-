import { useEffect, useState } from "react";
import { daysUntil, fmtDate, fmtMoney, fmtPct, tone } from "../lib/format.js";
import { getMarketNews } from "../data/provider.js";
import NewsItem from "./NewsItem.jsx";

const NEWS_SITES = [
  { name: "Yahoo Finance", url: "https://finance.yahoo.com/topic/stock-market-news/" },
  { name: "Reuters – Markets", url: "https://www.reuters.com/markets/" },
  { name: "CNBC", url: "https://www.cnbc.com/markets/" },
  { name: "Patria.cz", url: "https://www.patria.cz/zpravodajstvi.html" },
  { name: "E15 – Investice", url: "https://www.e15.cz/finexpert" },
];

// Home: the watchlist with live prices first, then a short market brief.
export default function Home({ watchTickers, setWatchTickers, quotes, fundamentals, saved, lang, t, goTab }) {
  const H = t.home;
  const [input, setInput] = useState("");
  const [brief, setBrief] = useState(null);

  useEffect(() => {
    getMarketNews().then(setBrief);
  }, []);

  const fair = {};
  for (const s of saved) {
    const k = (s.ticker || s.name || "").toUpperCase();
    if (k && !fair[k]) fair[k] = s;
  }

  function add(e) {
    e.preventDefault();
    const tk = input.trim().toUpperCase();
    if (tk && !watchTickers.includes(tk)) setWatchTickers([...watchTickers, tk]);
    setInput("");
  }

  const gainers = watchTickers.filter((tk) => quotes[tk]?.changePct > 0).length;

  return (
    <>
      <section className="card">
        <div className="section-head">
          <div>
            <h2>{H.myWatchlist}</h2>
            {watchTickers.length > 0 && (
              <div className="muted small">{H.summary(gainers, watchTickers.length - gainers)}</div>
            )}
          </div>
          <button className="btn secondary small" onClick={() => goTab("watchlist")}>{H.details}</button>
        </div>

        <form className="form-row" onSubmit={add}>
          <label className="grow">
            {t.addTicker}
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t.tickerPh} />
          </label>
          <button className="btn" type="submit">{t.add}</button>
        </form>

        {!watchTickers.length ? (
          <p className="muted">{H.emptyWatch}</p>
        ) : (
          <div className="wl-grid">
            {watchTickers.map((tk) => {
              const q = quotes[tk];
              const f = fundamentals[tk] || {};
              const fv = fair[tk];
              const up = fv && q?.price ? (fv.base / q.price - 1) * 100 : NaN;
              const de = daysUntil(f.nextEarnings);
              return (
                <div key={tk} className={`wl-tile t-${tone(q?.changePct)}`}>
                  <div className="wl-top">
                    <span className="tk">{tk}</span>
                    <button className="wl-x" title={t.remove} onClick={() => setWatchTickers(watchTickers.filter((x) => x !== tk))}>×</button>
                  </div>
                  <div className="wl-price">{q ? fmtMoney(q.price, q.currency || "", lang) : "—"}</div>
                  <div className={`wl-chg ${tone(q?.changePct)}`}>
                    {q ? `${q.changePct > 0 ? "▲ " : q.changePct < 0 ? "▼ " : ""}${fmtPct(q.changePct, lang)}` : "—"}
                  </div>
                  <div className="wl-meta">
                    {f.nextEarnings && (
                      <span className={de <= 7 ? "soon-txt" : ""}>{t.earningsShort}: {fmtDate(f.nextEarnings, lang)}</span>
                    )}
                    {f.dividendYield > 0 && <span>{t.wl.yield}: {fmtPct(f.dividendYield, lang, 2, false)}</span>}
                    {fv && <span className={tone(up)}>{t.fairValue}: {fmtMoney(fv.base, fv.currency, lang, 0)} ({fmtPct(up, lang, 0)})</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="card">
        <div className="section-head">
          <div>
            <h2>{H.briefTitle}</h2>
            <div className="muted small">{H.briefDesc}</div>
          </div>
        </div>
        {brief && brief.length > 0 ? (
          <ul className="news-feed">
            {brief.map((n, i) => <NewsItem key={i} n={n} lang={lang} t={t} />)}
          </ul>
        ) : (
          <>
            <div className="hint-box" style={{ marginBottom: 12 }}>{H.briefNotConnected}</div>
            <div className="news-links">
              {NEWS_SITES.map((s) => (
                <a key={s.name} href={s.url} target="_blank" rel="noopener noreferrer">{s.name} ↗</a>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}
