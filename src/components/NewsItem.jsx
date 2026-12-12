import { useState } from "react";
import { sk } from "../lib/tr.js";

// tone of the news for the stock (rated on the server); neutral news gets no label
const TONE = { pos: ["▲ Pozitivní", "▲ Positive"], neg: ["▼ Negativní", "▼ Negative"] };

// One headline: preview of the text, click to expand, then link to the article.
export default function NewsItem({ n, ticker, lang, t, matcher, held }) {
  const tickers = [...new Set([ticker, ...(matcher ? matcher.find(n) : [])].filter(Boolean))].slice(0, 4);
  const parts = matcher ? matcher.highlight(n.headline) : [{ text: n.headline }];
  const isHeld = (tk) => held && held.has(String(tk).toUpperCase().split(".")[0]);
  const [open, setOpen] = useState(false);
  const when = new Date(n.time).toLocaleString(lang === "en" ? "en-US" : sk("cs-CZ"), { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <li className={`news-item ${open ? "open" : ""}`}>
      <button className="news-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <div className="news-meta">
          {tickers.map((tk) => <span key={tk} className={`news-tk ${isHeld(tk) ? "mine" : ""}`} title={isHeld(tk) ? (lang === "en" ? "In your portfolio" : sk("Máte v portfoliu")) : ""}>{tk}</span>)}
          {tickers.length > 0 && TONE[n.sentiment] && <span className={`news-tone ${n.sentiment}`}>{TONE[n.sentiment][lang === "en" ? 1 : 0]}</span>}
          <span className="muted tiny">{n.source} · {when}</span>
        </div>
        <div className="news-title">{parts.map((p, i) => (p.tk ? <mark key={i} className={`news-name ${isHeld(p.tk) ? "mine" : ""}`}>{p.text}</mark> : <span key={i}>{p.text}</span>))}</div>
        {n.summary && <div className="news-summary">{n.summary}</div>}
        <span className="news-more">{open ? t.news.less : t.news.more}</span>
      </button>
      {open && (
        <a className="btn small news-open" href={n.url} target="_blank" rel="noopener noreferrer">{t.news.openArticle} ↗</a>
      )}
    </li>
  );
}
