import { useEffect, useState } from "react";
import { getSupabase } from "../lib/supabase.js";
import { fmtDate } from "../lib/format.js";
import { Avatar } from "./AvatarPicker.jsx";

// 🛡️ Administrator only (checked in the database by public.is_admin()):
// how many people use the app + messages sent to support.
export default function AdminPanel({ lang, onClose, onOpenCount }) {
  const cz = lang !== "en";
  const [stats, setStats] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [showDone, setShowDone] = useState(false);
  const [err, setErr] = useState("");

  async function load() {
    try {
      const sb = await getSupabase();
      const [s, m] = await Promise.all([
        sb.rpc("admin_stats"),
        sb.from("support_messages").select("*").order("created_at", { ascending: false }).limit(200),
      ]);
      if (s.error) throw s.error;
      setStats(s.data);
      setMsgs(m.data || []);
      onOpenCount?.((m.data || []).filter((x) => !x.done).length);
    } catch {
      setErr(cz ? "Statistiky se nepodařilo načíst." : "Could not load statistics.");
    }
  }
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function setDone(id, done) {
    const sb = await getSupabase();
    await sb.from("support_messages").update({ done }).eq("id", id);
    load();
  }
  async function remove(id) {
    if (!window.confirm(cz ? "Smazat zprávu?" : "Delete this message?")) return;
    const sb = await getSupabase();
    await sb.from("support_messages").delete().eq("id", id);
    load();
  }

  const tiles = stats ? [
    [cz ? "Registrovaní uživatelé" : "Registered users", stats.users],
    [cz ? "Aktivní právě teď" : "Active right now", stats.now, cz ? "posledních 15 min" : "last 15 min"],
    [cz ? "Aktivní dnes" : "Active today", stats.active1, cz ? "posledních 24 h" : "last 24 h"],
    [cz ? "Aktivní za 7 dní" : "Active in 7 days", stats.active7],
    [cz ? "Noví za 7 dní" : "New in 7 days", stats.new7],
  ] : [];
  const list = msgs.filter((m) => showDone || !m.done);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card admin-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2 style={{ fontSize: 18 }}>🛡️ {cz ? "Správa aplikace" : "Admin"}</h2>
          <button className="wl-x" onClick={onClose} aria-label="×">×</button>
        </div>
        {err && <div className="hint-box">{err}</div>}
        {!stats && !err && <p className="muted">{cz ? "Načítám…" : "Loading…"}</p>}
        {stats && (
          <div className="admin-tiles">
            {tiles.map(([l, v, sub]) => (
              <div key={l} className="admin-tile">
                <div className="muted tiny">{l}</div>
                <div className="admin-num">{v ?? "—"}</div>
                {sub && <div className="muted tiny">{sub}</div>}
              </div>
            ))}
          </div>
        )}
        <div className="section-head" style={{ marginTop: 16 }}>
          <h3 className="card-title" style={{ margin: 0 }}>💬 {cz ? "Zprávy od uživatelů" : "Messages"} {stats ? `(${stats.openMsgs} ${cz ? "nevyřízených" : "open"})` : ""}</h3>
          <label className="check"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> {cz ? "i vyřízené" : "show done"}</label>
        </div>
        {!list.length ? <p className="muted">{cz ? "Žádné zprávy." : "No messages."}</p> : (
          <ul className="admin-msgs">
            {list.map((m) => (
              <li key={m.id} className={`admin-msg ${m.done ? "done" : ""}`}>
                <Avatar avatar={(() => { try { return m.avatar ? JSON.parse(m.avatar) : null; } catch { return null; } })()} fallback={(m.reply_to || "?")[0].toUpperCase()} size={36} />
                <div className="admin-msg-body">
                <div className="muted tiny">{fmtDate(m.created_at, lang)} · {new Date(m.created_at).toLocaleTimeString(cz ? "cs-CZ" : "en-US", { hour: "2-digit", minute: "2-digit" })}{m.reply_to ? <> · <a href={`mailto:${m.reply_to}`}>{m.reply_to}</a></> : (cz ? " · bez e-mailu" : " · no e-mail")}</div>
                <div className="admin-msg-text">{m.message}</div>
                <div className="admin-msg-acts">
                  <button className="link-btn" onClick={() => setDone(m.id, !m.done)}>{m.done ? (cz ? "Vrátit mezi nevyřízené" : "Reopen") : (cz ? "✓ Vyřízeno" : "✓ Done")}</button>
                  <button className="link-btn danger" onClick={() => remove(m.id)}>{cz ? "Smazat" : "Delete"}</button>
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
