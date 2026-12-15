import { useEffect, useState } from "react";
import { sk } from "../lib/tr.js";

// a scrolling strip at the bottom of the screen: "Invite a friend → +5 fair-value estimates"
const KEY = "ea_ticker_hide_until";

export default function InviteTicker({ lang, onOpen, left = null }) {
  const cz = lang !== "en";
  const [hidden, setHidden] = useState(() => { try { return Number(localStorage.getItem(KEY) || 0) > Date.now(); } catch { return false; } });
  useEffect(() => {
    document.body.classList.toggle("has-ticker", !hidden);
    return () => document.body.classList.remove("has-ticker");
  }, [hidden]);
  if (hidden) return null;
  const hide = (e) => {
    e.stopPropagation();
    try { localStorage.setItem(KEY, String(Date.now() + 7 * 864e5)); } catch { /* private mode */ }
    setHidden(true);
  };
  const msg = cz
    ? [sk("🎁 Pozvěte kamaráda a získejte +5 výpočtů férové ceny zdarma"), sk("👥 Za každého nového člena dalších +5 výpočtů"), sk("👑 Když si pozvaný zaplatí Premium, máte oba měsíc zdarma"), sk("👉 Klepněte sem a pošlete svůj odkaz")]
    : ["🎁 Invite a friend and get +5 free fair-value estimates", "👥 +5 more for every new member", "👑 When your friend pays for Premium, you both get a month free", "👉 Tap here to share your link"];
  if (left === 0) msg.unshift(cz ? sk("🧮 Odhady férové ceny zdarma jste vyčerpali – pozvěte kamaráda a máte dalších +5") : "🧮 You used all free fair-value estimates – invite a friend for +5 more");
  else if (left != null) msg.unshift(cz ? sk`🧮 Můžete si uložit ještě ${left} ${left === 1 ? sk("odhad") : left < 5 ? sk("odhady") : sk("odhadů")} férové ceny zdarma` : `🧮 You can save ${left} more fair-value estimates for free`);
  const line = msg.map((m, i) => <span key={i} className="itk-item">{m}</span>);
  return (
    <div className="invite-ticker" role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onOpen(); }}
      aria-label={cz ? sk("Pozvat kamaráda – získáte +5 výpočtů férové ceny") : "Invite a friend – get +5 fair-value estimates"}>
      <div className="itk-track" aria-hidden="true"><div className="itk-run">{line}{line}</div></div>
      <button className="itk-x" onClick={hide} aria-label={cz ? sk("Skrýt na 7 dní") : "Hide for 7 days"} title={cz ? sk("Skrýt na 7 dní") : "Hide for 7 days"}>×</button>
    </div>
  );
}
