import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabase, authConfigured } from "../lib/supabase.js";
import { buildOverview } from "../lib/portfolio.js";
import { Avatar } from "./AvatarPicker.jsx";
import { ytdVsSpx, loadYearHistory } from "../lib/benchmark.js";
import { quoteSymbol } from "../data/provider.js";
import MicButton from "./MicButton.jsx";
import { sk } from "../lib/tr.js";

// "Komunita": one common chat for logged-in users + portfolios that people chose to share.
// A shared portfolio shows only stocks and their weight in % – never amounts or prices.

const QUICK = ["👍", "❤️", "😂", "😮", "🚀", "📈", "📉", "🙏"];
const EMOJIS = ["😀", "😂", "🤣", "😊", "😍", "😎", "🤔", "😮", "😢", "😡", "🙈", "🥳", "👍", "👎", "👏", "🙏", "💪", "🤝", "👀", "🔥", "🚀", "📈", "📉", "💰", "💸", "💎", "🐂", "🐻", "🎯", "✅", "❌", "⚠️", "❤️", "💔", "⭐", "🎉"];
const sameR = (a, b) => a.message_id === b.message_id && a.user_id === b.user_id && a.emoji === b.emoji;
const COLS = "user_id,nickname,avatar,share,holdings,perf_pct,spx_pct,updated_at";
const parseAv = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
const avJson = (a) => { const s = a ? JSON.stringify(a) : null; return s && s.length <= 30000 ? s : null; };

// my holdings → [{ t, n, w, b }] with weights in % (largest first, max. 40); b = date of the last buy (no amounts)
function myHoldings(portfolio, quotes, baseCcy) {
  const { rows } = buildOverview(portfolio, quotes, baseCcy, {});
  const by = new Map();
  for (const r of rows) {
    if (!(Number.isFinite(r.valueAcc) && r.valueAcc > 0)) continue;
    const t = String(r.ticker).replace(/\.(US)$/i, "");
    const cur = by.get(t) || { t, n: r.name || t, v: 0, b: "" };
    cur.v += r.valueAcc;
    for (const l of r.lots || []) {
      const d = String(l.date || "").slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && !/sell/i.test(String(l.side || "")) && d > cur.b) cur.b = d;
    }
    by.set(t, cur);
  }
  const total = [...by.values()].reduce((s, x) => s + x.v, 0);
  if (!total) return [];
  return [...by.values()].sort((a, b) => b.v - a.v).slice(0, 40)
    .map((x) => ({ t: x.t, n: String(x.n).slice(0, 40), w: Math.round((x.v / total) * 1000) / 10, ...(x.b ? { b: x.b } : {}) }));
}
const daysAgo = (d) => Math.floor((Date.now() - new Date(d + "T12:00:00")) / 864e5);

function timeLabel(iso, lang) {
  const d = new Date(iso), now = new Date();
  const same = d.toDateString() === now.toDateString();
  const loc = lang === "en" ? "en-GB" : sk("cs-CZ");
  return same ? d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" }) : d.toLocaleString(loc, { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
}

// "$NVDA" in a message → clickable stock
function Body({ text, onTicker }) {
  const parts = String(text).split(/(\$[A-Za-z][A-Za-z0-9.]{0,9})/g);
  return parts.map((p, i) => (/^\$[A-Za-z]/.test(p)
    ? <button key={i} className="cm-tk" onClick={() => onTicker(p.slice(1).toUpperCase())}>{p.toUpperCase()}</button>
    : <span key={i}>{p}</span>));
}

