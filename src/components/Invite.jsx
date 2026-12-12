import { useState } from "react";
import { sk } from "../lib/tr.js";

// "Pozvat kamaráda": a personal link (?ref=<code>) to share; the administrator sees who came through whose invitation.
export const APP_URL = "https://equity-analyzer-omega.vercel.app";
export const refCode = (user) => String(user?.id || "").replace(/-/g, "").slice(0, 8);

export default function Invite({ user, lang, onClose, toast }) {
  const cz = lang !== "en";
  const link = `${APP_URL}/?ref=${refCode(user)}`;
  const text = cz
    ? sk("Používám Equity Analyzer – zdarma, česky. Nahraju výpis od brokera (XTB, Trading 212, Revolut…) a vidím celé portfolio na jednom místě: zisky, dividendy, daně i odhad férové ceny akcií. Zkus to:")
    : "I use Equity Analyzer – free. Upload your broker statement and see your whole portfolio in one place: profits, dividends, taxes and fair-value estimates. Try it:";
  const [copied, setCopied] = useState(false);
  async function share() {
    try { await navigator.share({ title: "Equity Analyzer", text, url: link }); } catch { /* closed */ }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(`${text} ${link}`); setCopied(true); toast?.(cz ? sk("Zkopírováno – vložte to do zprávy.") : "Copied – paste it into a message."); } catch { /* no clipboard */ }
  }
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card invite" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="section-head">
          <h2 style={{ fontSize: 18 }}>🎁 {cz ? sk("Pozvat kamaráda") : "Invite a friend"}</h2>
          <button className="wl-x" onClick={onClose} aria-label={cz ? sk("Zavřít") : "Close"}>×</button>
        </div>
        <p className="muted small">{cz ? sk("Pošlete kamarádům svůj odkaz. Aplikace je zdarma a vaše čísla nikdo neuvidí – posíláte jen pozvánku.") : "Send your link to friends. The app is free and nobody sees your numbers – it's just an invitation."}</p>
        <p className="small invite-bonus">🎉 {cz ? sk("Za každého nového člena, který se přes váš odkaz zaregistruje, získáte +5 výpočtů férové ceny zdarma.") : "For every new member who signs up through your link you get +5 free fair-value estimates."}</p>
        <div className="invite-text">{text} <b>{link}</b></div>
        <div className="invite-btns">
          {typeof navigator !== "undefined" && navigator.share && <button className="btn" onClick={share}>📤 {cz ? sk("Sdílet…") : "Share…"}</button>}
          <a className="btn secondary" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`} target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>
          <a className="btn secondary" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer">📘 Facebook</a>
          <button className="btn secondary" onClick={copy}>{copied ? "✓ " : "📋 "}{cz ? sk("Kopírovat") : "Copy"}</button>
        </div>
      </div>
    </div>
  );
}
