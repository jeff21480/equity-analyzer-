import { useMemo, useState } from "react";
import { daysUntil, fmtDate, fmtMoney, fmtPct, tone } from "../lib/format.js";
import { quoteSymbol } from "../data/provider.js";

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
  const tiles = [
    ...holdings.map((h) => ({ ...h, held: true })),
    ...watchTickers.filter((tk) => !heldSet.has(tk)).map((tk) => ({ ticker: tk, symbol: tk, held: false })),
  ];

  function add(e) {
    e.preventDefault();
    const tk = input.trim().toUpperCase();
    if (tk && !watchTickers.includes(tk)) setWatchTickers([...watchTickers, tk]);
    setInput("");
  }

  const gainers = tiles.filter((x) => quotes[x.symbol]?.changePct > 0).length;
  const losers = tiles.filter((x) => quotes[x.symbol]?.changePct < 0).length;

  return (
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
        <div className="wl-grid">
          {tiles.map((it) => {
            const q = quotes[it.symbol];
            const f = fundamentals[it.symbol] || {};
            const fv = fair[it.ticker];
            const up = fv && q?.price ? (fv.base / q.price - 1) * 100 : NaN;
            const de = daysUntil(f.nextEarnings);
            return (
              <div key={it.ticker} className={`wl-tile t-${tone(q?.changePct)}`}>
                <div className="wl-top">
                  <span className="tk">{it.ticker}</span>
                  {it.held ? (
                    <span className="held-badge">{H.inPortfolio}</span>
                  ) : (
                    <button className="wl-x" title={t.remove} onClick={() => setWatchTickers(watchTickers.filter((x) => x !== it.ticker))}>×</button>
                  )}
                </div>
                {it.name && <div className="sub">{it.name}</div>}
                <div className="wl-price">{q ? fmtMoney(q.price, q.currency || it.currency || "", lang) : "—"}</div>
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
  );
}
