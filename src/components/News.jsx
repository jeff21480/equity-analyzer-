import { useEffect, useMemo, useState } from "react";
import { buildOverview } from "../lib/portfolio.js";
import { getMarketNews, getNews, newsLinks, quoteSymbol } from "../data/provider.js";
import { fmtMoney } from "../lib/format.js";
import NewsItem from "./NewsItem.jsx";
import { buildMatcher } from "../lib/newsTickers.js";

const NEWS_SITES = [
  { name: "Yahoo Finance", url: "https://finance.yahoo.com/topic/stock-market-news/" },
  { name: "Reuters – Markets", url: "https://www.reuters.com/markets/" },
  { name: "CNBC", url: "https://www.cnbc.com/markets/" },
  { name: "Patria.cz", url: "https://www.patria.cz/zpravodajstvi.html" },
  { name: "E15 – Investice", url: "https://www.e15.cz/finexpert" },
];

// "Novinky" – what's new today in markets + news only about stocks the user holds (optionally + watchlist).
export default function News({ portfolio, quotes, sectorOverrides, watchTickers, displayCcy, lang, t, goTab }) {
  const N = t.news;
  const [withWatch, setWithWatch] = useState(false);
  const [news, setNews] = useState({});
  const [loading, setLoading] = useState(false);
  const [brief, setBrief] = useState(null);
  useEffect(() => {
    getMarketNews().then(setBrief);
  }, []);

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

  // recognises company names / tickers in headlines; the user's own stocks get a stronger badge
  const matcher = useMemo(() => buildMatcher(items.map((i) => ({ ticker: i.ticker, name: i.name }))), [items]);
  const held = useMemo(() => new Set(items.filter((i) => i.held).map((i) => String(i.ticker).toUpperCase().split(".")[0])), [items]);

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
    // the same article is often listed under several of your stocks → show it once
    .filter((n, i, all) => all.findIndex((x) => (x.url && x.url === n.url) || x.headline === n.headline) === i)
    .slice(0, 30);
  const live = Object.keys(news).length > 0;

  return (
    <>
    <section className="card">
      <h2>{t.home.briefTitle}</h2>
      <div className="muted small" style={{ marginBottom: 12 }}>{t.home.briefDesc}</div>
      {brief && brief.length > 0 ? (
        <ul className="news-feed">
          {brief.map((n, i) => <NewsItem key={i} n={n} lang={lang} t={t} matcher={matcher} held={held} />)}
        </ul>
      ) : (
        <>
          <div className="hint-box" style={{ marginBottom: 12 }}>{t.home.briefNotConnected}</div>
          <div className="news-links">
            {NEWS_SITES.map((x) => (
              <a key={x.name} href={x.url} target="_blank" rel="noopener noreferrer">{x.name} ↗</a>
            ))}
          </div>
        </>
      )}
    </section>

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
                {feed.map((n, i) => <NewsItem key={i} n={n} ticker={n.ticker} lang={lang} t={t} matcher={matcher} held={held} />)}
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
                      {list.map((n, i) => <NewsItem key={i} n={n} ticker={it.ticker} lang={lang} t={t} matcher={matcher} held={held} />)}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
    </>
  );
}
