import { sk } from "../lib/tr.js";
// "Vítejte": a one-time welcome for a new account (shown once, remembered in the account → not again on other devices).
export default function Welcome({ lang, hasBrokers, onUpload, onDemo, onClose, onFeedback }) {
  const cz = lang !== "en";
  const items = cz ? [
    ["📊", sk("Moje portfolio"), sk("nahrajte výpis od brokera (XTB, Trading 212, Revolut, DEGIRO, Tastytrade, eToro) a uvidíte všechny investice na jednom místě – zisky, dividendy i podklady k daním.")],
    ["👑", sk("Watchlist"), sk("sledujte akcie, které vás zajímají, a nastavte si upozornění na cenu.")],
    ["🎯", sk("Odhad hodnoty"), sk("spočítejte si, kolik akcie podle čísel firmy skutečně stojí.")],
    ["🔔", sk("Upozornění do telefonu"), sk("na velké pohyby vašich akcií, výsledky firem i nákupy slavných investorů. Zapnete je v menu účtu vpravo nahoře.")],
    ["💬", sk("Komunita"), sk("společný chat s ostatními investory a portfolia, která se rozhodli sdílet.")],
  ] : [
    ["📊", "My portfolio", "upload a broker statement and see all your investments in one place – profits, dividends and tax data."],
    ["👑", "Watchlist", "follow the stocks you care about and set price alerts."],
    ["🎯", "Fair value", "estimate what a stock is really worth."],
    ["🔔", "Phone notifications", "big moves, earnings and famous investors' buys. Turn them on in the account menu."],
    ["💬", "Community", "a shared chat and portfolios people chose to share."],
  ];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card welcome" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2 style={{ fontSize: 20 }}>👋 {cz ? sk("Vítejte v Equity Analyzeru!") : "Welcome to Equity Analyzer!"}</h2>
          <button className="wl-x" onClick={onClose} aria-label={cz ? sk("Zavřít") : "Close"}>×</button>
        </div>
        <p>{cz ? sk("Jsme rádi, že jste tady. Aplikace je zdarma a pomůže vám mít přehled o všech vašich investicích. Co tu najdete:") : "Glad you're here. The app is free and keeps all your investments in one view. What's inside:"}</p>
        <ul className="welcome-list">
          {items.map(([ic, h, d]) => <li key={h}><span aria-hidden="true">{ic}</span><div><b>{h}</b> – {d}</div></li>)}
        </ul>
        <p className="muted small">{cz ? sk("Moc nás zajímá, co se vám líbí a co ne – napište nám to kdykoli přes 💬 vpravo nahoře nebo tlačítkem níže. Každou zprávu čteme. Vaše čísla vidíte jen vy. Aplikace neposkytuje investiční doporučení.") : "Tell us what you like and what you don't – any time via 💬 at the top right or the button below. Only you see your numbers. Not investment advice."}</p>
        <div className="welcome-btns">
          {!hasBrokers && <button className="btn" onClick={onUpload}>📄 {cz ? sk("Nahrát první výpis") : "Upload my first statement"}</button>}
          {!hasBrokers && <button className="btn secondary" onClick={onDemo}>👀 {cz ? sk("Nejdřív ukázkové portfolio") : "See a sample portfolio first"}</button>}
          <button className={`btn ${hasBrokers ? "" : "secondary"}`} onClick={onClose}>{cz ? (hasBrokers ? sk("Pojďme na to") : sk("Rozhlédnu se sám")) : (hasBrokers ? "Let's go" : "I'll look around")}</button>
        </div>
        {onFeedback && <button className="linkish welcome-fb" onClick={onFeedback}>💡 {cz ? sk("Napsat, co se mi líbí / nelíbí") : "Tell us what you like / don't"}</button>}
      </div>
    </div>
  );
}
