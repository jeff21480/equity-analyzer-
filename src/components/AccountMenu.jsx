import { useEffect, useRef, useState } from "react";
import { getSupabase } from "../lib/supabase.js";
import AvatarPicker, { Avatar } from "./AvatarPicker.jsx";
import { pushState, enablePush, disablePush, testPush, isIos, isStandalone } from "../lib/push.js";

// Header button: "Přihlásit" or the signed-in user's menu.
export default function AccountMenu({ user, syncState, onLogin, onSignedOut, toast, t, avatar, setAvatar, lang, onInvite, onFeedback, weeklyEmail, setWeeklyEmail }) {
  const A = t.auth;
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const [push, setPush] = useState("off"); // off | on | denied | unsupported | busy
  useEffect(() => { if (open) pushState().then(setPush).catch(() => setPush("unsupported")); }, [open]);
  const cz = lang !== "en";
  async function togglePush() {
    if (isIos() && !isStandalone()) { toast(cz ? "Na iPhonu nejdřív přidejte aplikaci na plochu (Sdílet → Přidat na plochu) a otevřete ji z ikony." : "On iPhone, first add the app to the Home Screen and open it from the icon."); return; }
    const prev = push;
    setPush("busy");
    try {
      if (prev === "on") { await disablePush(); setPush("off"); toast(cz ? "Upozornění vypnuta" : "Notifications off"); }
      else { await enablePush(user); setPush("on"); toast(cz ? "Upozornění zapnuta 🔔" : "Notifications on 🔔"); }
    } catch (e) {
      const m = String(e.message);
      setPush(m === "denied" ? "denied" : prev);
      toast(m === "denied" ? (cz ? "Upozornění jsou v prohlížeči zakázaná – povolte je v nastavení prohlížeče u této stránky." : "Notifications are blocked in the browser settings.")
        : m === "not_configured" || m === "no_table" ? (cz ? "Upozornění ještě nejsou na serveru nastavená (správce aplikace)." : "Notifications are not set up on the server yet.")
        : m === "unsupported" ? (cz ? "Tento prohlížeč upozornění neumí." : "This browser does not support notifications.")
        : (cz ? "Upozornění se nepodařilo zapnout. Zkuste to znovu." : "Could not turn notifications on."));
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
        <Avatar avatar={avatar} fallback={user.email[0].toUpperCase()} size={22} /> <span className="acc-dot" /> {user.email.split("@")[0]}
      </button>
      {open && (
        <div className="account-pop card">
          <div className="muted tiny">{A.signedInAs}</div>
          <div className="strong" style={{ wordBreak: "break-all" }}>{user.email}</div>
          {syncLabel && <div className={`small sync-txt sync-${syncState}`} style={{ marginTop: 6 }}>{syncLabel}</div>}
          {onFeedback && <button className="btn small secondary invite-acc-btn" onClick={() => { setOpen(false); onFeedback(); }}>💡 {cz ? "Co se mi líbí / nelíbí" : "Give feedback"}</button>}
          {onInvite && <button className="btn small invite-acc-btn" onClick={() => { setOpen(false); onInvite(); }}>🎁 {cz ? "Pozvat kamaráda" : "Invite a friend"}</button>}
          <button className="link-btn" style={{ marginTop: 8, padding: 0, display: "block" }} onClick={() => { setOpen(false); setPicker(true); }}>🖼️ {lang === "en" ? "Change icon" : "Změnit ikonu"}</button>
          {setWeeklyEmail && (
            <label className="check weekly-mail">
              <input type="checkbox" checked={!!weeklyEmail} onChange={(e) => { setWeeklyEmail(e.target.checked); toast(e.target.checked ? (cz ? "📧 Každou neděli vám přijde přehled portfolia e-mailem." : "📧 You'll get a weekly summary every Sunday.") : (cz ? "Týdenní e-mail vypnut." : "Weekly e-mail off.")); }} />
              <span>📧 {cz ? "Týdenní přehled e-mailem" : "Weekly e-mail summary"}<span className="muted tiny" style={{ display: "block" }}>{cz ? "v neděli: výsledek za týden a výsledky firem na další týden" : "Sundays: your week and next week's earnings"}</span></span>
            </label>
          )}
          <div className="push-row">
            <button className="btn secondary small" disabled={push === "busy" || push === "unsupported"} onClick={togglePush}>
              {push === "on" ? (cz ? "🔕 Vypnout upozornění" : "🔕 Turn off notifications") : (cz ? "🔔 Zapnout upozornění do telefonu" : "🔔 Turn on notifications")}
            </button>
            {push === "on" && <button className="link-btn" style={{ padding: 0 }} onClick={async () => {
              const r = await testPush().catch((e) => ({ ok: false, status: 0, detail: String(e) }));
              if (r.ok && r.sent > 0) return toast(cz ? "Zkušební upozornění odesláno 🔔" : "Test sent 🔔");
              // short reason so the problem can be found: HTTP status / device count / push-service answer
              const why = !r.ok ? `${r.status} ${r.error || ""} ${r.detail || ""}` : r.devices === 0 ? (cz ? "žádné zařízení v databázi – vypněte a znovu zapněte upozornění" : "no device saved – turn notifications off and on") : (r.errors || []).join(" | ");
              toast(`${cz ? "Nepodařilo se" : "Failed"}: ${why}`.slice(0, 220));
            }}>{cz ? "Poslat zkušební" : "Send a test"}</button>}
            {push === "denied" && <div className="muted tiny">{cz ? "Upozornění jsou v prohlížeči zakázaná – povolte je v nastavení stránky." : "Blocked in browser settings."}</div>}
            {push === "unsupported" && <div className="muted tiny">{cz ? (isIos() ? "Na iPhonu fungují jen z aplikace přidané na plochu (iOS 16.4+)." : "Tento prohlížeč upozornění neumí.") : "Not supported in this browser."}</div>}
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
