import { useState } from "react";
import { getSupabase } from "../lib/supabase.js";
import { sk } from "../lib/tr.js";

// "Napsat podpoře" – the message goes to the app's database; only the administrator reads it.
// Nobody sees the administrator's e-mail.
// feedback=true → "Zpětná vazba": what they like / what they don't (sent as one support message).
export default function SupportModal({ user, avatar, lang, onClose, toast, feedback = false }) {
  const cz = lang !== "en";
  const [like, setLike] = useState("");
  const [dislike, setDislike] = useState("");
  const [plain, setPlain] = useState("");
  const msg = feedback
    ? ((like.trim() || dislike.trim()) ? `💡 ${cz ? sk("Zpětná vazba") : "Feedback"}\n👍 ${like.trim() || "–"}\n👎 ${dislike.trim() || "–"}` : "")
    : plain;
  const [reply, setReply] = useState(user?.email || "");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");

  async function send(e) {
    e.preventDefault();
    if (!msg.trim()) return;
    setSending(true); setErr("");
    try {
      const sb = await getSupabase();
      if (!sb) throw new Error("not_configured");
      const row = {
        message: msg.trim().slice(0, 4000),
        reply_to: reply.trim().slice(0, 200) || null,
        user_id: user?.id || null,
      };
      const av = avatar ? JSON.stringify(avatar) : null;
      let { error } = await sb.from("support_messages").insert(av && av.length <= 30000 ? { ...row, avatar: av } : row);
      // database without the avatar column yet → send the message without the icon
      if (error && av && /avatar/i.test(String(error.message))) ({ error } = await sb.from("support_messages").insert(row));
      if (error) throw error;
      toast(feedback ? (cz ? sk("Děkujeme za zpětnou vazbu! 🙏") : "Thanks for the feedback! 🙏") : (cz ? sk("Zpráva odeslána – děkujeme!") : "Message sent – thank you!"));
      onClose();
    } catch (e2) {
      const notSetUp = /support_messages|relation|schema cache|not_configured/i.test(String(e2?.message || e2));
      setErr(notSetUp
        ? (cz ? sk("Podpora ještě není nastavená. Zkuste to prosím později.") : "Support is not set up yet. Please try later.")
        : (cz ? sk("Zprávu se nepodařilo odeslat. Zkuste to prosím znovu.") : "Could not send the message. Please try again."));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2 style={{ fontSize: 18 }}>{feedback ? `💡 ${cz ? sk("Jak se vám aplikace líbí?") : "How do you like the app?"}` : `💬 ${cz ? sk("Napsat podpoře") : "Contact support"}`}</h2>
          <button className="wl-x" onClick={onClose} aria-label="×">×</button>
        </div>
        <form className="auth-form" onSubmit={send}>
          {feedback ? <>
            <p className="muted small" style={{ margin: 0 }}>{cz ? sk("Aplikaci pořád vylepšujeme a každý názor nám pomůže. Stačí pár slov.") : "We keep improving the app and every opinion helps. A few words are enough."}</p>
            <label>👍 {cz ? sk("Co se vám líbí?") : "What do you like?"}
              <textarea rows={3} maxLength={1900} autoFocus value={like} onChange={(e) => setLike(e.target.value)}
                placeholder={cz ? sk("Např. přehled dividend, odhad hodnoty…") : "E.g. dividends overview, fair value…"} />
            </label>
            <label>👎 {cz ? sk("Co se vám nelíbí nebo co vám chybí?") : "What don't you like or what's missing?"}
              <textarea rows={3} maxLength={1900} value={dislike} onChange={(e) => setDislike(e.target.value)}
                placeholder={cz ? sk("Např. něco je nepřehledné, chybí mi broker…") : "E.g. something is confusing, my broker is missing…"} />
            </label>
          </> : <label>{cz ? sk("Vaše zpráva") : "Your message"}
            <textarea rows={6} maxLength={4000} autoFocus value={plain} onChange={(e) => setPlain(e.target.value)}
              placeholder={cz ? sk("Napište, s čím potřebujete pomoct, co nefunguje nebo co byste v aplikaci chtěli…") : "What do you need help with, what doesn't work, what would you like to see…"} />
          </label>}
          <label>{cz ? sk("E-mail pro odpověď (nepovinné)") : "E-mail for a reply (optional)"}
            <input type="email" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="vas@email.cz" />
          </label>
          <div className="muted tiny">{cz ? sk("Zprávu uvidí jen správce aplikace.") : "Only the app administrator sees your message."}</div>
          {err && <div className="hint-box">{err}</div>}
          <button className="btn" type="submit" disabled={sending || !msg.trim()}>{sending ? "…" : cz ? sk("Odeslat") : "Send"}</button>
        </form>
      </div>
    </div>
  );
}
