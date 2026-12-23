import { useState } from "react";
import { sk } from "../lib/tr.js";

// "Pozvat kamaráda": a personal link (?ref=<code>) to share; the administrator sees who came through whose invitation.
export const APP_URL = "https://equity-analyzer-omega.vercel.app";
export const refCode = (user) => String(user?.id || "").replace(/-/g, "").slice(0, 8);

export default function Invite({ user, lang, onClose, toast, refPaid = 0 }) {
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
        <p className="muted small">{cz ? sk("Pošlete kamarádům svůj odkaz. Základ aplikace je zdarma a vaše čísla nikdo neuvidí – posíláte jen pozvánku.") : "Send your link to friends. The basics are free and nobody sees your numbers – it's just an invitation."}</p>
        <div className="small invite-bonus">
          <div>🎉 {cz ? sk("Za každého nového člena, který se přes váš odkaz zaregistruje, získáte +5 výpočtů férové ceny zdarma.") : "For every new member who signs up through your link you get +5 free fair-value estimates."}</div>
          <div style={{ marginTop: 6 }}>👑 {cz ? sk("A když si pozvaný zaplatí Premium, dostanete vy i on měsíc Premium zdarma.") : "And when the invited person pays for Premium, you both get one month of Premium free."}</div>
          {refPaid > 0 && <div style={{ marginTop: 6 }}><b>{cz ? (refPaid === 1 ? sk("Zatím jste takto získali 1 měsíc Premium.") : refPaid <= 4 ? sk`Zatím jste takto získali ${refPaid} měsíce Premium.` : sk`Zatím jste takto získali ${refPaid} měsíců Premium.`) : `So far you got ${refPaid} month${refPaid > 1 ? "s" : ""} of Premium this way.`}</b></div>}
        </div>
        <div className="invite-text">{text} <b>{link}</b></div>
        <div className="invite-btns">
          {typeof navigator !== "undefined" && navigator.share && <button className="btn" onClick={share}>📤 {cz ? sk("Sdílet…") : "Share…"}</button>}
          <a className="btn secondary" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`} target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>
          <a className="btn secondary" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer">📘 Facebook</a>
          <button className="btn secondary" onClick={copy}>{copied ? "✓ " : "📋 "}{cz ? sk("Kopírovat") : "Copy"}</button>
        </div>
        <div className="invite-how">
          <h3>📋 {cz ? sk("Jak to funguje – krok za krokem") : "How it works – step by step"}</h3>
          <div className="ih-who">{cz ? sk("Vy:") : "You:"}</div>
          <ol>
            <li>{cz ? sk("Klepněte výše na Sdílet, WhatsApp nebo Kopírovat a pošlete kamarádovi odkaz. Je v něm váš osobní kód – podle něj aplikace pozná, že je od vás.") : "Tap Share, WhatsApp or Copy above and send the link. It carries your personal code."}</li>
          </ol>
          <div className="ih-who">{cz ? sk("Kamarád:") : "Your friend:"}</div>
          <ol start="2">
            <li>{cz ? sk("Otevře přesně ten odkaz, který dostal (ne aplikaci hledanou sám).") : "Opens exactly the link you sent (not the app found by themselves)."}</li>
            <li>{cz ? sk("Ve stejném telefonu a prohlížeči se zaregistruje: vpravo nahoře Přihlásit → Registrovat. Musí to být nový účet.") : "Signs up in the same phone and browser: Sign in (top right) → Sign up. It must be a new account."}</li>
            <li>{cz ? sk("Nahraje výpis od svého brokera: nahoře tlačítko 📄 Nahrát portfolio → vybere brokera (XTB, Trading 212, Revolut…) → nahraje soubor, který si stáhne z aplikace brokera. U každého brokera aplikace ukáže, kde výpis najít.") : "Uploads a broker statement: 📄 Upload portfolio at the top → picks the broker → uploads the file from the broker's app. The app shows where to find it."}</li>
          </ol>
          <div className="ih-who">{cz ? sk("Odměna:") : "Reward:"}</div>
          <ol start="5">
            <li>{cz ? sk("Připíše se vám sama hned po registraci kamaráda – nic dalšího dělat nemusíte.") : "It is added automatically as soon as your friend signs up."}</li>
          </ol>
          <p className="muted tiny">💡 {cz ? sk("Když kamarád odkaz otevře a zaregistruje se až později v jiném prohlížeči nebo na jiném zařízení, pozvánka se nezapočítá.") : "If your friend opens the link but signs up later in another browser or device, the invitation is not counted."}</p>
        </div>
      </div>
    </div>
  );
}
