import { useEffect, useState } from "react";

// a scrolling strip at the bottom of the screen: "Invite a friend → +5 fair-value estimates"
const KEY = "ea_ticker_hide_until";

export default function InviteTicker({ lang, onOpen }) {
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
    ? ["🎁 Pozvěte kamaráda a získejte +5 výpočtů férové ceny zdarma", "👥 Za každého nového člena dalších +5 výpočtů", "👉 Klepněte sem a pošlete svůj odkaz"]
    : ["🎁 Invite a friend and get +5 free fair-value estimates", "👥 +5 more for every new member", "👉 Tap here to share your link"];
  const line = msg.map((m, i) => <span key={i} className="tk-item">{m}</span>);
  return (
    <div className="invite-ticker" role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onOpen(); }}
      aria-label={cz ? "Pozvat kamaráda – získáte +5 výpočtů férové ceny" : "Invite a friend – get +5 fair-value estimates"}>
      <div className="tk-track" aria-hidden="true"><div className="tk-run">{line}{line}</div></div>
      <button className="tk-x" onClick={hide} aria-label={cz ? "Skrýt na 7 dní" : "Hide for 7 days"} title={cz ? "Skrýt na 7 dní" : "Hide for 7 days"}>×</button>
    </div>
  );
}
