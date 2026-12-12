import { useMemo, useState } from "react";
import { fmtMoney, fmtNum, fmtQty } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const L = {
  cz: {
    days: ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"], week: "Týden", pl: "Výsledek", opened: "Otevřeno", closed: "Uzavřeno",
    trades: "Obchodů", noDay: "Klikněte na den a uvidíte jeho obchody.", none: "V tento den žádný obchod.",
    winDays: "Ziskové dny", lossDays: "Ztrátové dny", best: "Nejlepší den", worst: "Nejhorší den", today: "Dnes",
    buy: "Nákup", sell: "Prodej",
  },
  en: {
    days: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], week: "Week", pl: "P/L", opened: "Opened", closed: "Closed",
    trades: "Trades", noDay: "Click a day to see its trades.", none: "No trades on this day.",
    winDays: "Winning days", lossDays: "Losing days", best: "Best day", worst: "Worst day", today: "Today",
    buy: "Buy", sell: "Sell",
  },
};
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayOf = (t) => (t ? iso(new Date(t)) : null);
function isoWeek(d) {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const n = x.getUTCDay() || 7;
  x.setUTCDate(x.getUTCDate() + 4 - n);
  const y0 = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
  return Math.ceil(((x - y0) / 86400000 + 1) / 7);
}

