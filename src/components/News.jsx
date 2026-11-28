import { useEffect, useMemo, useState } from "react";
import { buildOverview } from "../lib/portfolio.js";
import { getNews, newsLinks, quoteSymbol } from "../data/provider.js";
import { fmtMoney } from "../lib/format.js";

function NewsItem({ n, ticker, lang, t }) {
  const [open, setOpen] = useState(false);
  const when = new Date(n.time).toLocaleString(lang === "en" ? "en-US" : "cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <li className={`news-item ${open ? "open" : ""}`}>
      <button className="news-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <div className="news-meta">
          {ticker && <span className="news-tk">{ticker}</span>}
          <span className="muted tiny">{n.source} · {when}</span>
        </div>
        <div className="news-title">{n.headline}</div>
        {n.summary && <div className="news-summary">{n.summary}</div>}
        <span className="news-more">{open ? t.news.less : t.news.more}</span>
      </button>
      {open && (
        <a className="btn small news-open" href={n.url} target="_blank" rel="noopener noreferrer">{t.news.openArticle} ↗</a>
      )}
    </li>
  );
}

// "Novinky" – news only about stocks the user holds (optionally + watchlist).
export default function News({ portfolio, quotes, sectorOverrides, watchTickers, displayCcy, lang, t, goTab }) {
  const N = t.news;
  const [withWatch, setWithWatch] = useState(false);
  const [news, setNews] = useState({});
  const [loading, setLoading] = useState(false);

  const items = useMemo(() => {
    const { rows } = buildOverview(portfolio, quotes, displayCcy, sectorOverrides);
    const m = new Map();
    for (const r of rows) {
      const cur = m.get(r.ticker);
      if (cur) cur.valueAcc += r.valueAcc;
      else m.set(r.ticker, { ticker: r.ticker, name: r.name, symbol: quoteSymbol(r), valueAcc: r.valueAcc, held: true });
    }
    const list = [...m.values()].sort((a, b) => b.valueAcc - a.valueAcc);
    if (withWatch) for (const tk of watchTickers) if (!m.has(tk)) list.push({ ticker: tk, symbol: tk, held: false });
    return list;
  }, [portfolio, quotes, displayCcy, sectorOverrides, watchTickers, withWatch]);

  const key = items.map((i) => i.symbol).join(",");
  useEffect(() => {
    if (!key) return;
    setLoading(true);
    getNews(key.split(",")).then((n) => { setNews(n); setLoading(false); });
  }, [key]);

  // newest headlines across all holdings
  const feed = items
    .flatMap((it) => (news[it.symbol] || []).map((n) => ({ ...n, ticker: it.ticker })))
    .sort((a, b) => b.time - a.time)
    .slice(0, 30);
  const live = Object.keys(news).length > 0;

  return (
    <section className="card">
      <div className="section-head">
        <div>
          <h2>{N.title}</h2>
          <div className="muted small">{N.desc}</div>
        </div>
        <label className="check">
          <input type="checkbox" checked={withWatch} onChange={(e) => setWithWatch(e.target.checked)} />
          {N.withWatch}
        </label>
      </div>

      {!items.length ? (
        <>
          <p className="muted">{t.noPortfolio}</p>
          <button className="btn" onClick={() => goTab("portfolio")}>{t.goImport}</button>
        </>
      ) : (
        <>
          {!live && !loading && <div className="hint-box" style={{ marginBottom: 14 }}>{N.notConnected}</div>}

          {feed.length > 0 && (
            <div className="panel" style={{ marginBottom: 14 }}>
              <h3 className="card-title">{N.latest}</h3>
              <ul className="news-feed">
                {feed.map((n, i) => <NewsItem key={i} n={n} ticker={n.ticker} lang={lang} t={t} />)}
              </ul>
            </div>
          )}

          <h3 className="card-title">{N.byStock}</h3>
          <ul className="news-list">
            {items.map((it) => {
              const links = newsLinks(it.symbol);
              const list = news[it.symbol] || [];
              return (
                <li key={it.ticker}>
                  <div className="news-head">
                    <div>
                      <span className="tk">{it.ticker}</span>
                      {it.name && <span className="muted small"> · {it.name}</span>}
                      {it.held ? (
                        <span className="muted tiny"> · {fmtMoney(it.valueAcc, displayCcy, lang, 0)}</span>
                      ) : (
                        <span className="badge soon" style={{ marginLeft: 6 }}>{t.watchlist}</span>
                      )}
                    </div>
                    <span className="news-links">
                      <a href={links.yahoo} target="_blank" rel="noopener noreferrer">Yahoo Finance ↗</a>
                      <a href={links.google} target="_blank" rel="noopener noreferrer">Google News ↗</a>
                    </span>
                  </div>
                  {list.length > 0 && (
                    <ul className="news-feed">
                      {list.map((n, i) => <NewsItem key={i} n={n} lang={lang} t={t} />)}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