export default function Community({ user, avatar, portfolio, quotes, baseCcy = "CZK", lang, isAdmin, onOpen, onLogin, toast }) {
  const cz = lang !== "en";
  const [sb, setSb] = useState(null);
  const [me, setMe] = useState(undefined); // undefined = loading, null = no profile yet
  const [profiles, setProfiles] = useState({});
  const [msgs, setMsgs] = useState([]);
  const [view, setView] = useState("chat");
  const [text, setText] = useState("");
  const [nick, setNick] = useState("");
  const [shareNew, setShareNew] = useState(true);
  const [err, setErr] = useState("");
  const [openPf, setOpenPf] = useState(null);
  const [missingDb, setMissingDb] = useState(false);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const warnedRef = useRef(false);
  const [reacts, setReacts] = useState([]); // [{ message_id, user_id, emoji }]
  const [noReact, setNoReact] = useState(false); // reactions table not created yet → hide reactions
  const [pickFor, setPickFor] = useState(null); // message id whose reaction bar is open
  const [emojiOpen, setEmojiOpen] = useState(false);

  const holdings = useMemo(() => myHoldings(portfolio, quotes, baseCcy), [portfolio, quotes, baseCcy]);
  // this year's performance (since 1 January) vs the S&P 500 – needs last year's closing prices
  const [hist, setHist] = useState({});
  const heldSyms = useMemo(() => [...new Set(Object.values(portfolio?.brokers || {}).flatMap((a) => (a.positions || []).map((p) => quoteSymbol(p))))], [portfolio]);
  useEffect(() => {
    let alive = true, tries = 0, timer = null;
    const run = async () => {
      const got = await loadYearHistory(heldSyms);
      if (!alive) return;
      setHist((h) => ({ ...h, ...got }));
      const missing = ["SPY", ...heldSyms].filter((x) => !got[x]);
      if (missing.length && ++tries < 6) timer = setTimeout(run, 70_000); // the free data plan fills in a few per minute
    };
    if (user) run();
    return () => { alive = false; clearTimeout(timer); };
  }, [heldSyms.join(","), user]); // eslint-disable-line react-hooks/exhaustive-deps
  const perf = useMemo(() => ytdVsSpx(portfolio, quotes, baseCcy, hist), [portfolio, quotes, baseCcy, hist]);
  const round1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
  const holdingsKey = JSON.stringify([holdings.map((h) => [h.t, Math.round(h.w), h.b || ""]), round1(perf?.mine), round1(perf?.spx)]);

  // load profiles, my profile, messages + live updates
  useEffect(() => {
    if (!user || !authConfigured()) return;
    let alive = true, channel = null, client = null;
    (async () => {
      client = await getSupabase();
      if (!client || !alive) return;
      setSb(client);
      const [{ data: ps, error: e1 }, { data: ms }] = await Promise.all([
        client.from("community_profiles").select(COLS),
        client.from("chat_messages").select("id,user_id,body,created_at").order("created_at", { ascending: false }).limit(150),
      ]);
      if (!alive) return;
      if (e1) { if (/does not exist|schema cache|relation/i.test(e1.message)) setMissingDb(true); setMe(null); return; }
      const map = Object.fromEntries((ps || []).map((p) => [p.user_id, p]));
      setProfiles(map);
      setMe(map[user.id] || null);
      setMsgs((ms || []).reverse());
      const ids = (ms || []).map((m) => m.id);
      if (ids.length) {
        const { data: rs, error: e2 } = await client.from("chat_reactions").select("message_id,user_id,emoji").in("message_id", ids);
        if (!alive) return;
        if (e2) setNoReact(true); else setReacts(rs || []);
      }
      channel = client.channel("ea-chat")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, ({ new: m }) => setMsgs((x) => (x.some((y) => y.id === m.id) ? x : [...x, m].slice(-300))))
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat_messages" }, ({ old }) => setMsgs((x) => x.filter((y) => y.id !== old.id)))
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_reactions" }, ({ new: r }) => setReacts((x) => (x.some((y) => sameR(y, r)) ? x : [...x, r])))
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat_reactions" }, ({ old }) => setReacts((x) => x.filter((y) => !sameR(y, old))))
        .subscribe();
    })();
    return () => { alive = false; if (channel && client) client.removeChannel(channel); };
  }, [user]);

  // a message from someone we don't know yet → load their profile
  useEffect(() => {
    if (!sb) return;
    const unknown = [...new Set(msgs.map((m) => m.user_id))].filter((id) => !profiles[id]);
    if (!unknown.length) return;
    sb.from("community_profiles").select(COLS).in("user_id", unknown)
      .then(({ data }) => data?.length && setProfiles((p) => ({ ...p, ...Object.fromEntries(data.map((x) => [x.user_id, x])) })));
  }, [msgs, sb]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (view === "chat") endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.length, view]);

  // keep my shared portfolio up to date (weights only)
  useEffect(() => {
    if (!sb || !me?.share) return;
    const t = setTimeout(async () => {
      const row = { holdings, perf_pct: round1(perf?.mine), spx_pct: round1(perf?.spx), avatar: avJson(avatar), updated_at: new Date().toISOString() };
      const { error } = await sb.from("community_profiles").update(row).eq("user_id", user.id);
      if (!error) { setMe((m) => ({ ...m, ...row })); setProfiles((p) => ({ ...p, [user.id]: { ...p[user.id], ...row } })); }
      else if (!warnedRef.current) { warnedRef.current = true; toast?.((cz ? sk("Sdílené portfolio se nepodařilo uložit: ") : "Shared portfolio not saved: ") + String(error.message || "").slice(0, 120)); }
    }, 2500);
    return () => clearTimeout(t);
  }, [sb, me?.share, holdingsKey, avatar]); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveProfile(e) {
    e?.preventDefault();
    setErr("");
    const n = nick.trim();
    if (n.length < 2 || n.length > 24) { setErr(cz ? sk("Přezdívka musí mít 2–24 znaků.") : "Nickname must be 2–24 characters."); return; }
    const row = { user_id: user.id, nickname: n, avatar: avJson(avatar), share: shareNew, holdings: shareNew ? holdings : null, perf_pct: shareNew ? round1(perf?.mine) : null, spx_pct: shareNew ? round1(perf?.spx) : null, updated_at: new Date().toISOString() };
    const { error } = await sb.from("community_profiles").upsert(row);
    if (error) { setErr(/duplicate|unique/i.test(error.message) ? (cz ? sk("Tuhle přezdívku už někdo má.") : "This nickname is taken.") : error.message); return; }
    setMe(row); setProfiles((p) => ({ ...p, [user.id]: row })); setNick("");
  }

  async function toggleShare() {
    const share = !me.share;
    const row = { share, holdings: share ? holdings : null, perf_pct: share ? round1(perf?.mine) : null, spx_pct: share ? round1(perf?.spx) : null, updated_at: new Date().toISOString() };
    const { error } = await sb.from("community_profiles").update(row).eq("user_id", user.id);
    if (error) { toast?.(error.message); return; }
    setMe((m) => ({ ...m, ...row })); setProfiles((p) => ({ ...p, [user.id]: { ...p[user.id], ...row } }));
    toast?.(share ? (cz ? sk("Portfolio sdílíš (jen akcie a podíl v %)") : "Portfolio shared (stocks and % only)") : (cz ? sk("Portfolio už nesdílíš") : "Portfolio no longer shared"));
  }

  async function send(e) {
    e?.preventDefault();
    const body = text.trim();
    if (!body || !sb) return;
    setText("");
    const { data, error } = await sb.from("chat_messages").insert({ user_id: user.id, body: body.slice(0, 1000) }).select().single();
    if (error) { setText(body); toast?.(/Moc zpráv/.test(error.message) ? error.message : (cz ? sk("Zprávu se nepodařilo odeslat") : "Message not sent")); return; }
    setMsgs((x) => (x.some((y) => y.id === data.id) ? x : [...x, data]));
  }

  async function react(m, emoji) {
    setPickFor(null);
    if (!sb || noReact) return;
    const r = { message_id: m.id, user_id: user.id, emoji };
    const had = reacts.some((y) => sameR(y, r));
    setReacts((x) => (had ? x.filter((y) => !sameR(y, r)) : [...x, r])); // show it at once
    const { error } = had
      ? await sb.from("chat_reactions").delete().match(r)
      : await sb.from("chat_reactions").insert(r);
    if (error) {
      setReacts((x) => (had ? [...x, r] : x.filter((y) => !sameR(y, r))));
      if (/does not exist|schema cache|relation/i.test(error.message)) setNoReact(true);
      else toast?.(cz ? sk("Reakci se nepodařilo uložit") : "Reaction not saved");
    }
  }

  function addEmoji(em) {
    const el = inputRef.current;
    const a = el?.selectionStart ?? text.length, b = el?.selectionEnd ?? text.length;
    const next = (text.slice(0, a) + em + text.slice(b)).slice(0, 1000);
    setText(next);
    setEmojiOpen(false);
    requestAnimationFrame(() => { try { el?.focus(); el?.setSelectionRange(a + em.length, a + em.length); } catch { /* ignore */ } });
  }

  async function remove(m) {
    if (!window.confirm(cz ? sk("Smazat zprávu?") : "Delete message?")) return;
    const { error } = await sb.from("chat_messages").delete().eq("id", m.id);
    if (!error) setMsgs((x) => x.filter((y) => y.id !== m.id));
  }

  const pct = (v) => { const n = Number(v); return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toLocaleString(cz ? sk("cs-CZ") : "en-US", { maximumFractionDigits: 1 })} %`; };
  const openTicker = (t) => onOpen?.({ ticker: t, symbol: t, name: t });

  // ---------- states before the community ----------
  if (!authConfigured()) return <section className="card"><h2>{cz ? sk("Komunita") : "Community"}</h2><p className="muted">{cz ? sk("Přihlašování není v této instalaci zapnuté.") : "Login is not configured."}</p></section>;
  if (!user) return (
    <section className="card cm-intro">
      <h2>💬 {cz ? sk("Komunita") : "Community"}</h2>
      <p>{cz ? sk("Společný chat investorů a portfolia, která se rozhodli sdílet (jen akcie a podíl v %, žádné částky).") : "A common chat and portfolios people chose to share (stocks and % only, no amounts)."}</p>
      <button className="btn primary" onClick={onLogin}>{cz ? sk("Přihlásit se") : "Log in"}</button>
    </section>
  );
  if (missingDb) return <section className="card"><h2>💬 {cz ? sk("Komunita") : "Community"}</h2><p className="muted">{cz ? sk("Komunita ještě není zapnutá v databázi (správce musí spustit supabase/community.sql).") : "Community is not set up in the database yet (run supabase/community.sql)."}</p></section>;
  if (me === undefined) return <section className="card"><h2>💬 {cz ? sk("Komunita") : "Community"}</h2><p className="muted">{cz ? sk("Načítám…") : "Loading…"}</p></section>;
  if (me === null) return (
    <section className="card cm-intro">
      <h2>💬 {cz ? sk("Vítej v komunitě") : "Welcome to the community"}</h2>
      <p>{cz ? sk("Vyber si přezdívku – pod ní tě ostatní uvidí v chatu. Tvůj e-mail zůstane skrytý.") : "Pick a nickname – others will see you under it. Your e-mail stays hidden."}</p>
      <form className="cm-setup" onSubmit={saveProfile}>
        <div className="cm-setup-row"><Avatar avatar={avatar} fallback="?" size={40} /><input value={nick} onChange={(e) => setNick(e.target.value)} placeholder={cz ? sk("Přezdívka") : "Nickname"} maxLength={24} autoFocus /></div>
        <label className="cm-check"><input type="checkbox" checked={shareNew} onChange={(e) => setShareNew(e.target.checked)} /> {cz ? sk("Sdílet moje portfolio – ostatní uvidí jen akcie, jejich podíl v % a datum posledního nákupu, nikdy částky ani ceny.") : "Share my portfolio – others see only stocks and their % weight, never amounts or prices."}</label>
        {err && <p className="cm-err">{err}</p>}
        <button className="btn primary" type="submit">{cz ? sk("Vstoupit") : "Join"}</button>
      </form>
    </section>
  );

  const shared = Object.values(profiles).map((p) => (p.user_id === user.id && p.share && holdings.length ? { ...p, holdings, perf_pct: round1(perf?.mine) ?? p.perf_pct, spx_pct: round1(perf?.spx) ?? p.spx_pct } : p)).filter((p) => p.share && Array.isArray(p.holdings) && p.holdings.length)
    .sort((a, b) => (a.user_id === user.id ? -1 : b.user_id === user.id ? 1 : String(b.updated_at).localeCompare(String(a.updated_at))));

  return (
    <section className="card cm">
      <div className="cm-top">
        <h2>💬 {cz ? sk("Komunita") : "Community"}</h2>
        <div className="cm-me"><Avatar avatar={avatar} fallback={me.nickname[0]} size={26} /><b>{me.nickname}</b></div>
      </div>
      <label className="cm-check cm-share"><input type="checkbox" checked={!!me.share} onChange={toggleShare} /> {cz ? sk("Sdílet moje portfolio (jen akcie, podíl v % a datum nákupu)") : "Share my portfolio (stocks and % only)"}</label>
      <div className="seg cm-seg">
        <button className={view === "chat" ? "active" : ""} onClick={() => setView("chat")}>{cz ? sk("Chat") : "Chat"}</button>
        <button className={view === "pf" ? "active" : ""} onClick={() => setView("pf")}>{cz ? sk("Portfolia") : "Portfolios"} <span className="cm-n">{shared.length}</span></button>
      </div>

      {view === "chat" ? (
        <>
          <div className="cm-chat">
            {!msgs.length && <p className="muted cm-empty">{cz ? sk("Zatím tu nic není – napiš první zprávu. Tip: $NVDA udělá z tickeru odkaz.") : "Nothing here yet – write the first message. Tip: $NVDA links a stock."}</p>}
            {msgs.map((m, i) => {
              const p = profiles[m.user_id] || {};
              const mine = m.user_id === user.id;
              const cont = i > 0 && msgs[i - 1].user_id === m.user_id && new Date(m.created_at) - new Date(msgs[i - 1].created_at) < 5 * 60e3;
              return (
                <div key={m.id} className={`cm-msg ${mine ? "mine" : ""} ${cont ? "cont" : ""}`}>
                  {!mine && <div className="cm-av">{!cont && <Avatar avatar={parseAv(p.avatar)} fallback={(p.nickname || "?")[0]} size={32} />}</div>}
                  <div className="cm-bubble">
                    {!cont && !mine && <div className="cm-who">{p.nickname || "…"}</div>}
                    <div className="cm-text"><Body text={m.body} onTicker={openTicker} /></div>
                    <div className="cm-meta">{timeLabel(m.created_at, lang)}{(mine || isAdmin) && <button className="cm-del" onClick={() => remove(m)} aria-label={cz ? sk("Smazat") : "Delete"}>✕</button>}</div>
                    {!noReact && (() => {
                      const mine2 = reacts.filter((r) => r.message_id === m.id);
                      const counts = [];
                      for (const r of mine2) { const c = counts.find((x) => x.e === r.emoji); if (c) { c.n++; if (r.user_id === user.id) c.me = true; } else counts.push({ e: r.emoji, n: 1, me: r.user_id === user.id, who: [] }); }
                      for (const r of mine2) counts.find((x) => x.e === r.emoji).who.push(profiles[r.user_id]?.nickname || "…");
                      return (
                        <div className="cm-reacts">
                          {counts.map((c) => (
                            <button key={c.e} type="button" className={`cm-react${c.me ? " me" : ""}`} onClick={() => react(m, c.e)} title={c.who.join(", ")}>{c.e} <span>{c.n}</span></button>
                          ))}
                          <button type="button" className="cm-react-add" onClick={() => setPickFor(pickFor === m.id ? null : m.id)} title={cz ? sk("Reagovat") : "React"} aria-label={cz ? sk("Reagovat") : "React"}>{counts.length ? "＋" : "🙂＋"}</button>
                          {pickFor === m.id && (
                            <div className="cm-react-bar">
                              {QUICK.map((e) => <button key={e} type="button" onClick={() => react(m, e)}>{e}</button>)}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
          <form className="cm-send" onSubmit={send}>
            {emojiOpen && (
              <div className="cm-emoji-pop">
                {EMOJIS.map((e) => <button key={e} type="button" onClick={() => addEmoji(e)}>{e}</button>)}
              </div>
            )}
            <button type="button" className="mic-btn cm-emo-btn" onClick={() => setEmojiOpen((v) => !v)} title={cz ? sk("Smajlíky") : "Emoji"} aria-label={cz ? sk("Smajlíky") : "Emoji"}>😊</button>
            <input ref={inputRef} onFocus={() => setPickFor(null)} value={text} onChange={(e) => setText(e.target.value)} placeholder={cz ? sk("Napiš zprávu… ($TICKER = odkaz)") : "Write a message… ($TICKER = link)"} maxLength={1000} />
            <MicButton lang={lang} value={text} onChange={(v) => setText(v.slice(0, 1000))} />
            <button className="btn primary" type="submit" disabled={!text.trim()}>➤</button>
          </form>
        </>
      ) : (
        <div className="cm-pfs">
          {!shared.length && <p className="muted cm-empty">{cz ? sk("Zatím nikdo své portfolio nesdílí.") : "Nobody shares a portfolio yet."}</p>}
          {(() => {
            // newest buys of everyone who shares (last 30 days)
            const feed = shared.flatMap((p) => p.holdings.filter((h) => h.b && daysAgo(h.b) <= 30).map((h) => ({ ...h, p })))
              .sort((a, b) => b.b.localeCompare(a.b)).slice(0, 12);
            if (!feed.length) return null;
            return (
              <div className="cm-feed">
                <h3 className="card-title" style={{ margin: "0 0 6px" }}>🛒 {cz ? sk("Nejnovější nákupy") : "Latest buys"}</h3>
                <ul>
                  {feed.map((x, i) => {
                    const n = daysAgo(x.b);
                    return (
                      <li key={i} onClick={() => openTicker(x.t)}>
                        <Avatar avatar={parseAv(x.p.avatar)} fallback={(x.p.nickname || "?")[0]} size={30} />
                        <span className="cm-feed-txt"><b>{x.p.nickname}</b> {cz ? sk("koupil") : "bought"} <b className="cm-feed-t">{x.t}</b> <small>{x.n}</small></span>
                        <span className="cm-feed-when">{n <= 0 ? (cz ? sk("dnes") : "today") : n === 1 ? (cz ? sk("včera") : "yesterday") : cz ? sk`před ${n} dny` : `${n} days ago`}<small>{x.w.toLocaleString(cz ? sk("cs-CZ") : "en-US", { maximumFractionDigits: 1 })} % {cz ? sk("portf.") : "of pf"}</small></span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })()}
          {shared.map((p) => {
            const open = openPf === p.user_id;
            const max = Math.max(...p.holdings.map((h) => h.w), 1);
            return (
              <div key={p.user_id} className={`cm-pf ${open ? "open" : ""}`}>
                <button className="cm-pf-head" onClick={() => setOpenPf(open ? null : p.user_id)}>
                  <Avatar avatar={parseAv(p.avatar)} fallback={(p.nickname || "?")[0]} size={40} />
                  <div className="cm-pf-name">
                    <b>{p.nickname}{p.user_id === user.id ? (cz ? sk(" (ty)") : " (you)") : ""}</b>
                    <span>{p.holdings.slice(0, 4).map((h) => h.t).join(" · ")}{p.holdings.length > 4 ? ` +${p.holdings.length - 4}` : ""}</span>
                  </div>
                  {Number.isFinite(Number(p.perf_pct)) && p.perf_pct !== null && (
                    <div className="cm-perf">
                      <b className={Number(p.perf_pct) >= 0 ? "up" : "down"}>{pct(p.perf_pct)}</b>
                      <small>{cz ? sk("letos") : "YTD"}{p.spx_pct !== null && Number.isFinite(Number(p.spx_pct)) ? ` · S&P ${pct(p.spx_pct)}` : ""}</small>
                    </div>
                  )}
                  <span className="cm-chev">{open ? "▴" : "▾"}</span>
                </button>
                {open && (
                  <ul className="cm-hold">
                    {p.holdings.map((h) => (
                      <li key={h.t} onClick={() => openTicker(h.t)}>
                        <span className="cm-hold-t"><b>{h.t}{h.b && daysAgo(h.b) <= 30 && <em className="cm-new" title={cz ? sk`Naposledy koupeno ${h.b.split("-").reverse().join(". ")}` : `Last bought ${h.b}`}>🛒 {h.b.slice(8, 10).replace(/^0/, "")}. {h.b.slice(5, 7).replace(/^0/, "")}.</em>}</b><small>{h.n}</small></span>
                        <span className="cm-bar"><i style={{ width: `${(h.w / max) * 100}%` }} /></span>
                        <span className="cm-w">{h.w.toLocaleString(cz ? sk("cs-CZ") : "en-US", { maximumFractionDigits: 1 })} %</span>
                      </li>
                    ))}
                    {p.perf_pct !== null && p.spx_pct !== null && Number.isFinite(Number(p.perf_pct)) && Number.isFinite(Number(p.spx_pct)) && (() => {
                      const d = Number(p.perf_pct) - Number(p.spx_pct);
                      return <li className={`cm-vs ${d >= 0 ? "up" : "down"}`}>{cz ? sk`Letos (od 1. 1.): portfolio ${pct(p.perf_pct)}, S&P 500 ${pct(p.spx_pct)} → o ${Math.abs(d).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} p. b. ${d >= 0 ? sk("lépe 🏆") : sk("hůře")}` : `This year (since 1 Jan): portfolio ${pct(p.perf_pct)}, S&P 500 ${pct(p.spx_pct)} → ${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(1)} pp`}</li>;
                    })()}
                    <li className="cm-upd">{cz ? sk("Aktualizováno") : "Updated"} {timeLabel(p.updated_at, lang)}</li>
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
