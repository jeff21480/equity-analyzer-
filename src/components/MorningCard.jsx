// "☀️ Ráno" – what happened overnight with my stocks: last session's moves, today's earnings and
// dividends, and (on request) the latest headlines. Shown in the morning on the main panel;
// the same summary comes as a push notification on weekday mornings (api/push.js → morning()).
import { useEffect, useMemo, useState } from "react";
import { fmtPct, tone } from "../lib/format.js";
import { getNews, quoteSymbol } from "../data/provider.js";
import { sk } from "../lib/tr.js";

const HIDE_KEY = "ea_morning_hide_v1";
const localDate = () => new Date().toLocaleDateString("en-CA");

export default function MorningCard({ portfolio, quotes = {}, fundamentals = {}, lang, onOpen }) {
  const cz = lang !== "en";
  const forced = (() => { try { return new URLSearchParams(window.location.search).has("morning"); } catch { return false; } })();
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDE_KEY) === localDate(); } catch { return false; } });
  const [open, setOpen] = useState(forced);
  const [news, setNews] = useState(null); // null = not loaded, "busy", {} = loaded
  const hour = new Date().getHours();

  const held = useMemo(() => {
    const m = new Map();
    for (const a of Object.values(portfolio?.brokers || {})) for (const p of a.positions || []) if (!m.has(p.ticker)) m.set(p.ticker, { ticker: p.ticker, name: p.name, symbol: quoteSymbol(p), currency: p.currency });
    return [...m.values()];
  }, [portfolio]);

  useEffect(() => { if (forced) { setHidden(false); setOpen(true); } }, [forced]);

  if (!held.length || hidden || (!forced && (hour < 5 || hour >= 12))) return null;

  const today = localDate();
  const tomorrow = new Date(Date.now() + 864e5).toLocaleDateString("en-CA");
  const moves = held.map((h) => ({ ...h, ch: quotes[h.symbol]?.changePct ?? quotes[h.ticker]?.changePct })).filter((h) => Number.isFinite(h.ch)).sort((a, b) => Math.abs(b.ch) - Math.abs(a.ch));
  const up = moves.filter((h) => h.ch > 0).length, down = moves.filter((h) => h.ch < 0).length;
  const idx = [["SPX", "S&P 500"], ["IXIC", "Nasdaq"]].map(([s, n]) => [n, quotes[s]?.changePct]).filter(([, v]) => Number.isFinite(v));
  const f = (h) => fundamentals[h.symbol] || fundamentals[h.ticker] || {};
  const earnToday = held.filter((h) => !f(h).demo && f(h).nextEarnings === today).map((h) => h.ticker);
  const earnTomorrow = held.filter((h) => !f(h).demo && f(h).nextEarnings === tomorrow).map((h) => h.ticker);
  const divToday = held.filter((h) => !f(h).demo && (f(h).exDate === today || f(h).payDate === today)).map((h) => h.ticker);

  const loadNews = async () => {
    setNews("busy");
    const d = await getNews(held.map((h) => h.symbol).slice(0, 25)).catch(() => ({}));
    setNews(d || {});
  };
  const fresh = news && news !== "busy"
    ? held.flatMap((h) => (news[h.symbol] || news[h.ticker] || []).filter((x) => Date.now() - Number(x.time) < 24 * 3_600_000).map((x) => ({ ...x, tk: h.ticker }))).sort((a, b) => b.time - a.time)
    : [];
  const hide = () => { try { localStorage.setItem(HIDE_KEY, today); } catch { /* ignore */ } setHidden(true); };
  const pct = (v) => fmtPct(v, lang, 1);

  return (
    <div className="card morning-card">
      <div className="mc-head">
        <button className="mc-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <b>☀️ {cz ? sk("Ráno – co se stalo přes noc") : "Morning – what happened overnight"}</b>
          <span className="muted small mc-sum">
            {idx[0] && <>S&P 500 <span className={tone(idx[0][1])}>{pct(idx[0][1])}</span> · </>}
            {cz ? sk`vaše akcie: ▲ ${up} ▼ ${down}` : `your stocks: ▲ ${up} ▼ ${down}`}
            {earnToday.length > 0 && <> · 📣 {earnToday.join(", ")}</>}
          </span>
          <span className="mc-chev" aria-hidden="true">{open ? "▴" : "▾"}</span>
        </button>
        <button className="mc-x" onClick={hide} aria-label={cz ? sk("Skrýt do zítřka") : "Hide until tomorrow"} title={cz ? sk("Skrýt do zítřka") : "Hide until tomorrow"}>✕</button>
      </div>
      {open && (
        <div className="mc-body">
          {idx.length > 0 && (
            <div className="mc-sec">
              <div className="mc-lbl">{cz ? sk("Trhy (poslední obchodní den)") : "Markets (last session)"}</div>
              <div className="mc-chips">{idx.map(([n, v]) => <span key={n} className="mc-chip">{n} <b className={tone(v)}>{pct(v)}</b></span>)}</div>
            </div>
          )}
          <div className="mc-sec">
            <div className="mc-lbl">{cz ? sk("Vaše akcie – největší pohyby") : "Your stocks – biggest moves"}</div>
            {moves.length ? (
              <div className="mc-moves">
                {moves.slice(0, 6).map((h) => (
                  <button key={h.ticker} className="mc-move" onClick={() => onOpen?.(h, quotes[h.symbol] || quotes[h.ticker])}>
                    <span className="strong">{h.ticker}</span>
                    <span className={`mc-pct ${tone(h.ch)}`}>{pct(h.ch)}</span>
                  </button>
                ))}
              </div>
            ) : <div className="muted small">{cz ? sk("Ceny se ještě načítají.") : "Prices are loading."}</div>}
          </div>
          {(earnToday.length > 0 || earnTomorrow.length > 0 || divToday.length > 0) && (
            <div className="mc-sec">
              <div className="mc-lbl">{cz ? sk("Dnes a zítra") : "Today and tomorrow"}</div>
              <ul className="mc-list small">
                {earnToday.length > 0 && <li>📣 {cz ? sk("Dnes hlásí výsledky:") : "Earnings today:"} <b>{earnToday.join(", ")}</b></li>}
                {earnTomorrow.length > 0 && <li>📅 {cz ? sk("Zítra hlásí výsledky:") : "Earnings tomorrow:"} <b>{earnTomorrow.join(", ")}</b></li>}
                {divToday.length > 0 && <li>💰 {cz ? sk("Dividenda dnes:") : "Dividend today:"} <b>{divToday.join(", ")}</b></li>}
              </ul>
            </div>
          )}
          <div className="mc-sec">
            <div className="mc-lbl">{cz ? sk("Zprávy za posledních 24 hodin") : "News from the last 24 hours"}</div>
            {news === null && <button className="btn small secondary" onClick={loadNews}>📰 {cz ? sk("Načíst zprávy o mých akciích") : "Load news about my stocks"}</button>}
            {news === "busy" && <div className="muted small">{cz ? sk("Načítám zprávy…") : "Loading news…"}</div>}
            {news && news !== "busy" && (fresh.length ? (
              <ul className="mc-news">
                {fresh.slice(0, 8).map((x, i) => (
                  <li key={i}>
                    <span className={`mc-tone ${x.sentiment === "pos" ? "up" : x.sentiment === "neg" ? "down" : "muted"}`}>{x.sentiment === "pos" ? "▲" : x.sentiment === "neg" ? "▼" : "•"}</span>
                    <b>{x.tk}</b> <a href={x.url} target="_blank" rel="noopener noreferrer">{x.headline}</a>
                  </li>
                ))}
              </ul>
            ) : <div className="muted small">{cz ? sk("Za posledních 24 hodin žádné nové zprávy o vašich akciích.") : "No new headlines about your stocks in the last 24 hours."}</div>)}
          </div>
          <div className="muted tiny">{cz ? sk("Ve všední dny ráno vám tento přehled přijde i do telefonu (když máte zapnutá upozornění). Nejde o investiční doporučení.") : "On weekday mornings this summary also comes to your phone (with notifications on). Not investment advice."}</div>
        </div>
      )}
    </div>
  );
}
