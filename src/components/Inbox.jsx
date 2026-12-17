import { tradeDay, tradedToday } from "../lib/tradeDay.js";
import { useEffect, useMemo, useState } from "react";
import { getSupabase } from "../lib/supabase.js";
import { fmtPct } from "../lib/format.js";
import { sk } from "../lib/tr.js";

// "Upozornění" on the main screen: what is happening right now with my stocks (computed in the app)
// plus every notification that was sent to the phone in the last 30 days (stored by /api/push in push_subs.sent).
const SEEN_KEY = "ea_inbox_seen_v1";
// how big a daily move is worth a notification (smaller ones are just noise)
export const MOVE_STOCK = 8; // % – a stock I hold
export const MOVE_INDEX = 1.5; // % – a main index
const INDICES = [["SPX", "S&P 500"], ["IXIC", "Nasdaq"], ["DJI", "Dow Jones"]];
const fmtP = (v) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2)).replace(".", ",");
const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || { at: "", keys: [] }; } catch { return { at: "", keys: [] }; } };

// older entries were stored as a date only → rebuild a readable title from the key
function fromKey(key, v) {
  const [kind, tk, val] = key.split(":");
  const titles = {
    above: `🔔 ${tk} nad ${val}`, below: `🔔 ${tk} pod ${val}`, buy: `🎯 ${tk} u nákupní ceny ${val}`,
    move: `📈 ${tk} se dnes výrazně pohnula`, idx: `📈 ${tk} se dnes výrazně pohnul`, earn: `📣 ${tk} zveřejní výsledky`, earnres: `📊 ${tk}: nové výsledky`, fresh: "🔔 Nákup superinvestora",
  };
  if (v && typeof v === "object") return { key, title: v.t || titles[kind] || "Upozornění", body: v.b || "", at: v.at || `${v.d}T12:00:00Z`, ticker: ["above", "below", "buy", "move", "earn", "earnres"].includes(kind) ? tk : null };
  return { key, title: titles[kind] || "Upozornění", body: "", at: `${v}T12:00:00Z`, ticker: ["above", "below", "buy", "move", "earn", "earnres"].includes(kind) ? tk : null };
}

// merge two "seen" records (this device + the account): every key ever seen, the latest time
export function mergeSeen(a, b) {
  const keys = [...new Set([...(a?.keys || []), ...(b?.keys || [])])].slice(-400);
  const at = String(a?.at || "") > String(b?.at || "") ? a.at : b?.at || "";
  return { at, keys };
}

