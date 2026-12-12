import { useState } from "react";
import { getSupabase } from "../lib/supabase.js";
import { sk } from "../lib/tr.js";

// Login / registration / password reset (e-mail + password, Supabase Auth).
export default function AuthModal({ mode: initialMode = "signin", onClose, lang, t, note, intro }) {
  const A = t.auth;
  const [mode, setMode] = useState(initialMode); // signin | signup | reset | newpass
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [show, setShow] = useState(false); // show password as plain text
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { kind: "ok" | "err", text }

  const redirect = typeof window !== "undefined" ? window.location.origin : undefined;

  function errText(e) {
    const m = String(e?.message || e || "").toLowerCase();
    if (m.includes("invalid login")) return A.errInvalid;
    if (m.includes("email not confirmed")) return A.errNotConfirmed;
    if (m.includes("already registered") || m.includes("already been registered")) return A.errExists;
    if (m.includes("password") && m.includes("6")) return A.errShort;
    if (m.includes("rate limit")) return A.errRate;
    return `${A.errGeneric} (${e?.message || e})`;
  }

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    if ((mode === "signup" || mode === "newpass") && password.length < 8) return setMsg({ kind: "err", text: A.errShort });
    if ((mode === "signup" || mode === "newpass") && password !== password2) return setMsg({ kind: "err", text: A.errMatch });
    setBusy(true);
    try {
      const sb = await getSupabase();
      if (mode === "signin") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onClose();
      } else if (mode === "signup") {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        if (data.session) onClose();
        else setMsg({ kind: "ok", text: A.checkEmail(email) });
      } else if (mode === "reset") {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirect });
        if (error) throw error;
        setMsg({ kind: "ok", text: A.resetSent(email) });
      } else if (mode === "newpass") {
        const { error } = await sb.auth.updateUser({ password });
        if (error) throw error;
        setMsg({ kind: "ok", text: A.passChanged });
        setTimeout(onClose, 1200);
      }
    } catch (err) {
      setMsg({ kind: "err", text: errText(err) });
    } finally {
      setBusy(false);
    }
  }

  const title = { signin: A.signinTitle, signup: A.signupTitle, reset: A.resetTitle, newpass: A.newpassTitle }[mode];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2>{title}</h2>
          <button className="wl-x" onClick={onClose} aria-label={A.close}>×</button>
        </div>
        {intro}
        {note && <p className="auth-note">🔒 {note}</p>}

        {(mode === "signin" || mode === "signup") && (
          <div className="seg" style={{ marginBottom: 14 }}>
            <button className={mode === "signin" ? "active" : ""} onClick={() => { setMode("signin"); setMsg(null); }}>{A.signin}</button>
            <button className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setMsg(null); }}>{A.signup}</button>
          </div>
        )}

        <form className="auth-form" onSubmit={submit}>
          {mode !== "newpass" && (
            <label>{A.email}
              <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jmeno@email.cz" />
            </label>
          )}
          {mode !== "reset" && (
            <label>{mode === "newpass" ? A.newPassword : A.password}
              <span className="pw-wrap">
                <input type={show ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} required value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="pw-eye" onClick={() => setShow((v) => !v)} aria-label={show ? "Skrýt heslo" : "Zobrazit heslo"} title={show ? "Skrýt heslo" : "Zobrazit heslo"}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{show && <line x1="3" y1="3" x2="21" y2="21" />}</svg>
                </button>
              </span>
            </label>
          )}
          {(mode === "signup" || mode === "newpass") && (
            <label>{A.password2}
              <span className="pw-wrap">
                <input type={show ? "text" : "password"} autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} />
                <button type="button" className="pw-eye" onClick={() => setShow((v) => !v)} aria-label={show ? "Skrýt heslo" : "Zobrazit heslo"} title={show ? "Skrýt heslo" : "Zobrazit heslo"}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{show && <line x1="3" y1="3" x2="21" y2="21" />}</svg>
                </button>
              </span>
            </label>
          )}
          {(mode === "signup" || mode === "newpass") && <div className="muted tiny">{A.passRule}</div>}
          {mode === "signup" && (
            <div className="muted tiny">
              {lang === "en" ? "By signing up you agree to the " : sk("Registrací souhlasíte s ")}
              <button type="button" className="link-btn inline" onClick={() => window.dispatchEvent(new CustomEvent("ea-legal", { detail: "terms" }))}>{lang === "en" ? "terms of use" : sk("podmínkami použití")}</button>
              {lang === "en" ? " and acknowledge the " : sk(" a berete na vědomí ")}
              <button type="button" className="link-btn inline" onClick={() => window.dispatchEvent(new CustomEvent("ea-legal", { detail: "privacy" }))}>{lang === "en" ? "privacy policy" : sk("zásady ochrany osobních údajů")}</button>.
            </div>
          )}

          {msg && <div className={msg.kind === "ok" ? "ok-box" : "err-box"}>{msg.text}</div>}

          <button className="btn" type="submit" disabled={busy}>
            {busy ? "…" : { signin: A.signinBtn, signup: A.signupBtn, reset: A.resetBtn, newpass: A.newpassBtn }[mode]}
          </button>
        </form>

        {mode === "signin" && (
          <button className="link-btn" style={{ marginTop: 10 }} onClick={() => { setMode("reset"); setMsg(null); }}>{A.forgot}</button>
        )}
        {mode === "reset" && (
          <button className="link-btn" style={{ marginTop: 10 }} onClick={() => { setMode("signin"); setMsg(null); }}>← {A.backToSignin}</button>
        )}

        <p className="muted tiny" style={{ marginTop: 12 }}>{A.privacy}</p>
      </div>
    </div>
  );
}