// trades: closed trades (pl already in ccy); openings: [{date, ticker}]
export default function TradeCalendar({ trades, openings = [], ccy, lang }) {
  const T = sk(L[lang] || L.cz);
  const byDay = useMemo(() => {
    const m = {};
    const get = (k) => (m[k] ||= { pl: 0, closed: [], opened: [] });
    for (const t of trades) { const k = dayOf(t.closeTime); if (!k) continue; const d = get(k); d.closed.push(t); if (Number.isFinite(t.pl)) d.pl += t.pl; }
    for (const o of openings) { const k = dayOf(o.date); if (k) get(k).opened.push(o); }
    return m;
  }, [trades, openings]);
  const last = Object.keys(byDay).sort().pop();
  const [month, setMonth] = useState(() => { const d = last ? new Date(last + "T00:00:00") : new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [sel, setSel] = useState(null);

  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const weeks = [];
  for (let w = 0; w < 6; w++) {
    const days = [];
    for (let i = 0; i < 7; i++) { const d = new Date(start); d.setDate(start.getDate() + w * 7 + i); days.push(d); }
    if (w > 3 && days[0].getMonth() !== month.getMonth()) break;
    weeks.push(days);
  }
  const inMonth = Object.entries(byDay).filter(([k]) => k.startsWith(iso(first).slice(0, 7)));
  const mPl = inMonth.reduce((s, [, v]) => s + v.pl, 0);
  const mClosed = inMonth.reduce((s, [, v]) => s + v.closed.length, 0);
  const mOpened = inMonth.reduce((s, [, v]) => s + v.opened.length, 0);
  const plDays = inMonth.filter(([, v]) => v.closed.length);
  const win = plDays.filter(([, v]) => v.pl > 0).length, loss = plDays.filter(([, v]) => v.pl < 0).length;
  const best = plDays.reduce((a, b) => (!a || b[1].pl > a[1].pl ? b : a), null);
  const worst = plDays.reduce((a, b) => (!a || b[1].pl < a[1].pl ? b : a), null);
  const maxAbs = Math.max(1, ...plDays.map(([, v]) => Math.abs(v.pl)));
  const todayK = iso(new Date());
  const monthName = month.toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"), { month: "long", year: "numeric" });
  const sm = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmtMoney(Math.abs(v), "", lang, 0)}`;
  const short = (v) => { const a = Math.abs(v); const s = v > 0 ? "+" : v < 0 ? "−" : ""; return a >= 1e6 ? `${s}${fmtNum(a / 1e6, lang, 1)}M` : a >= 1e4 ? `${s}${fmtNum(a / 1e3, lang, 0)}k` : `${s}${fmtNum(a, lang, 0)}`; };
  const selD = sel ? byDay[sel] : null;

  return (
    <div className="cal">
      <div className="cal-head">
        <div className="cal-nav">
          <button onClick={() => { setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1)); setSel(null); }} aria-label="‹">‹</button>
          <h3>{monthName}</h3>
          <button onClick={() => { setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1)); setSel(null); }} aria-label="›">›</button>
        </div>
        <div className="cal-kpis">
          <span className="cal-kpi">{T.pl} <b className={mPl > 0 ? "up" : mPl < 0 ? "down" : ""}>{sm(mPl)} {ccy}</b></span>
          <span className="cal-kpi">{T.opened} <b>{mOpened}</b></span>
          <span className="cal-kpi">{T.closed} <b>{mClosed}</b></span>
          {plDays.length > 0 && <span className="cal-kpi">{T.winDays} <b className="up">{win}</b> / <b className="down">{loss}</b></span>}
        </div>
      </div>

      <div className="cal-grid">
        {T.days.map((d) => <div key={d} className="cal-dow">{d}</div>)}
        <div className="cal-dow wk">{T.week}</div>
        {weeks.map((days, wi) => {
          const wk = days.map((d) => byDay[iso(d)]).filter(Boolean);
          const wPl = wk.reduce((s, v) => s + v.pl, 0), wN = wk.reduce((s, v) => s + v.closed.length, 0);
          return [
            ...days.map((d) => {
              const k = iso(d), v = byDay[k], out = d.getMonth() !== month.getMonth();
              const has = v && v.closed.length;
              const a = has ? 0.12 + 0.5 * Math.min(1, Math.abs(v.pl) / maxAbs) : 0;
              const bg = has ? (v.pl >= 0 ? `rgba(31,201,95,${a})` : `rgba(255,92,108,${a})`) : undefined;
              return (
                <button key={k} className={`cal-day ${out ? "out" : ""} ${k === todayK ? "today" : ""} ${sel === k ? "sel" : ""} ${has ? (v.pl >= 0 ? "pos" : "neg") : ""}`}
                  style={{ background: bg }} onClick={() => setSel(sel === k ? null : k)}>
                  <span className="cd-n">{d.getDate()}</span>
                  {has ? <span className="cd-pl">{short(v.pl)}</span> : null}
                  {v?.closed.length ? <span className="cd-c">{T.closed} {v.closed.length}</span> : null}
                  {v?.opened.length ? <span className="cd-o">{T.opened} {v.opened.length}</span> : null}
                  {v && (v.closed.length || v.opened.length) ? <span className="cd-dots">{v.closed.length > 0 && <i className={v.pl >= 0 ? "g" : "r"} />}{v.opened.length > 0 && <i className="b" />}</span> : null}
                </button>
              );
            }),
            <div key={"w" + wi} className={`cal-wk ${wPl > 0 ? "pos" : wPl < 0 ? "neg" : ""}`}>
              <span className="cw-t">{T.week} {isoWeek(days[0])}</span>
              <b>{wN ? short(wPl) : "—"}</b>
              {wN > 0 && <span className="cw-n">{T.trades} {wN}</span>}
            </div>,
          ];
        })}
      </div>

      <div className="cal-foot">
        {best && best[1].pl > 0 && <span>🏆 {T.best}: <b className="up">{new Date(best[0] + "T00:00:00").toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"))} {sm(best[1].pl)} {ccy}</b></span>}
        {worst && worst[1].pl < 0 && <span>📉 {T.worst}: <b className="down">{new Date(worst[0] + "T00:00:00").toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"))} {sm(worst[1].pl)} {ccy}</b></span>}
      </div>

      <div className="cal-detail">
        {!sel ? <p className="muted small">{T.noDay}</p> : !selD ? <p className="muted small">{T.none}</p> : (
          <>
            <h4 className="mini-title">{new Date(sel + "T00:00:00").toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"), { weekday: "long", day: "numeric", month: "long" })}</h4>
            <ul className="cal-list">
              {selD.closed.map((t, i) => (
                <li key={"c" + i}><span className="cl-tag c">{T.closed}</span><b>{t.ticker}</b>{t.brokerName && <span className="muted small">{t.brokerName}</span>}<span className={`cl-pl ${t.pl >= 0 ? "up" : "down"}`}>{Number.isFinite(t.pl) ? `${sm(t.pl)} ${ccy}` : "?"}</span></li>
              ))}
              {selD.opened.map((o, i) => (
                <li key={"o" + i}><span className="cl-tag o">{T.opened}</span><b>{o.ticker}</b>{o.brokerName && <span className="muted small">{o.brokerName}</span>}<span className="muted small cl-pl">{o.qty ? `${fmtQty(o.qty, lang, 2)} ks` : ""}</span></li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