export function useInbox({ user, stocks, quotes, buyLevels, targets = {}, alerts, fundamentals, lang, seen: seenExt, setSeen: setSeenExt, extra = [] }) {
  const cz = lang !== "en";
  const [sent, setSent] = useState([]);
  const [seenOwn, setSeenOwn] = useState(readSeen);
  // the app passes its own (synced with the account) record, so a notification closed on the phone stays closed on the PC too
  const seen = seenExt || seenOwn, setSeen = setSeenExt || setSeenOwn;

  useEffect(() => {
    const sb = getSupabase();
    if (!user || !sb) { setSent([]); return; }
    let alive = true;
    const load = async () => {
      const { data } = await sb.from("push_subs").select("sent").eq("user_id", user.id);
      if (!alive || !data) return;
      const m = new Map();
      for (const row of data) for (const [k, v] of Object.entries(row.sent || {})) if (!m.has(k)) m.set(k, fromKey(k, v));
      setSent([...m.values()].sort((a, b) => b.at.localeCompare(a.at)));
    };
    load().catch(() => {});
    const id = setInterval(() => load().catch(() => {}), 5 * 60_000);
    const onFocus = () => load().catch(() => {});
    window.addEventListener("focus", onFocus);
    return () => { alive = false; clearInterval(id); window.removeEventListener("focus", onFocus); };
  }, [user]);

  // live: computed from current prices
  const live = useMemo(() => {
    const out = [];
    const today = new Date().toISOString().slice(0, 10);
    const in3 = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    for (const s of stocks) {
      const q = quotes[s.symbol] || quotes[s.ticker];
      const p = q?.price;
      const stock = { ticker: s.ticker, symbol: s.symbol, name: s.name, currency: q?.currency };
      const lvl = buyLevels[s.ticker];
      if (Number.isFinite(p) && Number.isFinite(lvl) && p <= lvl * 1.01)
        out.push({ key: `live:buy:${s.ticker}:${lvl}:${today}`, title: p <= lvl ? `🎯 ${s.ticker} je na vaší nákupní ceně` : `🔔 ${s.ticker} je blízko nákupní ceny`, body: `Cena ${fmtP(p)}, vaše nákupní cena ${fmtP(lvl)}.`, stock });
      const tg = targets[s.ticker];
      if (s.held && Number.isFinite(p) && Number.isFinite(tg) && tg > 0 && p >= tg)
        out.push({ key: `live:target:${s.ticker}:${tg}`, title: cz ? sk`🏁 ${s.ticker} dosáhla vaší cílové ceny` : `🏁 ${s.ticker} reached your target price`, body: cz ? sk`Cena ${fmtP(p)}, váš cíl ${fmtP(tg)}. Zvažte, jestli prodat.` : `Price ${fmtP(p)}, your target ${fmtP(tg)}.`, stock });
      const a = alerts[s.ticker];
      if (a && Number.isFinite(p)) {
        if (Number.isFinite(a.above) && p >= a.above) out.push({ key: `live:above:${s.ticker}:${a.above}:${today}`, title: `🔔 ${s.ticker} nad ${fmtP(a.above)}`, body: `Cena je teď ${fmtP(p)}.`, stock });
        if (Number.isFinite(a.below) && p <= a.below) out.push({ key: `live:below:${s.ticker}:${a.below}:${today}`, title: `🔔 ${s.ticker} pod ${fmtP(a.below)}`, body: `Cena je teď ${fmtP(p)}.`, stock });
      }
      // only a move from today's session (before the exchange opens it's still yesterday's close)
      const ch = q && !q.demo && tradedToday(q) && Number.isFinite(q.price) && Number.isFinite(q.previousClose) && q.previousClose > 0 ? (q.price / q.previousClose - 1) * 100 : NaN;
      if (s.held && Number.isFinite(ch) && Math.abs(ch) >= MOVE_STOCK) out.push({ key: `live:move:${s.ticker}:${tradeDay(q) || today}`, title: `${ch > 0 ? "🚀" : "📉"} ${s.ticker} ${fmtPct(ch, lang, 1)} dnes`, body: cz ? sk("Vaše akcie se dnes výrazně pohnula.") : "Big move today.", stock });
      const fd = fundamentals[s.symbol] || fundamentals[s.ticker];
      const ne = fd && !fd.demo ? fd.nextEarnings : null; // only real dates, never the demo estimate
      if (ne && ne >= today && ne <= in3) out.push({ key: `live:earn:${s.ticker}:${ne}`, title: `📣 ${s.ticker} ${ne === today ? "dnes" : "brzy"} zveřejní výsledky`, body: `Datum: ${ne.split("-").reverse().join(". ")}`, stock });
    }
    for (const [sym, name] of INDICES) {
      const q = quotes[sym];
      const ch = q && !q.demo && tradedToday(q) && Number.isFinite(q.price) && Number.isFinite(q.previousClose) && q.previousClose > 0 ? (q.price / q.previousClose - 1) * 100 : NaN;
      if (Number.isFinite(ch) && Math.abs(ch) >= MOVE_INDEX) out.push({ key: `live:idx:${sym}:${tradeDay(q) || today}`, title: `${ch > 0 ? "📈" : "📉"} ${name} ${fmtPct(ch, lang, 1)} dnes`, body: cz ? sk("Hlavní index se dnes výrazně pohnul.") : "Big index move today.", stock: { ticker: sym, symbol: sym, name } });
    }
    return [...extra, ...out];
  }, [stocks, quotes, buyLevels, targets, alerts, fundamentals, lang, cz, extra]);

  const unread = live.filter((x) => !seen.keys.includes(x.key)).length + sent.filter((x) => x.at > seen.at).length;
  const markSeen = () => {
    // add to what was seen before (not replace) → a notice once closed never counts as new again,
    // even if it briefly disappeared (prices still loading) and came back
    const next = mergeSeen(seen, { at: new Date().toISOString(), keys: live.map((x) => x.key) });
    setSeen(next);
    if (!setSeenExt) try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  };
  return { live, sent, unread, seen, markSeen };
}

