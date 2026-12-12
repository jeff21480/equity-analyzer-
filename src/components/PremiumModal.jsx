// "👑 Premium": what is free and what Premium adds, with prices. During the beta everything is free
// (nothing is locked yet); payments and locks come in a later step.
import { sk } from "../lib/tr.js";

export const PREMIUM_PRICE = { month: 129, year: 990 };

const FREE_CZ = [
  "Portfolio od všech brokerů v korunách",
  "Zisk, uzavřené obchody, srovnání s S&P 500",
  "Dividendy a kalendář výplat",
  "Časový test 3 roky a limit 100 000 Kč",
  "Watchlist a upozornění na cenu",
  "5 uložených odhadů férové ceny",
  "1 AI analýza akcie na vyzkoušení",
  "Komunita investorů",
];
const PRO_CZ = [
  "Podklady k daňovému přiznání (PDF a Excel, přílohy č. 2 a 4)",
  "📰 Ranní novinky o vašich akciích",
  "AI analýzy akcií – 10 měsíčně",
  "Neomezené odhady férové ceny",
  "Přednostní podpora",
];
const FREE_EN = ["Portfolio from all brokers in one place", "Profit, closed trades, S&P 500 comparison", "Dividends and payout calendar", "3-year tax test and the CZK 100,000 limit", "Watchlist and price alerts", "5 saved fair-value estimates", "1 AI stock analysis to try", "Investor community"];
const PRO_EN = ["Tax return documents (PDF and Excel)", "📰 Morning news about your stocks", "AI stock analyses – 10 a month", "Unlimited fair-value estimates", "Priority support"];

export default function PremiumModal({ lang, onClose }) {
  const cz = lang !== "en";
  const free = cz ? FREE_CZ.map((x) => sk(x)) : FREE_EN;
  const pro = cz ? PRO_CZ.map((x) => sk(x)) : PRO_EN;
  const fmt = (n) => n.toLocaleString(cz ? sk("cs-CZ") : "en-GB");
  const save = Math.round((1 - PREMIUM_PRICE.year / (PREMIUM_PRICE.month * 12)) * 100);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card premium-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2 style={{ fontSize: 19 }}>👑 Premium</h2>
          <button className="wl-x" onClick={onClose} aria-label="×">×</button>
        </div>
        <div className="pm-beta">🎉 {cz ? sk("Během zkušebního provozu (beta) máte všechny funkce Premium zdarma.") : "During the beta all Premium features are free."}</div>
        <div className="pm-plans">
          <div className="pm-plan">
            <h3>{cz ? sk("Zdarma") : "Free"}</h3>
            <div className="pm-price">0 {cz ? "Kč" : "CZK"}</div>
            <ul>{free.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
          <div className="pm-plan pro">
            <h3>👑 Premium</h3>
            <div className="pm-price">{fmt(PREMIUM_PRICE.month)} {cz ? "Kč" : "CZK"} <small>/ {cz ? sk("měsíc") : "month"}</small></div>
            <div className="muted small">{cz ? sk`nebo ${fmt(PREMIUM_PRICE.year)} Kč ročně (ušetříte ${save} %)` : `or ${fmt(PREMIUM_PRICE.year)} CZK a year (save ${save} %)`}</div>
            <ul>
              <li><b>{cz ? sk("Vše ze Zdarma, navíc:") : "Everything in Free, plus:"}</b></li>
              {pro.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
        </div>
        <p className="muted small" style={{ margin: "10px 0 0" }}>🔬 {cz ? sk("Hloubková analýza (podrobný rozbor firmy ve více krocích) není součástí Premium – platí se zvlášť: 99 Kč, pro členy Premium 69 Kč (po skončení bety).") : "The in-depth analysis is not part of Premium – it is paid separately: CZK 99, CZK 69 for Premium members (after the beta)."}</p>
        <p className="muted tiny" style={{ margin: "6px 0 0" }}>{cz ? sk("Placení spustíme po skončení bety – včas vám dáme vědět. Premium podpoří další vývoj aplikace.") : "Payments start after the beta – we will let you know in time."}</p>
        <a className="link-btn" href="/uvod" target="_blank" rel="noopener noreferrer" style={{ display: "inline-block", marginTop: 8, padding: 0 }}>{cz ? sk("Co všechno aplikace umí →") : "What the app can do →"}</a>
      </div>
    </div>
  );
}
