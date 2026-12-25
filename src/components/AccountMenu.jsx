import { useEffect, useRef, useState } from "react";
import { getSupabase } from "../lib/supabase.js";
import AvatarPicker, { Avatar } from "./AvatarPicker.jsx";
import { pushState, enablePush, disablePush, testPush, isIos, isStandalone } from "../lib/push.js";
import { sk } from "../lib/tr.js";

// Header button: "Přihlásit" or the signed-in user's menu.
export default function AccountMenu({ onTour, user, syncState, onLogin, onSignedOut, toast, t, avatar, setAvatar, lang, onInvite, onFeedback, onPremium, weeklyEmail, setWeeklyEmail, morningOn, setMorningOn, chatOn, setChatOn, onBackup, onRestore, onAbout, dcfLeft, onAnalyses, accessInfo, isAdmin }) {
  const A = t.auth;
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const [push, setPush] = useState("off"); // off | on | denied | unsupported | busy
  useEffect(() => { if (open) pushState().then(setPush).catch(() => setPush("unsupported")); }, [open]);
  // credits for the AI stock research: what the app loaded at sign-in, refreshed when the menu opens
  const [fresh, setFresh] = useState(null);
  const [credErr, setCredErr] = useState(false);
  const [tryN, setTryN] = useState(0);
  const cred = fresh || accessInfo || (isAdmin ? { admin: true, deep: -1, allowed: true } : null);
  useEffect(() => {
    if (!open || !user) return undefined;
    let live = true;
    setCredErr(false);
    const timer = setTimeout(() => { if (live) setCredErr(true); }, 10000);
    (async () => {
      try {
        const sb = await getSupabase();
        const token = sb ? (await sb.auth.getSession())?.data?.session?.access_token : null;
        if (!token) { if (live) setCredErr(true); return; }
        const r = await fetch("/api/stats?access=1&symbol=-", { headers: { Authorization: `Bearer ${token}` } });
        const d = await r.json().catch(() => null);
        if (!live) return;
        if (d && !d.error) { setFresh(d); clearTimeout(timer); setCredErr(false); } else setCredErr(true);
      } catch { if (live) setCredErr(true); }
    })();
    return () => { live = false; clearTimeout(timer); };
  }, [open, user?.id, tryN]); // eslint-disable-line react-hooks/exhaustive-deps
  const cz = lang !== "en";
  async function togglePush() {
    if (isIos() && !isStandalone()) { toast(cz ? sk("Na iPhonu nejdřív přidejte aplikaci na plochu (Sdílet → Přidat na plochu) a otevřete ji z ikony.") : "On iPhone, first add the app to the Home Screen and open it from the icon."); return; }
    const prev = push;
    setPush("busy");
    try {
      if (prev === "on") { await disablePush(); setPush("off"); toast(cz ? sk("Upozornění vypnuta") : "Notifications off"); }
      else { await enablePush(user); setPush("on"); toast(cz ? sk("Upozornění zapnuta 🔔") : "Notifications on 🔔"); }
    } catch (e) {
      const m = String(e.message);
      setPush(m === "denied" ? "denied" : prev);
      toast(m === "denied" ? (cz ? sk("Upozornění jsou v prohlížeči zakázaná – povolte je v nastavení prohlížeče u této stránky.") : "Notifications are blocked in the browser settings.")
        : m === "not_configured" || m === "no_table" ? (cz ? sk("Upozornění ještě nejsou na serveru nastavená (správce aplikace).") : "Notifications are not set up on the server yet.")
        : m === "unsupported" ? (cz ? sk("Tento prohlížeč upozornění neumí.") : "This browser does not support notifications.")
        : (cz ? sk("Upozornění se nepodařilo zapnout. Zkuste to znovu.") : "Could not turn notifications on."));
    }
  }
  const ref = useRef(null);

  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  if (!user) {
    return <button className="btn small" onClick={onLogin}>{A.signin}</button>;
  }

  async function signOut(clearLocal) {
    const sb = await getSupabase();
    await sb.auth.signOut();
    setOpen(false);
    onSignedOut(clearLocal);
  }

  async function deleteAccount() {
    if (!window.confirm(A.deleteConfirm)) return;
    try {
      const sb = await getSupabase();
      const { data } = await sb.auth.getSession();
      const res = await fetch("/api/delete-account", { method: "POST", headers: { Authorization: `Bearer ${data.session?.access_token}` } });
      if (!res.ok) throw new Error(String(res.status));
      await sb.auth.signOut();
      setOpen(false);
      onSignedOut(true);
      toast(A.deleted);
    } catch {
      toast(A.deleteFailed);
    }
  }

  const syncLabel = { syncing: A.syncing, saved: A.synced, error: A.syncError }[syncState] || "";

  return (
    <div className="account" ref={ref}>
      <button className={`btn secondary small account-btn sync-${syncState}`} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
        <Avatar avatar={avatar} fallback={user.email[0].toUpperCase()} size={22} /> <span className="acc-dot" /> <span className="acc-name">{user.email.split("@")[0]}</span>
      </button>
      {open && (
        <div className="account-pop card">
          <div className="muted tiny">{A.signedInAs}</div>
          <div className="strong" style={{ wordBreak: "break-all" }}>{user.email}</div>
          {syncLabel && <div className={`small sync-txt sync-${syncState}`} style={{ marginTop: 6 }}>{syncLabel}</div>}
          <div className="acc-credits">
            <div className="acc-cr-h">🎟️ {cz ? sk("Moje kredity") : "My credits"}</div>
            <button type="button" className="acc-cr-row" onClick={() => { setOpen(false); onAnalyses?.(); }} title={cz ? sk("Otevřít Analýzy") : "Open Analyses"}>
              <span>📑 {cz ? sk("Hloubková analýza akcie") : "Deep stock analysis"} <span className="muted">›</span></span>
              <b className={cred && !(cred.admin || cred.deep < 0 || cred.deep > 0) ? "down" : "up"}>{!cred ? (credErr ? "?" : "…") : cred.admin || cred.deep < 0 ? (cz ? sk("bez omezení") : "unlimited") : cred.deep > 0 ? (cz ? (cred.deep === 1 ? sk("1 kredit") : cred.deep <= 4 ? sk`${cred.deep} kredity` : sk`${cred.deep} kreditů`) : `${cred.deep} credit${cred.deep > 1 ? "s" : ""}`) : (cz ? sk("0 – dokoupit") : "0 – buy more")}</b>
            </button>
            <button type="button" className="acc-cr-row" onClick={() => { setOpen(false); onAnalyses?.(); }} title={cz ? sk("Otevřít Analýzy") : "Open Analyses"}>
              <span>🔬 {cz ? sk("Běžná analýza akcie") : "Quick stock analysis"} <span className="muted">›</span></span>
              <b className={cred && !(cred.admin || cred.allowed || cred.trial) ? "down" : "up"}>{!cred ? (credErr ? "?" : "…") : cred.admin || cred.allowed ? (cz ? sk("k dispozici") : "available") : cred.trial ? (cz ? sk("1 zdarma na vyzkoušení") : "1 free trial") : (cz ? sk("vyčerpáno") : "used up")}</b>
            </button>
            {!cred && credErr && <button type="button" className="link-btn small" onClick={(e) => { e.stopPropagation(); setTryN((n) => n + 1); }}>{cz ? sk("Kredity se nepodařilo načíst – zkusit znovu") : "Could not load credits – try again"}</button>}
            {dcfLeft !== undefined && (
              <div className="acc-cr-row">
                <span>🧮 {cz ? sk("Výpočty férové ceny") : "Fair-value estimates"}</span>
                <b className={dcfLeft === 0 ? "down" : "up"}>{dcfLeft === null ? (cz ? sk("bez omezení") : "unlimited") : cz ? sk`zbývá ${dcfLeft}` : `${dcfLeft} left`}</b>
              </div>
            )}
          </div>
          {onPremium && <button className="btn small secondary invite-acc-btn" onClick={() => { setOpen(false); onPremium(); }}>👑 Premium <span className="muted tiny">{cz ? sk("· teď zdarma") : "· free now"}</span></button>}
          {onFeedback && <button className="btn small secondary invite-acc-btn" onClick={() => { setOpen(false); onFeedback(); }}>💡 {cz ? sk("Co se mi líbí / nelíbí") : "Give feedback"}</button>}
          {onTour && <button className="btn small secondary invite-acc-btn" onClick={() => { setOpen(false); onTour(); }}>🧭 {cz ? sk("Prohlídka aplikace") : "App tour"}</button>}
          {onAbout && <button className="btn small secondary invite-acc-btn" onClick={() => { setOpen(false); onAbout(); }}>ℹ️ {cz ? sk("O aplikaci") : "About the app"}</button>}
          {onInvite && <button className="btn small invite-acc-btn" onClick={() => { setOpen(false); onInvite(); }}>🎁 {cz ? sk("Pozvat kamaráda") : "Invite a friend"}</button>}
          {onBackup && (
            <div className="backup-row">
              <button className="btn secondary small" onClick={() => { setOpen(false); onBackup(); }} title={cz ? sk("Stáhne soubor se všemi vašimi daty – portfoliem, obchody, watchlistem a poznámkami") : "Downloads a file with all your data"}>💾 {cz ? sk("Stáhnout zálohu") : "Download backup"}</button>
              <label className="btn secondary small" title={cz ? sk("Data ze zálohy se přidají k současným – nic se nesmaže") : "Data from the backup is added to what you have – nothing is deleted"}>
                📂 {cz ? sk("Obnovit ze zálohy") : "Restore backup"}
                <input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { setOpen(false); onRestore(f); } }} />
              </label>
            </div>
          )}
          <button className="link-btn" style={{ marginTop: 8, padding: 0, display: "block" }} onClick={() => { setOpen(false); setPicker(true); }}>🖼️ {lang === "en" ? "Change icon" : sk("Změnit ikonu")}</button>
          {setWeeklyEmail && (
            <label className="check weekly-mail">
              <input type="checkbox" checked={!!weeklyEmail} onChange={(e) => { setWeeklyEmail(e.target.checked); toast(e.target.checked ? (cz ? sk("📧 Každou neděli vám přijde přehled portfolia e-mailem.") : "📧 You'll get a weekly summary every Sunday.") : (cz ? sk("Týdenní e-mail vypnut.") : "Weekly e-mail off.")); }} />
              <span>📧 {cz ? sk("Týdenní přehled e-mailem") : "Weekly e-mail summary"}<span className="muted tiny" style={{ display: "block" }}>{cz ? sk("v neděli: výsledek za týden, srovnání s S&P 500, nejlepší a nejhorší akcie a výsledky firem na další týden") : "Sundays: your week and next week's earnings"}</span></span>
            </label>
          )}
          {setMorningOn && (
            <label className="check weekly-mail">
              <input type="checkbox" checked={!!morningOn} onChange={(e) => { setMorningOn(e.target.checked); toast(e.target.checked ? (cz ? sk("📰 Ranní novinky zapnuty.") : "📰 Morning news on.") : (cz ? sk("Ranní novinky vypnuty.") : "Morning news off.")); }} />
              <span>📰 {cz ? sk("Ranní novinky") : "Morning news"}<span className="muted tiny" style={{ display: "block" }}>{cz ? sk("všední dny po 7:00: nejdůležitější zprávy o vašich akciích za noc (20:00–7:00)") : "weekdays after 7:00: the most important overnight news about your stocks (8 pm–7 am)"}</span></span>
            </label>
          )}
          {setChatOn && (
            <label className="check weekly-mail">
              <input type="checkbox" checked={!!chatOn} onChange={(e) => { setChatOn(e.target.checked); toast(e.target.checked ? (cz ? sk("💬 Upozornění na zprávy v chatu zapnuta.") : "💬 Chat notifications on.") : (cz ? sk("Upozornění na zprávy v chatu vypnuta.") : "Chat notifications off.")); }} />
              <span>💬 {cz ? sk("Zprávy v chatu Komunity") : "Community chat messages"}<span className="muted tiny" style={{ display: "block" }}>{cz ? sk("upozornění, když někdo napíše do chatu") : "a notification when someone writes in the chat"}</span></span>
            </label>
          )}
          <div className="push-row">
            <button className="btn secondary small" disabled={push === "busy" || push === "unsupported"} onClick={togglePush}>
              {push === "on" ? (cz ? sk("🔕 Vypnout upozornění") : "🔕 Turn off notifications") : (cz ? sk("🔔 Zapnout upozornění do telefonu") : "🔔 Turn on notifications")}
            </button>
            {push === "on" && <button className="link-btn" style={{ padding: 0 }} onClick={async () => {
              const r = await testPush().catch((e) => ({ ok: false, status: 0, detail: String(e) }));
              if (r.ok && r.sent > 0) return toast(cz ? sk("Zkušební upozornění odesláno 🔔") : "Test sent 🔔");
              // short reason so the problem can be found: HTTP status / device count / push-service answer
              const why = !r.ok ? `${r.status} ${r.error || ""} ${r.detail || ""}` : r.devices === 0 ? (cz ? sk("žádné zařízení v databázi – vypněte a znovu zapněte upozornění") : "no device saved – turn notifications off and on") : (r.errors || []).join(" | ");
              toast(`${cz ? sk("Nepodařilo se") : "Failed"}: ${why}`.slice(0, 220));
            }}>{cz ? sk("Poslat zkušební") : "Send a test"}</button>}
            {push === "denied" && <div className="muted tiny">{cz ? sk("Upozornění jsou v prohlížeči zakázaná – povolte je v nastavení stránky.") : "Blocked in browser settings."}</div>}
            {push === "unsupported" && <div className="muted tiny">{cz ? (isIos() ? sk("Na iPhonu fungují jen z aplikace přidané na plochu (iOS 16.4+).") : sk("Tento prohlížeč upozornění neumí.")) : "Not supported in this browser."}</div>}
          </div>
          <div className="account-actions">
            <button className="btn secondary small" onClick={() => signOut(false)}>{A.signout}</button>
            <button className="btn secondary small" onClick={() => signOut(true)}>{A.signoutClear}</button>
            <button className="btn secondary small danger" onClick={deleteAccount}>{A.deleteAccount}</button>
          </div>
        </div>
      )}
      {picker && <AvatarPicker avatar={avatar} setAvatar={setAvatar} fallback={user.email[0].toUpperCase()} lang={lang} onClose={() => setPicker(false)} />}
    </div>
  );
}
