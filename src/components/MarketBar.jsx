import { useEffect, useState } from "react";
import { MARKETS, EXCHANGES, exchangeStatus } from "../data/markets.js";
import { fmtNum, fmtPct, tone } from "../lib/format.js";

const SHOWN_EXCHANGES = ["nyse", "pse"]; // New York + Praha

// Clock panel + static grid of indices / crypto (no sideways scrolling).
export default function MarketBar({ quotes, lang, t }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);

  const loc = lang === "en" ? "en-GB" : "cs-CZ";
  const local = now.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
  const weekday = now.toLocaleDateString(loc, { weekday: "long" });
  const date = now.toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric" });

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
      </div>

      <div className="mb2-grid" aria-label={t.home.markets}>
        {MARKETS.map((m) => {
          const q = quotes[m.symbol];
          return (
            <div key={m.id} className={`mb2-tile t-${tone(q?.changePct)}`}>
              <div className="mb2-label">{(lang === "en" && m.labelEn) || m.label}</div>
              <div className="mb2-price">{q ? fmtNum(q.price, lang, q.price < 100 ? 2 : 0) : "—"}{m.ccy && q ? " $" : ""}</div>
              <div className={`mb2-chg ${tone(q?.changePct)}`}>{q ? `${q.changePct > 0 ? "▲" : q.changePct < 0 ? "▼" : ""} ${fmtPct(q.changePct, lang, 2)}` : ""}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
