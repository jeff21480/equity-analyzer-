import { useEffect, useState } from "react";
import AdminBiz from "./AdminBiz.jsx";
import { getSupabase } from "../lib/supabase.js";
import { fmtDate } from "../lib/format.js";
import { Avatar } from "./AvatarPicker.jsx";
import { brokerById } from "../brokers/index.js";
import { sk } from "../lib/tr.js";

// 🛡️ Administrator only (checked in the database by public.is_admin()):
// how many people use the app + messages sent to support.
// rough cost estimate per AI use (CZK) – only to see who uses the paid AI
const AI_COST = { analysis: 5, ask: 2, about: 2, deep: 25 };
const AI_NAME = { analysis: ["analýza", "analysis"], ask: ["dotaz", "question"], about: ["popis firmy", "company write-up"], deep: ["hloubková", "deep"] };
const aiTotal = (c) => Object.entries(c || {}).reduce((a, [k, n]) => a + (AI_COST[k] || 2) * (Number(n) || 0), 0);
const aiUses = (c) => Object.values(c || {}).reduce((a, n) => a + (Number(n) || 0), 0);
function aiSummary(c, cz) {
  return Object.entries(c || {}).filter(([, n]) => n > 0).map(([k, n]) => `${n}× ${(AI_NAME[k] || [k, k])[cz ? 0 : 1]}`).join(", ");
}

