import { useEffect, useState } from "react";
import { MARKETS, EXCHANGES, exchangeStatus } from "../data/markets.js";
import { daysUntil, fmtDate, fmtNum, fmtPct, tone } from "../lib/format.js";
import { getHistory } from "../data/provider.js";
import MiniArea from "./MiniArea.jsx";

const SHOWN_EXCHANGES = ["nyse", "pse"]; // New York + Praha

// Clock panel + static grid of indices / crypto (no sideways scrolling).
export default function MarketBar({ quotes, lang, t, watchTickers = [], fundamentals = {}, onOpen }) {
  const [now, setNow] = useState(new Date());
  const [hist, setHist] = useState({});
  const ready = MARKETS.some((m) => quotes[m.symbol]);
  useEffect(() => {
    if (!ready) return;
    const prices = Object.fromEntries(MARKETS.map((m) => [m.symbol, quotes[m.symbol]?.price]));
    getHistory(MARKETS.map((m) => m.symbol), prices, 22).then(setHist);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);

  const loc = lang === "en" ? "en-GB" : "cs-CZ";
  const local = now.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
  const weekday = now.toLocaleDateString(loc, { weekday: "long" });
  const date = now.toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric" });

  // watchlist companies reporting earnings in the next 14 days (soonest first)
  const earn = watchTickers
    .map((tk) => ({ tk, date: fundamentals[tk]?.nextEarnings, d: daysUntil(fundamentals[tk]?.nextEarnings) }))
    .filter((e) => e.d >= 0 && e.d <= 14)
    .sort((a, b) => a.d - b.d);
  const H = t.home;
  const when = (d) => (d === 0 ? H.earnToday : d === 1 ? H.earnTomorrow : H.earnIn.replace("{n}", d));

  const exch = EXCHANGES.filter((ex) => SHOWN_EXCHANGES.includes(ex.id)).map((ex) => ({ ex, s: exchangeStatus(ex, now) }));
  const items = MARKETS.map((m) => ({ m, q: quotes[m.symbol] }));
  const tile = ({ m, q }, k) => (
    <span key={k} className={`tk-item t-${tone(q?.changePct)}`}>
      <b className="tk-name">{(lang === "en" && m.labelEn) || m.label}</b>
      <span className="tk-price">{q ? fmtNum(q.price, lang, q.price < 100 ? 2 : 0) : "—"}{m.ccy && q ? " $" : ""}</span>
      <span className={`tk-chg ${tone(q?.changePct)}`}>{q ? `${q.changePct > 0 ? "▲" : q.changePct < 0 ? "▼" : ""} ${fmtPct(Math.abs(q.changePct), lang, 2, false)}` : ""}</span>
      <span className="tk-spark"><MiniArea values={hist[m.symbol]} width={54} height={20} /></span>
    </span>
  );

  return (
    <div className="mbar">
      {/* one slim info row: time · exchanges · upcoming earnings */}
      <div className="mbar-info">
        <span className="mbar-time" title={`${weekday} ${date}`}>{local}<small> · {date}</small></span>
        {exch.map(({ ex, s: st }) => (
          <span key={ex.id} className={`mbar-ex ${st.open ? "open" : ""}`} title={st.holiday ? `${t.home.closed} – ${st.holiday[lang] || st.holiday.cz}` : ""}>
            <i />{ex.label} {st.time} <em>{st.holiday ? t.home.closed : st.open ? t.home.openShort : t.home.closedShort}</em>
          </span>
        ))}
        {watchTickers.length > 0 && (
          <span className="mbar-earn">
            <span className="mbar-earn-t">📣 {H.earnTitle}:</span>
            {earn.length ? earn.map((e) => (
              <button key={e.tk} className={`mb2-earn-chip ${e.d <= 1 ? "soon" : ""}`} title={fmtDate(e.date, lang)}
                onClick={() => onOpen?.({ ticker: e.tk.replace(/\.US$/, ""), symbol: e.tk, name: e.tk.replace(/\.US$/, "") }, quotes[e.tk])}>
                <b>{e.tk.replace(/\.US$/, "")}</b><span>{when(e.d)}</span>
              </button>
            )) : <span className="muted small">{H.earnNone}</span>}
          </span>
        )}
      </div>
      {/* moving ticker tape with market prices */}
      <div className="tape" aria-label={t.home.markets}>
        <div className="tape-track" style={{ animationDuration: `${Math.max(30, items.length * 5)}s` }}>
          {items.map((it, i) => tile(it, "a" + i))}
          {items.map((it, i) => tile(it, "b" + i))}
        </div>
      </div>
    </div>
  );
}
