// "🧭 Prohlídka aplikace": a short guided tour – a card at the bottom of the screen, the app behind it
// switches to the tab being described. Shown once per user (after the welcome), again from the account menu.
import { useEffect, useState } from "react";
import { sk } from "../lib/tr.js";

const KEY = (uid) => `ea_tour_v1_${uid || "anon"}`;
export function tourDone(uid) { try { return !!localStorage.getItem(KEY(uid)); } catch { return true; } }
export function markTourDone(uid) { try { localStorage.setItem(KEY(uid), new Date().toISOString().slice(0, 10)); } catch { /* private mode */ } }

const STEPS = {
  cz: [
    { tab: "home", e: "👋", h: "Krátká prohlídka aplikace", p: "Za minutu vám ukážu, co kde najdete. Aplikace se bude za tímto okénkem sama přepínat. Kdykoli můžete prohlídku přeskočit – spustíte ji znovu v menu účtu." },
    { tab: "home", e: "🏠", h: "Hlavní stránka", p: "Váš watchlist (akcie, které sledujete), přehled dne se zprávami o vašich akciích a co se děje na trhu. Klepnutím na akcii otevřete její detail – graf, zdraví firmy, výsledky a doporučení analytiků." },
    { tab: "dashboard", e: "📊", h: "Moje portfolio", p: "Sem nahrajete výpis od brokera (XTB, Trading 212, Revolut, DEGIRO, Tastytrade, eToro…). Uvidíte všechny investice na jednom místě: zisk, dividendy, rozložení a podklady k daním." },
    { tab: "trades", e: "📒", h: "Obchody", p: "Uzavřené obchody každého brokera s analýzou a kalendářem. Dlaždice „Všechny transakce“ ukáže každý nákup, prodej a dividendu – s filtrem podle akcie a roku a stažením do Excelu." },
    { tab: "heat", e: "🌍", h: "Trh", p: "Mapa trhu (co dnes roste a klesá), sektory, kryptoměny a nákupy slavných investorů." },
    { tab: "dcf", e: "🎯", h: "Nástroje", p: "Odhad férové hodnoty akcie podle čísel firmy, AI analýzy a kalkulačky – třeba kolik budete mít za 20 let." },
    { tab: "community", e: "💬", h: "Komunita", p: "Chat s ostatními investory a portfolia, která se rozhodli sdílet. Vaše portfolio nikdo neuvidí, dokud ho sami nezveřejníte." },
    { tab: null, e: "🔔", h: "Upozornění a nastavení", p: "V detailu akcie si nastavíte „Hlídat cenu“ – zpráva přijde do telefonu. V menu účtu (vpravo nahoře) zapnete upozornění do telefonu, týdenní přehled e-mailem a tlačítkem ☀️ / 🌙 přepnete světlý nebo tmavý režim. Hodně štěstí při investování!" },
  ],
  en: [
    { tab: "home", e: "👋", h: "A quick tour", p: "In a minute I'll show you where everything is. The app behind this card switches by itself. You can skip any time – start it again from the account menu." },
    { tab: "home", e: "🏠", h: "Main page", p: "Your watchlist, the daily briefing with news about your stocks and what the market does. Tap a stock to open its detail – chart, company health, results and analyst ratings." },
    { tab: "dashboard", e: "📊", h: "My portfolio", p: "Upload a statement from your broker (XTB, Trading 212, Revolut, DEGIRO, Tastytrade, eToro…) and see all investments in one place: profit, dividends, allocation and tax data." },
    { tab: "trades", e: "📒", h: "Trades", p: "Closed trades of each broker with analysis and a calendar. The “All transactions” tile shows every buy, sale and dividend – filter by stock and year, download for Excel." },
    { tab: "heat", e: "🌍", h: "Market", p: "Market map (what rises and falls today), sectors, crypto and famous investors' buys." },
    { tab: "dcf", e: "🎯", h: "Tools", p: "Fair value estimate from the company's numbers, AI analyses and calculators." },
    { tab: "community", e: "💬", h: "Community", p: "Chat with other investors and portfolios they chose to share. Nobody sees yours unless you publish it." },
    { tab: null, e: "🔔", h: "Alerts and settings", p: "In a stock detail set “Price alert” – it comes to your phone. In the account menu (top right) turn on phone notifications, the weekly e-mail and switch light / dark mode with ☀️ / 🌙. Happy investing!" },
  ],
};

export default function AppTour({ lang, goTab, onClose }) {
  const steps = STEPS[lang === "en" ? "en" : "cz"];
  const [i, setI] = useState(0);
  const s = steps[i];
  const last = i === steps.length - 1;
  useEffect(() => { if (s.tab) goTab(s.tab); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowRight" && !last) setI(i + 1); if (e.key === "ArrowLeft" && i) setI(i - 1); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [i, last, onClose]);
  const cz = lang !== "en";
  return (
    <div className="tour" role="dialog" aria-modal="false" aria-label={cz ? sk("Prohlídka aplikace") : "App tour"}>
      <div className="tour-card">
        <div className="tour-top">
          <span className="tour-step">{i + 1} / {steps.length}</span>
          <button className="tour-x" onClick={onClose} aria-label={cz ? sk("Zavřít") : "Close"}>✕</button>
        </div>
        <h3><span className="tour-e">{s.e}</span> {sk(s.h)}</h3>
        <p>{sk(s.p)}</p>
        <div className="tour-dots">{steps.map((_, k) => <i key={k} className={k === i ? "on" : k < i ? "done" : ""} onClick={() => setI(k)} />)}</div>
        <div className="tour-act">
          {i === 0 ? <button className="btn secondary small" onClick={onClose}>{cz ? sk("Přeskočit") : "Skip"}</button>
            : <button className="btn secondary small" onClick={() => setI(i - 1)}>← {cz ? sk("Zpět") : "Back"}</button>}
          <button className="btn small" onClick={() => (last ? onClose() : setI(i + 1))}>{last ? (cz ? sk("Hotovo ✓") : "Done ✓") : i === 0 ? (cz ? sk("Začít →") : "Start →") : (cz ? sk("Další →") : "Next →")}</button>
        </div>
      </div>
    </div>
  );
}