export default function InboxBar({ inbox, open, setOpen, onOpenStock, onHide, user, lang }) {
  const cz = lang !== "en";
  const { live, sent, unread, seen, markSeen } = inbox;
  const [all, setAll] = useState(false);
  const total = live.length + sent.length;
  const toggle = () => { if (open) markSeen(); setOpen(!open); };
  const when = (iso) => {
    const d = new Date(iso);
    const days = Math.floor((Date.now() - d) / 864e5);
    const time = d.toLocaleTimeString(cz ? sk("cs-CZ") : "en-GB", { hour: "2-digit", minute: "2-digit" });
    return days <= 0 && new Date().toDateString() === d.toDateString() ? `${cz ? sk("dnes") : "today"} ${time}` : days <= 1 ? `${cz ? sk("včera") : "yesterday"} ${time}` : d.toLocaleDateString(cz ? sk("cs-CZ") : "en-GB", { day: "numeric", month: "numeric" });
  };
  const shownSent = all ? sent : sent.slice(0, 8);
  const item = (x, isNew) => {
    const stock = x.stock || (x.ticker ? { ticker: x.ticker, symbol: x.ticker, name: x.ticker } : null);
    return (
      <li key={x.key} className={`ib-item ${isNew ? "new" : ""} ${stock || x.onClick ? "click" : ""}`} onClick={() => (x.onClick ? x.onClick() : stock && onOpenStock(stock))}>
        <div className="ib-main"><b>{x.title}</b>{x.body && <span>{x.body}</span>}</div>
        {x.at && <span className="ib-when">{when(x.at)}</span>}
        {(stock || x.onClick) && <span className="ib-go">›</span>}
      </li>
    );
  };
  return (
    <section className={`ib ${unread ? "has-new" : ""}`}>
      <button className="ib-head" onClick={toggle} aria-expanded={open}>
        <span className="ib-bell">🔔{unread > 0 && <i>{unread > 9 ? "9+" : unread}</i>}</span>
        <span className="ib-title">
          <b>{cz ? sk("Upozornění") : "Notifications"}</b>
          <span className="muted small">{unread ? (cz ? sk`${unread} ${unread === 1 ? sk("nové") : unread < 5 ? sk("nová") : sk("nových")} – klepněte pro zobrazení` : `${unread} new`) : total ? (cz ? sk("nic nového · klepněte pro historii") : "nothing new") : (cz ? sk("zatím žádná") : "none yet")}</span>
        </span>
        <span className="ib-caret">{open ? "▴" : "▾"}</span>
      </button>
      {onHide && <button className="ib-x" onClick={onHide} aria-label={cz ? sk("Skrýt upozornění") : "Hide"} title={cz ? sk("Skrýt – ukáže se znovu, až přijde něco nového (nebo přes 🔔 nahoře)") : "Hide"}>✕</button>}
      {open && (
        <div className="ib-body">
          {live.length > 0 && (<>
            <div className="ib-kicker">{cz ? sk("Právě teď") : "Right now"}</div>
            <ul className="ib-list">{live.map((x) => item(x, !seen.keys.includes(x.key)))}</ul>
          </>)}
          {sent.length > 0 && (<>
            <div className="ib-kicker">{cz ? sk("Poslané do telefonu (30 dní)") : "Sent to your phone (30 days)"}</div>
            <ul className="ib-list">{shownSent.map((x) => item(x, x.at > seen.at))}</ul>
            {sent.length > 8 && <button className="link-btn" onClick={() => setAll((v) => !v)}>{all ? (cz ? sk("Zobrazit méně") : "Less") : (cz ? sk`Zobrazit všech ${sent.length}` : `Show all ${sent.length}`)}</button>}
          </>)}
          {!total && <p className="muted small" style={{ margin: "4px 0" }}>{cz ? sk("Zatím tu nic není. Upozornění si nastavíte u akcie ve Watchlistu přes ⋯ (hranice ceny nebo nákupní cena).") : "Nothing yet."}</p>}
          {!user && <p className="muted tiny" style={{ margin: "6px 0 0" }}>{cz ? sk("Historie upozornění poslaných do telefonu se ukáže po přihlášení.") : "Sign in to see notifications sent to your phone."}</p>}
        </div>
      )}
    </section>
  );
}
