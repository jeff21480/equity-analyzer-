import { useEffect, useState } from "react";
import { track } from "../lib/usage.js";
import { sk } from "../lib/tr.js";

// "📲 Přidat na plochu": offer to install the app (PWA) so it opens from an icon like a normal app.
// Android / Chrome / Edge: the browser's own install dialog. iPhone (Safari): short instructions.
// Shown to signed-in users who are not using the installed app yet; "Teď ne" hides it for 14 days.
let deferred = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; window.dispatchEvent(new Event("ea-installable")); });
}
const KEY = "ea_install_snooze_v1";
const standalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);
const snoozed = () => { try { return Number(localStorage.getItem(KEY) || 0) > Date.now(); } catch { return false; } };

export default function InstallPrompt({ user, lang }) {
  const cz = lang !== "en";
  const [can, setCan] = useState(() => !!deferred);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setCan(true);
    window.addEventListener("ea-installable", on);
    return () => window.removeEventListener("ea-installable", on);
  }, []);
  useEffect(() => {
    if (!user || standalone() || snoozed() || !(can || ios())) { setShow(false); return; }
    const id = setTimeout(() => setShow(true), 20000); // not right away – after a short look around
    return () => clearTimeout(id);
  }, [user, can]);
  if (!show) return null;

  const later = () => { try { localStorage.setItem(KEY, String(Date.now() + 14 * 864e5)); } catch { /* ignore */ } setShow(false); };
  async function install() {
    if (!deferred) return;
    deferred.prompt();
    const r = await deferred.userChoice.catch(() => null);
    deferred = null;
    setCan(false);
    if (r?.outcome === "accepted") { track("pwa-install"); setShow(false); } else later();
  }
  return (
    <div className="install-pop card" role="dialog" aria-label={cz ? sk("Přidat aplikaci na plochu") : "Add app to home screen"}>
      <img src="/icon-192-v2.png" alt="" width="44" height="44" />
      <div className="install-txt">
        <b>{cz ? sk("Přidejte si Equity Analyzer na plochu") : "Add Equity Analyzer to your home screen"}</b>
        {can
          ? <span className="muted small">{cz ? sk("Otevře se jedním klepnutím jako běžná aplikace, bez hledání v prohlížeči.") : "Opens with one tap like a normal app."}</span>
          : <span className="muted small">{cz ? <>{sk("V Safari klepněte dole na ")}<b>{sk("Sdílet")}</b> <span aria-hidden="true">⬆️</span>{sk(" a pak na ")}<b>{sk("Přidat na plochu")}</b>{sk(". Na iPhonu tak budou fungovat i upozornění.")}</> : <>In Safari tap <b>Share</b> ⬆️ and then <b>Add to Home Screen</b>.</>}</span>}
      </div>
      <div className="install-btns">
        {can && <button className="btn small" onClick={install}>📲 {cz ? sk("Přidat") : "Add"}</button>}
        <button className="btn secondary small" onClick={later}>{cz ? sk("Teď ne") : "Not now"}</button>
      </div>
    </div>
  );
}
