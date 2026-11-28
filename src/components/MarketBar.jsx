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

  return (
    <div className="marketbar2">
      <div className="mb2-clock">
        <div className="mb2-time">{local}</div>
        <div className="mb2-date">
          <span className="mb2-weekday">{weekday}</span>
          <span>{date}</span>
        </div>
        <div className="mb2-ex">
          {EXCHANGES.filter((ex) => SHOWN_EXCHANGES.includes(ex.id)).map((ex) => {
            const s = exchangeStatus(ex, now);
            const label = s.holiday ? t.home.closed : s.open ? t.home.openShort : t.home.closedShort;
            return (
              <div key={ex.id} className={`mb2-exrow ${s.open ? "open" : ""}`} title={s.holiday ? `${t.home.closed} – ${s.holiday[lang] || s.holiday.cz}` : ""}>
                <span className="mb2-dot" />
                <span className="mb2-exname">{ex.label}</span>
                <span className="mb2-extime">{s.time}</span>
                <span className="mb2-exstate">{label}</span>
              </div>
            );
          })}
        </div>
        {watchTickers.length > 0 && (
          <div className="mb2-earn">
            <div className="mb2-earn-title">📣 {H.earnTitle}</div>
            {earn.length ? (
              <div className="mb2-earn-list">
                {earn.map((e) => (
                  <button key={e.tk} className={`mb2-earn-chip ${e.d <= 1 ? "soon" : ""}`} title={fmtDate(e.date, lang)}
                    onClick={() => onOpen?.({ ticker: e.tk.replace(/\.US$/, ""), symbol: e.tk, name: e.tk.replace(/\.US$/, "") }, quotes[e.tk])}>
                    <b>{e.tk.replace(/\.US$/, "")}</b><span>{when(e.d)}</span>
                  </button>
                ))}
              </div>
            ) : <div className="mb2-earn-none">{H.earnNone}</div>}
          </div>
        )}
      </div>

      <div className="mb2-grid" aria-label={t.home.markets}>
        {MARKETS.map((m) => {
          const q = quotes[m.symbol];
          return (
            <div key={m.id} className={`mb2-tile t-${tone(q?.changePct)}`}>
              <div className="mb2-text">
                <div className="mb2-label">{(lang === "en" && m.labelEn) || m.label}</div>
                <div className="mb2-price">{q ? fmtNum(q.price, lang, q.price < 100 ? 2 : 0) : "—"}{m.ccy && q ? " $" : ""}</div>
                <div className={`mb2-chg ${tone(q?.changePct)}`}>{q ? `${q.changePct > 0 ? "+" : ""}${fmtPct(q.changePct, lang, 2).replace(/^\+/, "")}` : ""}</div>
              </div>
              <div className="mb2-spark"><MiniArea values={hist[m.symbol]} width={84} height={34} /></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