// remaining Anthropic credit (the administrator types the balance after a top-up, the server subtracts the spend)
function CreditBox({ cz, lang }) {
  const [d, setD] = useState(null); // null = loading, "error", object
  const [val, setVal] = useState("");
  const [saving, setSaving] = useState(false);
  async function call(body) {
    const sb = await getSupabase();
    const token = (await sb.auth.getSession())?.data?.session?.access_token;
    const r = await fetch("/api/push?action=credit", body ? { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) } : { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.error) throw new Error("x");
    return j;
  }
  useEffect(() => { call().then(setD).catch(() => setD("error")); }, []);
  async function save(e) {
    e.preventDefault();
    const usd = Number(String(val).replace(",", "."));
    if (!(usd >= 0)) return;
    setSaving(true);
    try { setD(await call({ usd })); setVal(""); } catch { setD("error"); } finally { setSaving(false); }
  }
  const usd = (v) => `$${Number(v).toLocaleString(cz ? sk("cs-CZ") : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const kc = (v) => `${Math.round(v * (d?.rate || 23)).toLocaleString(cz ? sk("cs-CZ") : "en-US")} Kč`;
  return (
    <div className="credit-box">
      <h3 className="card-title" style={{ margin: 0 }}>💳 {cz ? sk("Kredit na AI (Anthropic)") : "AI credit (Anthropic)"}</h3>
      {d === null && <p className="muted small">{cz ? sk("Načítám…") : "Loading…"}</p>}
      {d === "error" && <p className="small an-err">{cz ? sk("Stav kreditu se nepodařilo načíst.") : "Could not load the credit."}</p>}
      {d && d !== "error" && d.base && (
        <>
          <div className={`credit-left ${d.left < 5 ? "low" : ""}`}>{cz ? sk("Zbývá asi") : "About"} <b>{usd(Math.max(0, d.left))}</b> <span className="muted">(≈ {kc(Math.max(0, d.left))})</span>{cz ? "" : " left"}</div>
          {d.left < 5 && <p className="small an-err">⚠️ {cz ? sk("Kredit dochází – dobijte ho v konzoli Anthropic (Billing), jinak AI funkce přestanou fungovat.") : "Credit is running low – top up in the Anthropic console (Billing)."}</p>}
          <div className="muted tiny">
            {cz ? sk`Zadáno ${usd(d.base.usd)} dne ${fmtDate(d.base.at, lang)}, od té doby utraceno ${usd(d.spent)}.` : `Set to ${usd(d.base.usd)} on ${fmtDate(d.base.at, lang)}, spent since: ${usd(d.spent)}.`}{" "}
            {d.source === "anthropic"
              ? (cz ? sk("Útrata je skutečná podle Anthropic (údaje mají zpoždění až několik hodin).") : "Real spend from Anthropic (delayed up to a few hours).")
              : (cz ? sk("Útrata je jen odhad podle počtu analýz a dotazů. Pro přesná čísla přidejte ve Vercelu ANTHROPIC_ADMIN_KEY.") : "Spend is an estimate from the number of uses. Add ANTHROPIC_ADMIN_KEY in Vercel for exact numbers.")}
          </div>
          {d.error && <div className="muted tiny">{cz ? sk("Přesná útrata z Anthropic se nenačetla, ukazuji odhad.") : "Real spend could not be loaded, showing an estimate."}</div>}
        </>
      )}
      {d && d !== "error" && !d.base && <p className="small">{cz ? sk("Zadejte, kolik máte teď kreditu (najdete to v konzoli Anthropic v části Billing). Aplikace pak bude sama odečítat, co se utratí.") : "Type your current credit balance (Anthropic console → Billing); the app then subtracts what is spent."}</p>}
      <form className="credit-form" onSubmit={save}>
        <input inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} placeholder={cz ? sk("zůstatek v USD, např. 25") : "balance in USD, e.g. 25"} aria-label={cz ? sk("Zůstatek v USD") : "Balance in USD"} />
        <button className="btn small" disabled={saving || !String(val).trim()}>{saving ? "…" : (cz ? sk("Uložit zůstatek") : "Save balance")}</button>
      </form>
      <div className="muted tiny">{cz ? sk("Po každém dobití sem napište nový zůstatek.") : "After each top-up, enter the new balance here."}</div>
    </div>
  );
}

export default function AdminPanel({ lang, onClose, onOpenCount }) {
  const cz = lang !== "en";
  const [stats, setStats] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [showDone, setShowDone] = useState(false);
  const [err, setErr] = useState("");
  // list of registered users (click the tile) – from the server, administrator only
  const [people, setPeople] = useState(null);
  // "Aktivní právě teď / dnes / za 7 dní" → who it was (window in hours; null = closed)
  const [activeWin, setActiveWin] = useState(null);
  const [pfCount, setPfCount] = useState(null); // users with an uploaded portfolio (tile number)
  const [allUsers, setAllUsers] = useState(null); // for "👑 Premium a platby"
  const [mailCfg, setMailCfg] = useState(null); // ✉️ welcome e-mails: { key, from } (is RESEND set?)
  useEffect(() => { (async () => {
    try {
      const sb = await getSupabase();
      const token = (await sb.auth.getSession())?.data?.session?.access_token;
      const d = await fetch("/api/push?action=users", { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
      if (Array.isArray(d.users)) { setPfCount(d.users.filter((u) => u.positions > 0).length); setAllUsers(d.users); setMailCfg(d.mail || null); }
    } catch { /* tile shows "—" */ }
  })(); }, []);
  const [peopleErr, setPeopleErr] = useState("");
  const [usage, setUsage] = useState([]); // null = table missing (usage.sql not run yet)
  const [errs, setErrs] = useState([]); // null = table missing (SQL not run yet) // null = closed, "loading", "error", [] = list
  // allow / forbid the AI analyses for one person
  async function setAi(u, on) {
    setPeople((ps) => (Array.isArray(ps) ? ps.map((x) => (x.id === u.id ? { ...x, aiBusy: true } : x)) : ps));
    let ok = false;
    try {
      const sb = await getSupabase();
      const token = (await sb.auth.getSession())?.data?.session?.access_token;
      const r = await fetch("/api/push?action=ai-access", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ id: u.id, on }) });
      ok = r.ok;
    } catch { /* ignore */ }
    setPeople((ps) => (Array.isArray(ps) ? ps.map((x) => (x.id === u.id ? { ...x, aiBusy: false, ai: ok ? on : x.ai, aiErr: !ok } : x)) : ps));
  }

  // paid deep analysis: add / remove credits (1 credit = 1 deep analysis)
  async function addDeep(u, add) {
    setPeople((ps) => (Array.isArray(ps) ? ps.map((x) => (x.id === u.id ? { ...x, deepBusy: true } : x)) : ps));
    let deep = null;
    try {
      const sb = await getSupabase();
      const token = (await sb.auth.getSession())?.data?.session?.access_token;
      const r = await fetch("/api/push?action=deep-credits", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ id: u.id, add }) });
      const d = await r.json().catch(() => null);
      if (r.ok && typeof d?.deep === "number") deep = d.deep;
    } catch { /* ignore */ }
    setPeople((ps) => (Array.isArray(ps) ? ps.map((x) => (x.id === u.id ? { ...x, deepBusy: false, deep: deep ?? x.deep, aiErr: deep == null } : x)) : ps));
  }

  // 👑 Premium: add / remove months (e.g. a gift, or a payment that did not match automatically)
  async function addPremium(u, months) {
    setPeople((ps) => (Array.isArray(ps) ? ps.map((x) => (x.id === u.id ? { ...x, premBusy: true } : x)) : ps));
    let res;
    try {
      const sb = await getSupabase();
      const token = (await sb.auth.getSession())?.data?.session?.access_token;
      const r = await fetch("/api/push?action=premium", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ id: u.id, months }) });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.ok) res = { premiumUntil: d.premiumUntil || null };
    } catch { /* ignore */ }
    setPeople((ps) => (Array.isArray(ps) ? ps.map((x) => (x.id === u.id ? { ...x, premBusy: false, ...(res || {}), aiErr: !res } : x)) : ps));
  }

  async function togglePeople() {
    if (activeWin && Array.isArray(people)) { setActiveWin(null); return; } // from "who was active" to the full list
    setActiveWin(null);
    if (people && people !== "error") { setPeople(null); return; }
    await loadPeople();
  }
  async function showActive(h) {
    if (activeWin === h) { setActiveWin(null); return; }
    setActiveWin(h);
    if (!Array.isArray(people)) await loadPeople(true);
  }
  async function loadPeople(quiet = false) {
    if (!quiet) setPeople("loading");
    try {
      const sb = await getSupabase();
      const token = (await sb.auth.getSession())?.data?.session?.access_token;
      const r = await fetch("/api/push?action=users", { headers: { Authorization: `Bearer ${token}` } });
      const d = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
      if (Array.isArray(d.users)) { setPeople(d.users); setPeopleErr(""); }
      else { setPeople("error"); setPeopleErr(`${r.status} ${d.error || ""} ${d.detail || ""}`.trim()); }
    } catch (e) { setPeople("error"); setPeopleErr(String(e?.message || e)); }
  }

  async function load() {
    try {
      const sb = await getSupabase();
      const since = new Date(Date.now() - 14 * 864e5).toISOString();
      const [s, m, e, u] = await Promise.all([
        sb.rpc("admin_stats"),
        sb.from("support_messages").select("*").order("created_at", { ascending: false }).limit(200),
        sb.from("app_errors").select("id,created_at,user_id,kind,message,place,url,ua").gt("created_at", since).order("created_at", { ascending: false }).limit(300),
        sb.from("app_usage").select("day,name,uid").gte("day", new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10)).limit(10000),
      ]);
      setUsage(u.error ? null : u.data || []);
      setErrs(e.error ? null : e.data || []);
      if (s.error) throw s.error;
      setStats(s.data);
      setMsgs(m.data || []);
      onOpenCount?.((m.data || []).filter((x) => !x.done).length);
    } catch {
      setErr(cz ? sk("Statistiky se nepodařilo načíst.") : "Could not load statistics.");
    }
  }
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function clearErrors() {
    if (!errs?.length || !window.confirm(cz ? sk("Smazat všechny zobrazené chyby?") : "Delete all listed errors?")) return;
    const sb = await getSupabase();
    await sb.from("app_errors").delete().in("id", errs.map((x) => x.id));
    load();
  }

  async function setDone(id, done) {
    const sb = await getSupabase();
    await sb.from("support_messages").update({ done }).eq("id", id);
    load();
  }
  async function remove(id) {
    if (!window.confirm(cz ? sk("Smazat zprávu?") : "Delete this message?")) return;
    const sb = await getSupabase();
    await sb.from("support_messages").delete().eq("id", id);
    load();
  }

  const tiles = stats ? [
    [cz ? sk("Registrovaní uživatelé") : "Registered users", stats.users],
    [cz ? sk("Aktivní právě teď") : "Active right now", stats.now, cz ? sk("posledních 15 min") : "last 15 min", 0.25],
    [cz ? sk("Aktivní dnes") : "Active today", stats.active1, cz ? sk("posledních 24 h") : "last 24 h", 24],
    [cz ? sk("Aktivní za 7 dní") : "Active in 7 days", stats.active7, null, 168],
    [cz ? sk("Noví za 7 dní") : "New in 7 days", stats.new7],
    [cz ? sk("S nahraným portfoliem") : "With a portfolio", Array.isArray(people) ? people.filter((u) => u.positions > 0).length : pfCount, null, "pf"],
  ] : [];
  const list = msgs.filter((m) => showDone || !m.done);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card admin-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2 style={{ fontSize: 18 }}>🛡️ {cz ? sk("Správa aplikace") : "Admin"}</h2>
          <button className="wl-x" onClick={onClose} aria-label="×">×</button>
        </div>
        {err && <div className="hint-box">{err}</div>}
        {!stats && !err && <p className="muted">{cz ? sk("Načítám…") : "Loading…"}</p>}
        {stats && (
          <div className="admin-tiles">
            {tiles.map(([l, v, sub, win], i) => i === 0 ? (
              <button key={l} className={`admin-tile admin-tile-btn ${people && people !== "error" && !activeWin ? "on" : ""}`} onClick={togglePeople} aria-expanded={Boolean(people && people !== "error" && !activeWin)}>
                <div className="muted tiny">{l}</div>
                <div className="admin-num">{v ?? "—"}</div>
                <div className="muted tiny">{people && people !== "error" && !activeWin ? (cz ? sk("▲ skrýt seznam") : "▲ hide list") : (cz ? sk("▼ zobrazit seznam") : "▼ show list")}</div>
              </button>
            ) : win ? (
              <button key={l} className={`admin-tile admin-tile-btn ${activeWin === win ? "on" : ""}`} onClick={() => showActive(win)} aria-expanded={activeWin === win}>
                <div className="muted tiny">{l}</div>
                <div className="admin-num">{v ?? "—"}</div>
                <div className="muted tiny">{sub ? `${sub} · ` : ""}{activeWin === win ? (cz ? sk("▲ skrýt") : "▲ hide") : (cz ? sk("▼ kdo") : "▼ who")}</div>
              </button>
            ) : (
              <div key={l} className="admin-tile">
                <div className="muted tiny">{l}</div>
                <div className="admin-num">{v ?? "—"}</div>
                {sub && <div className="muted tiny">{sub}</div>}
              </div>
            ))}
          </div>
        )}
        <AdminBiz users={allUsers} lang={lang} mail={mailCfg} />
        {activeWin && !Array.isArray(people) && people !== "error" && <p className="muted small">{cz ? sk("Načítám uživatele…") : "Loading users…"}</p>}
        {activeWin === "pf" && Array.isArray(people) && (() => {
          const withPf = people.filter((u) => u.positions > 0).sort((a, b) => b.positions - a.positions);
          const without = people.filter((u) => !(u.positions > 0));
          const bk = (u) => (u.brokers || []).map((b) => (b === "manual" ? (cz ? sk("ručně") : "manual") : brokerById(b)?.name || b)).join(", ");
          return (
            <div className="admin-users admin-active">
              <div className="muted tiny">{cz ? sk`Nahrané portfolio: ${withPf.length} z ${people.length}` : `With a portfolio: ${withPf.length} of ${people.length}`}</div>
              {!withPf.length ? <p className="muted small">{cz ? sk("Zatím nikdo.") : "Nobody yet."}</p> : (
                <ul>{withPf.map((u) => (
                  <li key={u.id || u.email}><b>{u.email}</b> <span className="muted tiny">· 📊 {bk(u)} · {cz ? sk`${u.positions} pozic` : `${u.positions} positions`}</span></li>
                ))}</ul>
              )}
              {without.length > 0 && <div className="muted tiny" style={{ marginTop: 8 }}>{cz ? sk("Bez portfolia:") : "No portfolio:"} {without.map((u) => u.email).join(", ")}</div>}
            </div>
          );
        })()}
        {activeWin && activeWin !== "pf" && Array.isArray(people) && (() => {
          const last = (u) => [u.lastSync, u.lastSignIn].filter(Boolean).sort().pop() || null;
          const from = Date.now() - activeWin * 3_600_000;
          const act = people.filter((u) => last(u) && new Date(last(u)).getTime() > from).sort((a, b) => String(last(b)).localeCompare(String(last(a))));
          const when = (iso) => { const d = new Date(iso); const today = d.toDateString() === new Date().toDateString();
            return (today ? (cz ? sk("dnes") : "today") : d.toLocaleDateString(cz ? sk("cs-CZ") : "en-GB", { weekday: "short", day: "numeric", month: "numeric" })) + " " + d.toLocaleTimeString(cz ? sk("cs-CZ") : "en-GB", { hour: "2-digit", minute: "2-digit" }); };
          return (
            <div className="admin-users admin-active">
              <div className="muted tiny">{cz ? sk`Aktivní: ${act.length} · podle poslední aktivity` : `Active: ${act.length} · by last activity`}</div>
              {!act.length ? <p className="muted small">{cz ? sk("Nikdo.") : "Nobody."}</p> : (
                <ul>{act.map((u) => (
                  <li key={u.id || u.email}><b>{u.email}</b> <span className="muted tiny">· {when(last(u))}{u.positions ? (cz ? sk` · ${u.positions} pozic` : ` · ${u.positions} positions`) : ""}</span></li>
                ))}</ul>
              )}
            </div>
          );
        })()}
        {people === "loading" && !activeWin && <p className="muted small">{cz ? sk("Načítám uživatele…") : "Loading users…"}</p>}
        {people === "error" && <div className="hint-box">{cz ? sk("Seznam uživatelů se nepodařilo načíst.") : "Could not load users."}{peopleErr && <div className="tiny" style={{ marginTop: 4, opacity: .8 }}>{cz ? sk("Důvod") : "Reason"}: {peopleErr}</div>}</div>}
        {Array.isArray(people) && !activeWin && (
          <div className="admin-users">
            <div className="muted tiny">{cz ? sk`${people.length} uživatelů · nejnovější nahoře` : `${people.length} users · newest first`}</div>
            {people.some((u) => aiUses(u.aiCount) > 0) && (
              <div className="au-ai-sum">
                <b>🤖 {cz ? sk("Kdo čerpal AI") : "AI usage"}</b> <span className="muted tiny">({cz ? sk("odhad nákladů") : "estimated cost"} ≈ {people.reduce((a, u) => a + aiTotal(u.aiCount), 0)} Kč)</span>
                <ul>
                  {[...people].filter((u) => aiUses(u.aiCount) > 0).sort((a, b) => aiTotal(b.aiCount) - aiTotal(a.aiCount)).map((u) => (
                    <li key={u.id || u.email} className="small"><b>{u.email}</b> – {aiSummary(u.aiCount, cz)} <span className="muted">(≈ {aiTotal(u.aiCount)} Kč)</span></li>
                  ))}
                </ul>
              </div>
            )}
            <ul>
              {people.map((u, i) => (
                <li key={i}>
                  <div className="au-mail"><b>{u.email}</b>{!u.confirmed && <span className="au-tag">{cz ? sk("nepotvrzený e-mail") : "unconfirmed"}</span>}</div>
                  <div className="muted tiny">
                    {cz ? sk("registrace") : "joined"} {fmtDate(u.created, lang)} · {cz ? sk("naposledy") : "last seen"} {fmtDate(u.lastSync > (u.lastSignIn || "") ? u.lastSync : u.lastSignIn, lang)}
                  </div>
                  {(u.invitedBy || u.invited > 0) && <div className="tiny au-ref">{u.invitedBy && <>🎁 {cz ? sk("přišel na pozvánku od") : "invited by"} <b>{u.invitedBy}</b></>}{u.invitedBy && u.invited > 0 && " · "}{u.invited > 0 && <>👥 {cz ? sk`pozval ${u.invited}×` : `invited ${u.invited}`}</>}</div>}
                  {u.id && (
                    <button className={`btn small secondary au-ai ${u.ai ? "on" : ""}`} disabled={u.aiBusy} onClick={() => setAi(u, !u.ai)}>
                      {u.aiBusy ? "…" : u.ai ? (cz ? sk("🔓 AI analýzy povoleny – zakázat") : "🔓 AI allowed – revoke") : (cz ? sk("🔒 Povolit AI analýzy") : "🔒 Allow AI analyses")}
                    </button>
                  )}
                  {u.id && (() => {
                    const max = 5 + 5 * (u.invited || 0);
                    const left = Math.max(0, max - (u.dcfSaved || 0));
                    return (
                      <div className="au-line tiny">
                        <span className={`au-st ${u.ai ? "ok" : left === 0 ? "no" : left <= 2 ? "low" : "ok"}`}>{u.ai ? "✅" : left === 0 ? "🔒" : left <= 2 ? "⚠️" : "✅"}</span>
                        🧮 <b>{cz ? sk("Odhady férové ceny:") : "Fair-value estimates:"}</b>{" "}
                        {u.ai
                          ? (cz ? sk`uloženo ${u.dcfSaved || 0} · bez omezení (má povolené AI analýzy)` : `${u.dcfSaved || 0} saved · unlimited (AI allowed)`)
                          : (cz ? sk`uloženo ${u.dcfSaved || 0} z ${max}, zbývá ${left}` : `${u.dcfSaved || 0} of ${max} saved, ${left} left`)}
                        {!u.ai && u.invited > 0 && <span className="muted"> {cz ? sk`(5 zdarma + ${5 * u.invited} za ${u.invited} ${u.invited === 1 ? sk("pozvaného") : sk("pozvané")})` : `(5 free + ${5 * u.invited} for invites)`}</span>}
                      </div>
                    );
                  })()}
                  {u.id && (
                    <div className="au-line tiny">
                      <span className={`au-st ${u.ai ? "ok" : u.trialUsed ? "no" : "gift"}`}>{u.ai ? "✅" : u.trialUsed ? "🔒" : "🎁"}</span>
                      🔬 <b>{cz ? sk("Běžná AI analýza:") : "Normal AI analysis:"}</b>{" "}
                      {u.ai
                        ? (cz ? sk("povolena, bez omezení") : "allowed, unlimited")
                        : u.trialUsed
                          ? (cz ? sk("zkušební analýzu zdarma už využil, další jen po povolení") : "free trial used, more only if you allow it")
                          : (cz ? sk("zbývá 1 zkušební analýza zdarma") : "1 free trial analysis left")}
                      {(u.aiCount?.analysis || 0) > 0 && <span className="muted"> · {cz ? sk`celkem použil ${u.aiCount.analysis}×` : `used ${u.aiCount.analysis}×`}</span>}
                    </div>
                  )}
                  {u.id && (
                    <div className="au-deep tiny">
                      <span><span className={`au-st ${u.deep > 0 ? "ok" : "no"}`}>{u.deep > 0 ? "✅" : "🔒"}</span>📑 <b>{cz ? sk("Hloubkové analýzy (placené):") : "Deep analyses (paid):"}</b> {cz ? sk("může spustit ještě") : "left"} <b>{u.deep || 0}×</b></span>
                      <button className="btn small secondary" disabled={u.deepBusy} onClick={() => addDeep(u, 1)}>➕ {cz ? sk("Přidat 1") : "Add 1"}</button>
                      <button className="btn small secondary" disabled={u.deepBusy || !u.deep} onClick={() => addDeep(u, -1)}>➖ {cz ? sk("Ubrat 1") : "Remove 1"}</button>
                      {u.code && <div className="muted au-code">{cz ? sk("Kód ve zprávě k platbě:") : "Payment message code:"} EA {u.code}</div>}
                    </div>
                  )}
                  {u.id && (
                    <div className="au-deep tiny">
                      <span><span className={`au-st ${u.premiumUntil ? "ok" : "no"}`}>{u.premiumUntil ? "✅" : "—"}</span>👑 <b>Premium:</b> {u.premiumUntil ? <>{cz ? sk("do") : "until"} <b>{new Date(u.premiumUntil + "T12:00:00Z").toLocaleDateString(cz ? sk("cs-CZ") : "en-GB")}</b></> : (cz ? sk("nemá") : "none")}</span>
                      <button className="btn small secondary" disabled={u.premBusy} onClick={() => addPremium(u, 1)}>➕ {cz ? sk("1 měsíc") : "1 month"}</button>
                      <button className="btn small secondary" disabled={u.premBusy} onClick={() => addPremium(u, 12)}>➕ {cz ? sk("1 rok") : "1 year"}</button>
                      <button className="btn small secondary" disabled={u.premBusy || !u.premiumUntil} onClick={() => addPremium(u, -1)}>➖ {cz ? sk("1 měsíc") : "1 month"}</button>
                      {u.code && <div className="muted au-code">{cz ? sk("Kód ve zprávě k platbě:") : "Payment message code:"} EAP {u.code}</div>}
                    </div>
                  )}
                  {aiUses(u.aiCount) > 0 ? (
                    <details className="au-ai-log tiny">
                      <summary>🤖 AI: {aiSummary(u.aiCount, cz)} (≈ {aiTotal(u.aiCount)} Kč)</summary>
                      <ul>{(u.aiLog || []).map((x, j) => <li key={j}>{fmtDate(x.t, lang)} · {(AI_NAME[x.k] || [x.k, x.k])[cz ? 0 : 1]}{x.s && x.s !== "-" ? ` · ${x.s}` : ""}</li>)}</ul>
                    </details>
                  ) : u.id && <div className="tiny muted">🤖 {cz ? sk("AI zatím nepoužil") : "No AI use yet"}{u.ai || u.trialUsed ? "" : (cz ? sk(" · může si zdarma vyzkoušet 1 analýzu") : " · free trial available")}</div>}
                  {u.aiErr && <span className="tiny an-err"> {cz ? sk("Nepodařilo se uložit.") : "Could not save."}</span>}
                  <div className="tiny au-brokers">{u.brokers.length ? `📊 ${u.brokers.map((b) => (b === "manual" ? (cz ? sk("ručně") : "manual") : brokerById(b)?.name || b)).join(", ")} · ${u.positions} ${cz ? sk("pozic") : "positions"}` : <span className="muted">{cz ? sk("zatím bez výpisu") : "no statement yet"}</span>}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
        <CreditBox cz={cz} lang={lang} />
        <div className="section-head" style={{ marginTop: 16 }}>
          <h3 className="card-title" style={{ margin: 0 }}>📊 {cz ? sk("Co lidé používají") : "What people use"} <span className="muted small">({cz ? sk("posledních 7 dní, bez vás") : "last 7 days, without you"})</span></h3>
        </div>
        {usage === null ? <p className="muted small">{cz ? sk("Statistika ještě není zapnutá – spusťte v Supabase skript supabase/usage.sql.") : "Usage stats are not set up yet (run supabase/usage.sql)."}</p>
          : !usage.length ? <p className="muted">{cz ? sk("Zatím žádná data – sbírají se od teď.") : "No data yet."}</p> : (() => {
            const TAB = { home: "Watchlist", heat: cz ? sk("Mapa trhu") : "Market map", crypto: cz ? sk("Krypto") : "Crypto", dashboard: cz ? sk("Moje portfolio") : "My portfolio", trades: cz ? sk("Obchody") : "Trades", community: cz ? sk("Komunita") : "Community", smart: cz ? sk("Chytré peníze") : "Smart money", news: cz ? sk("Novinky") : "News", dcf: cz ? sk("Odhad hodnoty") : "Fair value", calc: cz ? sk("Kalkulačka") : "Calculator", about: cz ? sk("O aplikaci") : "About" };
            const label = (n) => n.startsWith("tab:") ? `📑 ${TAB[n.slice(4)] || n.slice(4)}` : n === "detail" ? `🔎 ${cz ? sk("Detail akcie") : "Stock detail"}` : n === "invite" ? `🎁 ${cz ? sk("Pozvat kamaráda") : "Invite"}` : n === "pwa-install" ? `📲 ${cz ? sk("Přidáno na plochu") : "Installed"}` : n.startsWith("import:") ? `📄 ${cz ? sk("Nahrán výpis") : "Statement"} ${brokerById(n.slice(7))?.name || n.slice(7)}` : n;
            const people = new Map();
            const all = new Set(), logged = new Set();
            for (const r of usage) { if (!people.has(r.name)) people.set(r.name, new Set()); people.get(r.name).add(r.uid); all.add(r.uid); if (r.uid.startsWith("u:")) logged.add(r.uid); }
            const rows = [...people.entries()].map(([n, set]) => [n, set.size]).sort((a, b) => b[1] - a[1]);
            const max = rows[0]?.[1] || 1;
            return (
              <div className="admin-usage">
                <div className="muted tiny">{cz ? sk`${all.size} lidí celkem · ${logged.size} přihlášených · ${all.size - logged.size} hostů` : `${all.size} people · ${logged.size} signed in`}</div>
                <ul>{rows.map(([n, c]) => (
                  <li key={n}><span className="au-name">{label(n)}</span><span className="au-bar"><i style={{ width: `${(c / max) * 100}%` }} /></span><b>{c}</b></li>
                ))}</ul>
                <div className="muted tiny">{cz ? sk("Číslo = kolik různých lidí danou část otevřelo (každý se počítá jednou za den a část).") : "Number = different people who opened it."}</div>
              </div>
            );
          })()}
        <div className="section-head" style={{ marginTop: 16 }}>
          <h3 className="card-title" style={{ margin: 0 }}>⚠️ {cz ? sk("Chyby v aplikaci") : "App errors"} <span className="muted small">({cz ? sk("posledních 14 dní") : "last 14 days"})</span></h3>
          {errs?.length > 0 && <button className="link-btn danger" onClick={clearErrors}>{cz ? sk("Smazat vše") : "Clear all"}</button>}
        </div>
        {errs === null ? <p className="muted small">{cz ? sk("Hlášení chyb ještě není zapnuté – spusťte v Supabase skript supabase/admin-notify.sql.") : "Error reports are not set up yet (run supabase/admin-notify.sql)."}</p>
          : !errs.length ? <p className="muted">✅ {cz ? sk("Žádné chyby.") : "No errors."}</p> : (
          <ul className="admin-errs">
            {(() => {
              const g = new Map();
              for (const x of errs) {
                const k = `${x.kind}|${x.message}`;
                const cur = g.get(k) || { ...x, n: 0, users: new Set(), last: x.created_at };
                cur.n++; if (x.user_id) cur.users.add(x.user_id); if (x.created_at > cur.last) cur.last = x.created_at;
                g.set(k, cur);
              }
              const KIND = { import: cz ? sk("nahrání výpisu") : "statement import", ui: cz ? sk("obrazovka") : "screen", js: "script", promise: "script" };
              return [...g.values()].sort((a, b) => String(b.last).localeCompare(String(a.last))).map((x) => (
                <li key={x.id}>
                  <div><span className={`ae-kind ae-${x.kind}`}>{KIND[x.kind] || x.kind}</span> <b>{x.message}</b></div>
                  <div className="muted tiny">
                    {x.n}× · {x.users.size} {cz ? (x.users.size === 1 ? sk("uživatel") : x.users.size >= 2 && x.users.size <= 4 ? sk("uživatelé") : sk("uživatelů")) : "users"} · {cz ? sk("naposledy") : "last"} {fmtDate(x.last, lang)} {new Date(x.last).toLocaleTimeString(cz ? sk("cs-CZ") : "en-US", { hour: "2-digit", minute: "2-digit" })}
                    {x.place ? ` · ${x.place}` : ""}{/Mobi|Android|iPhone/i.test(x.ua || "") ? " · 📱" : " · 💻"}
                  </div>
                </li>
              ));
            })()}
          </ul>
        )}
        <div className="section-head" style={{ marginTop: 16 }}>
          <h3 className="card-title" style={{ margin: 0 }}>💬 {cz ? sk("Zprávy od uživatelů") : "Messages"} {stats ? `(${stats.openMsgs} ${cz ? sk("nevyřízených") : "open"})` : ""}</h3>
          <label className="check"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> {cz ? sk("i vyřízené") : "show done"}</label>
        </div>
        {!list.length ? <p className="muted">{cz ? sk("Žádné zprávy.") : "No messages."}</p> : (
          <ul className="admin-msgs">
            {list.map((m) => (
              <li key={m.id} className={`admin-msg ${m.done ? "done" : ""}`}>
                <Avatar avatar={(() => { try { return m.avatar ? JSON.parse(m.avatar) : null; } catch { return null; } })()} fallback={(m.reply_to || "?")[0].toUpperCase()} size={36} />
                <div className="admin-msg-body">
                <div className="muted tiny">{fmtDate(m.created_at, lang)} · {new Date(m.created_at).toLocaleTimeString(cz ? sk("cs-CZ") : "en-US", { hour: "2-digit", minute: "2-digit" })}{m.reply_to ? <> · <a href={`mailto:${m.reply_to}`}>{m.reply_to}</a></> : (cz ? sk(" · bez e-mailu") : " · no e-mail")}</div>
                <div className="admin-msg-text">{m.message}</div>
                <div className="admin-msg-acts">
                  <button className="link-btn" onClick={() => setDone(m.id, !m.done)}>{m.done ? (cz ? sk("Vrátit mezi nevyřízené") : "Reopen") : (cz ? sk("✓ Vyřízeno") : "✓ Done")}</button>
                  <button className="link-btn danger" onClick={() => remove(m.id)}>{cz ? sk("Smazat") : "Delete"}</button>
                </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
