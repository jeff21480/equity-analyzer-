import { useEffect, useMemo, useState } from "react";
import { getNews, getMarketNews, getQuotes, quoteSymbol } from "../data/provider.js";
import { WATCH_MARKETS } from "../data/markets.js";
import { pragueDay } from "../lib/useMorning.js";
import { earnSummary } from "../lib/earnSummary.js";
import { fmtPct, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";
import TickerLogo from "./TickerLogo.jsx";

// "📰 Přehled dne" on the home screen: a short briefing of the day, news about my stocks (Czech titles,
// good / bad tone) and signals for each of my stocks (fair price estimate, analysts, buy price, results).
const L = (lang, cz, en) => (lang === "en" ? en : sk(cz));
const hhmm = (t, lang) => {
  const d = new Date(t);
  const today = d.toDateString() === new Date().toDateString();
  return today ? d.toLocaleTimeString(lang === "en" ? "en-GB" : "cs-CZ", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString(lang === "en" ? "en-GB" : "cs-CZ", { day: "numeric", month: "numeric" });
};
// briefing time: "13:32", "včera 22:15", else the date
const bTime = (t, lang) => {
  const d = new Date(t), hm = d.toLocaleTimeString(lang === "en" ? "en-GB" : "cs-CZ", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === new Date().toDateString()) return hm;
  if (d.toDateString() === new Date(Date.now() - 864e5).toDateString()) return `${L(lang, "včera", "yest.")} ${hm}`;
  return hhmm(t, lang);
};
const pctTxt = (v, lang, d = 1) => (Number.isFinite(v) ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmtPct(Math.abs(v), lang, d, false)}`.replace(/ /g, "\u00a0") : "—");

// New York: "pre" (before the open), "open", "after" (after the close), "wknd" – picks "today" vs "yesterday" in the briefing
function usPhase(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now).map((x) => [x.type, x.value]));
  if (p.weekday === "Sat" || p.weekday === "Sun") return { ph: "wknd", mon: false };
  const m = (Number(p.hour) % 24) * 60 + Number(p.minute);
  return { ph: m < 570 ? "pre" : m < 960 ? "open" : "after", mon: p.weekday === "Mon" };
}

export default function DayDigest({ morning = null, locked = false, user, portfolio, watchTickers = [], quotes = {}, fundamentals = {}, saved = [], buyLevels = {}, lang, onOpen }) {
  // my stocks: held first, then watched
  const stocks = useMemo(() => {
    const m = new Map();
    for (const a of Object.values(portfolio?.brokers || {})) for (const p of a.positions || []) {
      if (p.category === "CRYPTO") continue;
      if (!m.has(p.ticker)) m.set(p.ticker, { ticker: p.ticker, symbol: quoteSymbol(p), name: p.name, held: true });
    }
    for (const tk of watchTickers) if (!m.has(tk)) m.set(tk, { ticker: tk, symbol: tk, name: quotes[tk]?.name || tk, held: false });
    return [...m.values()];
  }, [portfolio, watchTickers]); // eslint-disable-line react-hooks/exhaustive-deps
  const symKey = stocks.map((s) => s.symbol).join(",");
  const byTicker = useMemo(() => new Map(stocks.flatMap((s) => [[s.ticker.split(".")[0].toUpperCase(), s], [s.symbol.split(".")[0].toUpperCase(), s]])), [stocks]);
  const open = (s) => onOpen?.({ ticker: s.ticker, symbol: s.symbol, name: s.name }, quotes[s.symbol] || quotes[s.ticker]);

  // news (last 7 days, 5 per stock, Czech titles and tone from the server)
  const [news, setNews] = useState(null);
  useEffect(() => {
    let alive = true;
    setNews(null);
    getNews(stocks.map((s) => s.symbol).slice(0, 25)).then((d) => alive && setNews(d || {})).catch(() => alive && setNews({}));
    return () => { alive = false; };
  }, [symKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // analysts' recommendations
  const [rec, setRec] = useState({});
  useEffect(() => {
    let alive = true;
    const syms = stocks.map((s) => s.symbol).slice(0, 30);
    if (!syms.length) return undefined;
    fetch(`/api/stats?rec=1&symbols=${encodeURIComponent(syms.join(","))}`).then((r) => (r.ok ? r.json() : null)).then((d) => alive && d?.rec && setRec(d.rec)).catch(() => {});
    return () => { alive = false; };
  }, [symKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // the AI morning news (loaded once in the app, see lib/useMorning.js)
  useEffect(() => {
    if (morning?.length && !locked) try { localStorage.setItem("ea_morning_read_v1", pragueDay()); } catch { /* private mode */ } // read → the top-bar badge goes off
  }, [morning, locked]);

  // pre-market / after-hours move of the whole market (SPY, QQQ carry the extended-hours price)
  const [{ ph, mon }, setPh] = useState(() => usPhase());
  const [idx, setIdx] = useState({});
  useEffect(() => {
    let alive = true;
    const load = () => { const p = usPhase(); setPh(p); if (p.ph === "pre" || p.ph === "after") getQuotes(["SPY", "QQQ"]).then((r) => alive && setIdx(r?.source === "demo" ? {} : r?.quotes || {})).catch(() => {}); };
    load(); const id = setInterval(load, 120_000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  // ---------- briefing ----------
  const day = (s) => { const q = quotes[s.symbol] || quotes[s.ticker]; return Number.isFinite(q?.changePct) ? q.changePct : Number.isFinite(q?.price) && q?.previousClose > 0 ? (q.price / q.previousClose - 1) * 100 : NaN; };
  const brief = [];
  const mkt = WATCH_MARKETS.filter((m) => /S&P|Nasdaq/i.test(m.name)).map((m) => { const q = quotes[m.symbol]; const ch = Number.isFinite(q?.changePct) ? q.changePct : q?.previousClose > 0 ? (q.price / q.previousClose - 1) * 100 : NaN; return Number.isFinite(ch) ? `${m.name} ${pctTxt(ch, lang)}` : null; }).filter(Boolean);
  // before the open (and at the weekend) the regular-session numbers are from the last trading day
  const past = ph === "pre" || ph === "wknd";
  const lastDay = ph === "wknd" || mon ? L(lang, "v pátek", "on Friday") : L(lang, "včera", "yesterday");
  const extIdx = [["S&P 500", "SPY"], ["Nasdaq", "QQQ"]].map(([n, sy]) => { const x = idx[sy]?.ext; return x && Number.isFinite(x.changePct) ? `${n} ${pctTxt(x.changePct, lang)}` : null; }).filter(Boolean);
  if (extIdx.length) brief.push({ ic: ph === "pre" ? "🌅" : "🌙", t: (ph === "pre" ? L(lang, "Před otevřením burzy: ", "Pre-market: ") : L(lang, "Po zavření burzy: ", "After hours: ")) + extIdx.join(", ") + "." });
  const heldExt = stocks.filter((s) => s.held).map((s) => ({ ...s, x: (quotes[s.symbol] || quotes[s.ticker])?.ext })).filter((s) => s.x && Number.isFinite(s.x.changePct));
  if (heldExt.length) {
    const up = heldExt.filter((s) => s.x.changePct > 0).length, dn = heldExt.filter((s) => s.x.changePct < 0).length;
    const srt = [...heldExt].sort((a, b) => b.x.changePct - a.x.changePct), best = srt[0], worst = srt[srt.length - 1];
    const lead = ph === "pre" ? L(lang, "Vaše akcie před otevřením", "Your stocks pre-market") : L(lang, "Vaše akcie po zavření", "Your stocks after hours");
    brief.push({ ic: up >= dn ? "📈" : "📉", t: `${lead}: ${lang === "en" ? `${up} up, ${dn} down. Best ${best.ticker} ${pctTxt(best.x.changePct, lang)}${worst !== best ? `, worst ${worst.ticker} ${pctTxt(worst.x.changePct, lang)}` : ""}` : sk`rostoucích ${up}, klesajících ${dn}. Nejlépe ${best.ticker} ${pctTxt(best.x.changePct, lang)}${worst !== best ? sk`, nejhůř ${worst.ticker} ${pctTxt(worst.x.changePct, lang)}` : ""}`}.` });
  }
  if (mkt.length) brief.push({ ic: "🌍", cls: past ? "dd-past" : "", t: (past ? (lang === "en" ? `Market ${lastDay}: ` : sk`Trh ${lastDay}: `) : L(lang, "Trh dnes: ", "Market today: ")) + mkt.join(", ") + "." });
  const held = stocks.filter((s) => s.held).map((s) => ({ ...s, ch: day(s) })).filter((s) => Number.isFinite(s.ch));
  if (held.length) {
    const up = held.filter((s) => s.ch > 0).length, dn = held.filter((s) => s.ch < 0).length;
    const best = [...held].sort((a, b) => b.ch - a.ch)[0], worst = [...held].sort((a, b) => a.ch - b.ch)[0];
    brief.push({ ic: up >= dn ? "📈" : "📉", cls: past ? "dd-past" : "", t: past
      ? (lang === "en" ? `Your stocks ${lastDay}: ${up} up, ${dn} down. Best ${best.ticker} ${pctTxt(best.ch, lang)}${worst !== best ? `, worst ${worst.ticker} ${pctTxt(worst.ch, lang)}` : ""}.` : sk`Vaše akcie ${lastDay}: rostoucích ${up}, klesajících ${dn}. Nejlépe ${best.ticker} ${pctTxt(best.ch, lang)}${worst !== best ? sk`, nejhůř ${worst.ticker} ${pctTxt(worst.ch, lang)}` : ""}.`)
      : lang === "en"
      ? `Your stocks today: ${up} up, ${dn} down. Best ${best.ticker} ${pctTxt(best.ch, lang)}${worst !== best ? `, worst ${worst.ticker} ${pctTxt(worst.ch, lang)}` : ""}.`
      : sk`Vaše akcie dnes: rostoucích ${up}, klesajících ${dn}. Nejlépe ${best.ticker} ${pctTxt(best.ch, lang)}${worst !== best ? sk`, nejhůř ${worst.ticker} ${pctTxt(worst.ch, lang)}` : ""}.` });
  }
  const today = new Date().toLocaleDateString("en-CA"), tomorrow = new Date(Date.now() + 864e5).toLocaleDateString("en-CA");
  const f = (s) => { const x = fundamentals[s.symbol] || fundamentals[s.ticker]; return x && !x.demo ? x : null; };
  const eT = stocks.filter((s) => f(s)?.nextEarnings === today).map((s) => s.ticker), eM = stocks.filter((s) => f(s)?.nextEarnings === tomorrow).map((s) => s.ticker);
  if (eT.length) brief.push({ ic: "📣", t: L(lang, "Dnes zveřejní výsledky: ", "Reporting today: ") + eT.join(", ") + "." });
  if (eM.length) brief.push({ ic: "🗓️", t: L(lang, "Zítra zveřejní výsledky: ", "Reporting tomorrow: ") + eM.join(", ") + "." });
  for (const s of stocks) {
    const le = f(s)?.lastEarnings;
    if (!le?.date || (Date.now() - Date.parse(le.date + "T12:00:00")) / 864e5 > 3) continue;
    const sm = earnSummary(le);
    if (sm) brief.push({ ic: "📊", t: `${s.ticker} ${sm.q}: ${lang === "en" ? sm.head.replace(/^\S+\s/, "") : sk(sm.head).replace(/^\S+\s/, "")}. ${sm.text}`, s });
  }
  // the newest headlines about my stocks (last 12 h) – the briefing stays fresh during the day
  const mUrls = new Set((morning || []).map((x) => x.url).filter((u) => u && u.length > 8));
  const fresh = Object.entries(news || {}).flatMap(([sym, list]) => (list || []).map((n) => ({ ...n, sym })))
    .filter((n) => n?.headline && Date.now() - n.time < 12 * 3600_000 && !mUrls.has(n.url))
    .sort((a, b) => b.time - a.time).filter((n, i, a) => a.findIndex((y) => y.headline === n.headline) === i).slice(0, 4);
  if (fresh.length) {
    brief.push({ head: L(lang, "🆕 Nejnovější zprávy", "🆕 Latest news") });
    for (const n of fresh) { const s = byTicker.get(n.sym.split(".")[0].toUpperCase()); brief.push({ ic: n.sentiment === "pos" ? "▲" : n.sentiment === "neg" ? "▼" : "•", cls: n.sentiment === "pos" ? "up" : n.sentiment === "neg" ? "down" : "", time: n.time, t: `${s?.ticker || n.sym}: ${(lang !== "en" && n.cs) || n.headline}`, url: n.url, s }); }
  }
  const mList = locked ? [] : morning || [];
  if (mList.length) brief.push({ head: L(lang, "☀️ AI výběr přes noc (20:00–7:00)", "☀️ AI picks overnight (20:00–7:00)") });
  for (const x of mList) brief.push({ ic: x.tone === "pos" ? "▲" : x.tone === "neg" ? "▼" : "•", cls: x.tone === "pos" ? "up" : x.tone === "neg" ? "down" : "", time: x.t, t: `${x.tk ? `${x.tk}: ` : ""}${x.s}`, url: x.url, s: x.tk ? byTicker.get(String(x.tk).toUpperCase()) : null });

  // ---------- news ----------
  const [nf, setNf] = useState("all");
  const [mNews, setMNews] = useState(null); // general market headlines, loaded when "Trh" is picked
  useEffect(() => {
    if (nf !== "market" || mNews) return undefined;
    let alive = true;
    getMarketNews().then((d) => alive && setMNews(d || [])).catch(() => alive && setMNews([]));
    return () => { alive = false; };
  }, [nf]); // eslint-disable-line react-hooks/exhaustive-deps
  const [nMore, setNMore] = useState(false);
  const items = useMemo(() => {
    const out = [], seen = new Set();
    for (const [sym, list] of Object.entries(news || {})) for (const n of list || []) {
      if (!n?.headline || seen.has(n.headline)) continue;
      seen.add(n.headline);
      const s = byTicker.get(sym.split(".")[0].toUpperCase()) || { ticker: sym, symbol: sym, name: sym };
      out.push({ ...n, s });
    }
    return out.sort((a, b) => b.time - a.time);
  }, [news, byTicker]);
  const mItems = (mNews || []).map((n) => ({ ...n, s: null })).sort((a, b) => b.time - a.time);
  const shownNews = nf === "market" ? mItems : items.filter((n) => nf === "all" || (nf === "held" && n.s.held) || (nf === "watch" && !n.s.held) || n.sentiment === nf);
  const nList = shownNews.slice(0, nMore ? 40 : 10);

  // ---------- signals ----------
  const fair = {};
  for (const x of saved) { const k = (x.ticker || x.name || "").toUpperCase().replace(/\.US$/, ""); if (k && !fair[k]) fair[k] = x; }
  const [sMore, setSMore] = useState(false);
  const sig = stocks.map((s) => {
    const q = quotes[s.symbol] || quotes[s.ticker], price = q?.price;
    const k = s.ticker.toUpperCase().replace(/\.US$/, "");
    const fv = fair[k] || fair[s.symbol.toUpperCase().replace(/\.US$/, "")];
    const upside = fv && Number.isFinite(fv.base) && Number.isFinite(price) && price > 0 ? (fv.base / price - 1) * 100 : NaN;
    const r = rec[s.symbol] || rec[s.ticker];
    const tot = r ? r.strongBuy + r.buy + r.hold + r.sell + r.strongSell : 0;
    const buyShare = tot ? ((r.strongBuy + r.buy) / tot) * 100 : NaN, sellShare = tot ? ((r.sell + r.strongSell) / tot) * 100 : NaN;
    const anl = !tot ? null : buyShare >= 75 ? ["sb", L(lang, "Silný nákup", "Strong buy")] : buyShare >= 55 ? ["b", L(lang, "Nákup", "Buy")] : sellShare >= 35 ? ["s", L(lang, "Prodat", "Sell")] : ["h", L(lang, "Držet", "Hold")];
    const lvl = buyLevels[s.ticker];
    const toBuy = Number.isFinite(lvl) && Number.isFinite(price) ? (price / lvl - 1) * 100 : NaN;
    const le = f(s)?.lastEarnings;
    const res = le?.date && (Date.now() - Date.parse(le.date + "T12:00:00")) / 864e5 <= 45 ? earnSummary(le) : null;
    // pluses and minuses → overall picture
    let plus = 0, minus = 0;
    if (Number.isFinite(upside)) upside >= 10 ? plus++ : upside <= -10 && minus++;
    if (anl) anl[0] === "sb" || anl[0] === "b" ? plus++ : anl[0] === "s" && minus++;
    if (Number.isFinite(toBuy)) toBuy <= 1 && plus++;
    if (res?.verdict === "beat") plus++; else if (res?.verdict === "miss") minus++;
    return { s, ch: day(s), upside, anl, buyShare, tot, toBuy, res, plus, minus, n: (Number.isFinite(upside) ? 1 : 0) + (anl ? 1 : 0) + (Number.isFinite(toBuy) ? 1 : 0) + (res?.verdict ? 1 : 0) };
  }).sort((a, b) => (b.plus - b.minus) - (a.plus - a.minus) || b.n - a.n || (b.ch || 0) - (a.ch || 0));
  const sList = sig.slice(0, sMore ? sig.length : 8);

  if (!stocks.length) return <p className="muted">{L(lang, "Přidejte si akcie do watchlistu nebo nahrajte výpis – přehled dne se pak sestaví z nich.", "Add stocks to your watchlist or upload a statement – the daily overview is built from them.")}</p>;

  return (
    <div className="dd">
      <section className="card dd-brief">
        <h3 className="card-title">🧭 {L(lang, "Briefing dne", "Daily briefing")}</h3>
        {brief.length ? (
          <ul className="dd-bl">
            {brief.map((b, i) => b.head ? <li key={i} className="dd-bh">{b.head}</li> : (
              <li key={i} className={b.cls === "dd-past" ? "dd-past" : ""}>
                <span className={`dd-ic ${b.cls || ""}`}>{b.ic}</span>
                <span>{b.time > 0 && <span className="dd-bt">{bTime(b.time, lang)}</span>}{b.s ? <button className="dd-tk" onClick={() => open(b.s)}>{b.t}</button> : b.t}{b.url && <> <a className="muted tiny" href={b.url} target="_blank" rel="noopener noreferrer">{L(lang, "zdroj", "source")}</a></>}</span>
              </li>
            ))}
          </ul>
        ) : <p className="muted small">{L(lang, "Načítám…", "Loading…")}</p>}
        {locked && <p className="muted tiny">🔒 {L(lang, "AI výběr nočních zpráv o vašich akciích je součástí Premium.", "AI picks of overnight news are part of Premium.")} <button className="dd-more" style={{ marginTop: 0 }} onClick={() => window.dispatchEvent(new Event("ea-premium"))}>👑 Premium</button></p>}
        {!locked && user && morning && !morning.length && <p className="muted tiny">{L(lang, "AI výběr nočních zpráv o vašich akciích přibude každý všední den po 7:00.", "AI picks of overnight news about your stocks arrive every weekday after 7:00.")}</p>}
      </section>

      <section className="card dd-news">
        <div className="dd-h">
          <h3 className="card-title">📰 {L(lang, "Zprávy o mých akciích", "News about my stocks")}</h3>
          <div className="dd-chips">
            {[["all", L(lang, "Vše", "All")], ["held", L(lang, "Portfolio", "Portfolio")], ["watch", "Watchlist"], ["pos", L(lang, "▲ Dobré", "▲ Good")], ["neg", L(lang, "▼ Špatné", "▼ Bad")], ["market", L(lang, "🌍 Trh", "🌍 Market")]].map(([k, l]) => (
              <button key={k} className={nf === k ? "on" : ""} onClick={() => { setNf(k); setNMore(false); }}>{l}</button>
            ))}
          </div>
        </div>
        {(nf === "market" ? mNews === null : news === null) ? <p className="muted small">{L(lang, "Načítám zprávy…", "Loading news…")}</p> : !nList.length ? <p className="muted small">{L(lang, "Žádné zprávy za posledních 7 dní.", "No news in the last 7 days.")}</p> : (
          <ul className="dd-nl">
            {nList.map((n, i) => (
              <li key={i}>
                <span className="dd-time">{hhmm(n.time, lang)}</span>
                {n.s ? <button className="dd-pill" onClick={() => open(n.s)}>{n.s.ticker.replace(/\.[A-Z]+$/, "")}</button> : <span className="dd-pill dd-pill-m">{L(lang, "Trh", "Market")}</span>}
                <span className={`dd-tone ${n.sentiment === "pos" ? "up" : n.sentiment === "neg" ? "down" : "muted"}`} title={n.sentiment === "pos" ? L(lang, "Dobrá zpráva", "Good news") : n.sentiment === "neg" ? L(lang, "Špatná zpráva", "Bad news") : ""}>{n.sentiment === "pos" ? "▲" : n.sentiment === "neg" ? "▼" : "•"}</span>
                <a className="dd-hl" href={n.url} target="_blank" rel="noopener noreferrer">{lang !== "en" && n.cs ? n.cs : n.headline}</a>
              </li>
            ))}
          </ul>
        )}
        {shownNews.length > 10 && <button className="dd-more" onClick={() => setNMore((v) => !v)}>{nMore ? L(lang, "Méně ▴", "Less ▴") : L(lang, `Další zprávy (${Math.min(shownNews.length, 40) - 10}) ▾`, `More (${Math.min(shownNews.length, 40) - 10}) ▾`)}</button>}
      </section>

      <section className="card dd-sig">
        <h3 className="card-title">📡 {L(lang, "Signály mých akcií", "Signals for my stocks")}</h3>
        <div className="dd-st">
          <div className="dd-sr dd-sh" aria-hidden="true">
            <span>{L(lang, "Akcie", "Stock")}</span><span>{L(lang, "Dnes", "Today")}</span><span>{L(lang, "Férová cena", "Fair price")}</span><span>{L(lang, "Analytici", "Analysts")}</span><span>{L(lang, "Výsledky", "Results")}</span><span>{L(lang, "Celkově", "Overall")}</span>
          </div>
          {sList.map((x) => (
            <div key={x.s.ticker} className="dd-sr" role="button" tabIndex={0} onClick={() => open(x.s)} onKeyDown={(e) => e.key === "Enter" && open(x.s)}>
              <span className="dd-sn"><TickerLogo ticker={x.s.ticker} symbol={x.s.symbol} name={x.s.name} size={24} /><b>{x.s.ticker.replace(/\.[A-Z]+$/, "")}</b>{x.s.held && <i className="dd-held" title={L(lang, "Držím", "Held")}>●</i>}</span>
              <span className={tone(x.ch)} data-l={L(lang, "Dnes", "Today")}>{pctTxt(x.ch, lang, 2)}</span>
              <span className={Number.isFinite(x.upside) ? tone(x.upside) : "muted"} data-l={L(lang, "Férová cena", "Fair price")}>{Number.isFinite(x.upside) ? pctTxt(x.upside, lang, 0) : "—"}</span>
              <span className={`dd-anl ${x.anl?.[0] || ""}`} data-l={L(lang, "Analytici", "Analysts")}>{x.anl ? `${x.anl[1]} ${Math.round(x.buyShare)} %` : "—"}</span>
              <span className={x.res?.verdict === "beat" ? "up" : x.res?.verdict === "miss" ? "down" : "muted"} data-l={L(lang, "Výsledky", "Results")}>{x.res ? `${x.res.verdict === "beat" ? "👍" : x.res.verdict === "miss" ? "👎" : x.res.verdict === "mixed" ? "⚖️" : "➖"} ${x.res.q}` : "—"}</span>
              <span className={`dd-ov ${x.plus > x.minus ? "up" : x.minus > x.plus ? "down" : "muted"}`} data-l={L(lang, "Celkově", "Overall")}>
                {x.n === 0 ? "—" : x.plus > x.minus ? `🟢 ${x.plus}× ${L(lang, "plus", "plus")}` : x.minus > x.plus ? `🔴 ${x.minus}× ${L(lang, "mínus", "minus")}` : `⚪ ${L(lang, "vyrovnané", "mixed")}`}
                {Number.isFinite(x.toBuy) && x.toBuy <= 1 && <em className="dd-buy">🎯</em>}
              </span>
            </div>
          ))}
        </div>
        {sig.length > 8 && <button className="dd-more" onClick={() => setSMore((v) => !v)}>{sMore ? L(lang, "Méně ▴", "Less ▴") : L(lang, `Další akcie (${sig.length - 8}) ▾`, `More stocks (${sig.length - 8}) ▾`)}</button>}
        <p className="muted tiny" style={{ margin: "8px 0 0" }}>{L(lang, "Férová cena = váš uložený odhad oproti dnešní ceně. Analytici = podíl doporučení „koupit“ (Finnhub). Výsledky = poslední čtvrtletí oproti odhadům. 🎯 = cena je u vaší nákupní ceny. Jen pro informaci, nejde o investiční doporučení.", "Fair price = your saved estimate vs today's price. Analysts = share of buy ratings (Finnhub). Results = last quarter vs estimates. 🎯 = price at your buy level. Informational only, not investment advice.")}</p>
      </section>
    </div>
  );
}
