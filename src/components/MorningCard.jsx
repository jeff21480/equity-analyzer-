// "📰 Ranní novinky" – the most important overnight news (20:00–07:00 Prague) about MY stocks, picked
// and summarised by AI on the server every weekday morning (api/push.js → morningBriefings) and stored in
// the user's push_subs rows under "morning:<date>". Always on the main panel (open in the morning,
// collapsed later in the day); the last days can be read back.
import { useEffect, useMemo, useState } from "react";
import { getNews, quoteSymbol } from "../data/provider.js";
import { sk } from "../lib/tr.js";
import { getSupabase } from "../lib/supabase.js";

const localDate = () => new Date().toLocaleDateString("en-CA");

export default function MorningCard({ portfolio, quotes = {}, fundamentals = {}, lang, onOpen, user, morningOff, locked = false, onOpenDigest }) {
  const cz = lang !== "en";
  const forced = (() => { try { return new URLSearchParams(window.location.search).has("morning"); } catch { return false; } })();
  // a small button in the top bar; the news opens in a window (or straight away with ?morning=1 from the push)
  const [open, setOpen] = useState(forced && !onOpenDigest);
  useEffect(() => { if (forced && onOpenDigest) onOpenDigest(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [days, setDays] = useState(null); // null = loading, [{ date, items }] newest first
  const [pick, setPick] = useState(0);
  const [news, setNews] = useState(null); // manual headlines: null, "busy", {}
  // the date whose news was already opened → no badge for the rest of that day
  const [readDay, setReadDay] = useState(() => { try { return localStorage.getItem("ea_morning_read_v1") || ""; } catch { return ""; } });
  const pragueDay = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Prague" });
  useEffect(() => {
    if (!open || !days?.length || days[0].date !== pragueDay || readDay === pragueDay) return;
    try { localStorage.setItem("ea_morning_read_v1", pragueDay); } catch { /* private mode */ }
    setReadDay(pragueDay);
  }, [open, days, pragueDay, readDay]);

  const held = useMemo(() => {
    const m = new Map();
    for (const a of Object.values(portfolio?.brokers || {})) for (const p of a.positions || []) if (!m.has(p.ticker)) m.set(p.ticker, { ticker: p.ticker, name: p.name, symbol: quoteSymbol(p), currency: p.currency });
    return [...m.values()];
  }, [portfolio]);

  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    const slow = setTimeout(() => { if (alive) setDays((d) => d || []); }, 8000);
    getSupabase().then(async (sb) => {
      const { data } = await sb.from("push_subs").select("sent").eq("user_id", user.id);
      const byDate = new Map();
      for (const r of data || []) for (const [k, v] of Object.entries(r.sent || {})) {
        if (!k.startsWith("morning:") || !v || typeof v !== "object" || !Array.isArray(v.items)) continue;
        const date = k.slice(8);
        if (!byDate.has(date) || v.items.length > byDate.get(date).items.length) byDate.set(date, { date, items: v.items.slice(0, 5) });
      }
      if (alive) setDays([...byDate.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7));
    }).catch(() => { if (alive) setDays([]); });
    return () => { alive = false; clearTimeout(slow); };
  }, [user]);

  if (!held.length && !onOpenDigest) return null;

  // the news now live in "Přehled dne" on the home screen → the button (and ?morning=1 from the push) opens it
  const toggle = () => (onOpenDigest ? onOpenDigest() : setOpen((o) => !o));
  const today = localDate();
  const tomorrow = new Date(Date.now() + 864e5).toLocaleDateString("en-CA");
  const f = (h) => fundamentals[h.symbol] || fundamentals[h.ticker] || {};
  const earnToday = held.filter((h) => !f(h).demo && f(h).nextEarnings === today).map((h) => h.ticker);
  const earnTomorrow = held.filter((h) => !f(h).demo && f(h).nextEarnings === tomorrow).map((h) => h.ticker);
  const divToday = held.filter((h) => !f(h).demo && (f(h).exDate === today || f(h).payDate === today)).map((h) => h.ticker);

  const day = days?.[pick];
  const isToday = day?.date === new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Prague" });
  const dLabel = (date) => new Date(date + "T12:00:00Z").toLocaleDateString(cz ? sk("cs-CZ") : "en-GB", { weekday: "short", day: "numeric", month: "numeric" });
  const n = day?.items.length || 0;
  const summary = locked ? "👑 Premium" : !days ? "" : day
    ? (n
      ? (cz ? `${isToday ? sk("dnes") : dLabel(day.date)}: ${n} ${sk(n === 1 ? "zpráva o vašich akciích" : n < 5 ? "zprávy o vašich akciích" : "zpráv o vašich akciích")}` : `${isToday ? "today" : dLabel(day.date)}: ${n} news item${n === 1 ? "" : "s"} about your stocks`)
      : (cz ? sk("přes noc nic důležitého") : "nothing important overnight"))
    : (cz ? sk("první novinky ve všední den po 7:00") : "first news on a weekday after 7:00");

  const loadNews = async () => {
    setNews("busy");
    const d = await getNews(held.map((h) => h.symbol).slice(0, 25)).catch(() => ({}));
    setNews(d || {});
  };
  const fresh = news && news !== "busy"
    ? held.flatMap((h) => (news[h.symbol] || news[h.ticker] || []).filter((x) => Date.now() - Number(x.time) < 24 * 3_600_000).map((x) => ({ ...x, tk: h.ticker }))).sort((a, b) => b.time - a.time)
    : [];
  const holding = (tk) => held.find((p) => p.ticker === tk || String(p.symbol || "").split(".")[0] === tk);

  const fresh1 = isToday && n > 0 && readDay !== pragueDay;
  return (
    <>
      <button className={`mc-pill${fresh1 ? " has" : ""}`} onClick={toggle} aria-expanded={open} title={summary}>
        📰 <span className="mc-pill-l">{cz ? sk("Ranní novinky") : "Morning news"}</span>
        {fresh1 && !locked && <span className="mc-badge">{n}</span>}
      </button>
      {open && (
        <div className="modal-backdrop" onClick={toggle}>
        <div className="modal card morning-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <div>
            <h2 style={{ fontSize: 18, margin: 0 }}>📰 {cz ? sk("Ranní novinky") : "Morning news"}</h2>
            <div className="muted small">{summary}</div>
          </div>
          <button className="wl-x" onClick={toggle} aria-label="×">×</button>
        </div>
        <div className="mc-body">
          {locked ? (
            <div className="mc-sec mc-locked">
              <div className="mc-lbl">🔒 {cz ? sk("Ranní novinky jsou součástí Premium") : "Morning news is part of Premium"}</div>
              <p className="muted small" style={{ margin: "2px 0 6px" }}>{cz ? sk("Každý všední den po 7:00 vám AI vybere nejdůležitější zprávy o vašich akciích za noc a krátce je shrne.") : "Every weekday after 7:00, AI picks the most important overnight news about your stocks and sums it up."}</p>
              <button className="btn small" onClick={() => window.dispatchEvent(new Event("ea-premium"))}>👑 {cz ? sk("Zobrazit Premium") : "See Premium"}</button>
            </div>
          ) : <>
          {days && days.length > 1 && (
            <div className="mc-chips mc-days">
              {days.map((d, i) => (
                <button key={d.date} className={`mc-chip${i === pick ? " on" : ""}`} onClick={() => setPick(i)}>{dLabel(d.date)}</button>
              ))}
            </div>
          )}
          <div className="mc-sec">
            <div className="mc-lbl">{cz ? sk("Nejdůležitější zprávy o vašich akciích (20:00–7:00)") : "Top news about your stocks (8 pm–7 am)"}</div>
            {days === null && <div className="muted small">{cz ? sk("Načítám…") : "Loading…"}</div>}
            {n > 0 && (
              <ol className="mc-top">
                {day.items.map((x, i) => {
                  const h = x.tk && holding(x.tk);
                  return (
                    <li key={i}>
                      <span className={`mc-tone ${x.tone === "pos" ? "up" : x.tone === "neg" ? "down" : "muted"}`}>{x.tone === "pos" ? "▲" : x.tone === "neg" ? "▼" : "•"}</span>
                      {h ? <button className="mc-tk" onClick={() => onOpen?.(h, quotes[h.symbol] || quotes[h.ticker])}>{x.tk}</button> : <b>{x.tk}</b>}{" "}
                      <span>{x.s}</span>
                      {x.url && <> <a className="muted tiny" href={x.url} target="_blank" rel="noopener noreferrer">{cz ? sk("zdroj") : "source"}</a></>}
                    </li>
                  );
                })}
              </ol>
            )}
            {day && n === 0 && <div className="muted small">{cz ? sk("Přes noc se o vašich akciích nestalo nic důležitého.") : "Nothing important happened with your stocks overnight."}</div>}
            {days && !day && (
              <div className="muted small">{morningOff
                ? (cz ? sk("Ranní novinky máte vypnuté – zapnete je v menu účtu.") : "Morning news is turned off – turn it on in the account menu.")
                : (cz ? sk("Každý všední den po 7:00 vám sem AI vybere nejdůležitější zprávy o vašich akciích za noc (20:00–7:00) a krátce je shrne.") : "Every weekday after 7:00, AI picks the most important overnight news (8 pm–7 am) about your stocks here and sums it up.")}</div>
            )}
          </div>
          </>}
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
            {news === null && <button className="btn small secondary" onClick={loadNews}>📰 {cz ? sk("Všechny zprávy o mých akciích za 24 hodin") : "All news about my stocks (24 h)"}</button>}
            {news === "busy" && <div className="muted small">{cz ? sk("Načítám zprávy…") : "Loading news…"}</div>}
            {news && news !== "busy" && (fresh.length ? (
              <ul className="mc-news">
                {fresh.slice(0, 12).map((x, i) => (
                  <li key={i}>
                    <span className={`mc-tone ${x.sentiment === "pos" ? "up" : x.sentiment === "neg" ? "down" : "muted"}`}>{x.sentiment === "pos" ? "▲" : x.sentiment === "neg" ? "▼" : "•"}</span>
                    <b>{x.tk}</b> <a href={x.url} target="_blank" rel="noopener noreferrer">{x.headline}</a>
                  </li>
                ))}
              </ul>
            ) : <div className="muted small">{cz ? sk("Za posledních 24 hodin žádné nové zprávy o vašich akciích.") : "No new headlines about your stocks in the last 24 hours."}</div>)}
          </div>
          <div className="muted tiny">{cz ? sk("Zprávy vybírá a shrnuje AI, může se splést. Nejde o investiční doporučení.") : "News is picked and summarised by AI and may contain mistakes. Not investment advice."}</div>
        </div>
        </div>
        </div>
      )}
    </>
  );
}
