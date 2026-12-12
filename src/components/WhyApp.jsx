import { sk } from "../lib/tr.js";
// Short "why use this app instead of just my broker" list – shown to visitors before they sign in.
const POINTS_CZ = [
  ["🧩", "Všichni brokeři na jednom místě", "XTB, Trading 212, DEGIRO, eToro, Revolut… – celé portfolio dohromady v korunách."],
  ["💰", "Skutečný výsledek", "zisk po poplatcích a měnové konverzi a srovnání s indexem S&P 500."],
  ["⚖️", "Je akcie levná, nebo drahá?", "odhad férové hodnoty a nákupní ceny, kterou broker neukáže."],
  ["🧾", "Daně bez starostí", "podklady pro daňové přiznání, časový test 3 let a dividendy."],
  ["📅", "Dividendy a výsledky firem", "kdy a kolik vám přijde a kdy firmy hlásí výsledky."],
  ["🔔", "Hlídá za vás", "upozorní na vaši cenu, velký pohyb akcie nebo trhu."],
  ["🦉", "Co kupují slavní investoři", "nákupy Buffetta a dalších superinvestorů."],
];
const POINTS_EN = [
  ["🧩", "All brokers in one place", "XTB, Trading 212, DEGIRO, eToro, Revolut… – one portfolio."],
  ["💰", "Your real result", "profit after fees and FX, compared with the S&P 500."],
  ["⚖️", "Cheap or expensive?", "fair value and a buy price your broker won't show."],
  ["🧾", "Taxes made easy", "tax return data, 3-year holding test, dividends."],
  ["📅", "Dividends & earnings", "when and how much you get paid."],
  ["🔔", "Watches for you", "alerts on your price and big moves."],
  ["🦉", "What famous investors buy", "Buffett and other superinvestors."],
];

export default function WhyApp({ lang, compact = false }) {
  const cz = lang !== "en";
  return (
    <div className={`why-app ${compact ? "compact" : ""}`}>
      <div className="why-head">{cz ? sk("Proč tahle aplikace, když mám brokera?") : "Why this app if I have a broker?"}</div>
      <ul>
        {(cz ? sk(POINTS_CZ) : POINTS_EN).map(([i, b, t]) => (
          <li key={b}><span className="why-i">{i}</span><span><b>{b}</b> – {t}</span></li>
        ))}
      </ul>
      <div className="why-foot">{cz ? sk("Zdarma a česky. Broker slouží k nákupu – tahle aplikace k tomu, abyste věděli, co a kdy koupit.") : "Free. Your broker executes trades – this app helps you decide."}</div>
    </div>
  );
}
