import { useEffect, useRef, useState } from "react";
import { getSupabase } from "../lib/supabase.js";
import AvatarPicker, { Avatar } from "./AvatarPicker.jsx";

// Header button: "Přihlásit" or the signed-in user's menu.
export default function AccountMenu({ user, syncState, onLogin, onSignedOut, toast, t, avatar, setAvatar, lang }) {
  const A = t.auth;
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState(false);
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
          <button className="link-btn" style={{ marginTop: 8, padding: 0 }} onClick={() => { setOpen(false); setPicker(true); }}>🖼️ {lang === "en" ? "Change icon" : "Změnit ikonu"}</button>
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
