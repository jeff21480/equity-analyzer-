import { useState } from "react";

// One headline: preview of the text, click to expand, then link to the article.
export default function NewsItem({ n, ticker, lang, t }) {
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
