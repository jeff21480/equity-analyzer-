import { sk } from "../lib/tr.js";
// Privacy policy + terms of use, written to match what the app actually does.
// NOTE for the operator: have both texts reviewed by a lawyer before a public launch,
// and fill in the operator's identity (OPERATOR) once there is a trade licence / company.

const OPERATOR = {
  cz: "fyzická osoba – provozovatel aplikace (identifikační údaje doplníme před veřejným spuštěním)",
  en: "a private individual – the app operator (identification details will be added before the public launch)",
};
const UPDATED = "11. 12. 2026";

export function Privacy({ cz }) {
  return cz ? (
    <>
      <p className="muted small">{sk("Platné od ")}{UPDATED}</p>
      <h3>{sk("1. Kdo vaše údaje zpracovává")}</h3>
      <p>{sk("Správcem osobních údajů je ")}{sk(OPERATOR.cz)}{sk(". Kontaktovat nás můžete přes tlačítko 💬 „Napsat podpoře“ v aplikaci.")}</p>

      <h3>{sk("2. Jaké údaje zpracováváme a proč")}</h3>
      <ul>
        <li><b>{sk("Účet")}</b>{sk(" (jen pokud si ho vytvoříte): e-mail a heslo. Heslo ukládá poskytovatel přihlašování (Supabase) pouze v zašifrované podobě – nikdo ho nevidí. Účel: přihlášení a synchronizace mezi zařízeními. Právní základ: plnění smlouvy (podmínek použití).")}</li>
        <li><b>{sk("Data aplikace")}</b>{sk(": portfolio, obchody, watchlist, poznámky, upozornění, uložená ocenění a nastavení. Bez účtu zůstávají ")}<b>{sk("jen ve vašem prohlížeči")}</b>{sk(". S účtem se ukládají i do databáze, abyste je měli na všech zařízeních a o nic nepřišli. Právní základ: plnění smlouvy.")}</li>
        <li><b>{sk("Výpisy od brokerů")}</b>{sk(" (Excel, CSV, PDF) se zpracují ")}<b>{sk("přímo ve vašem prohlížeči")}</b>{sk(" – samotný soubor na náš server neodesíláme. Ukládají se jen z něj vypočtené pozice a obchody (viz výše).")}</li>
        <li><b>{sk("Zprávy podpoře")}</b>{sk(": text zprávy, případně e-mail pro odpověď a identifikátor účtu. Účel: vyřízení dotazu. Právní základ: oprávněný zájem odpovědět vám.")}</li>
        <li><b>{sk("Komunita")}</b>{sk(" (jen pokud do ní vstoupíte): přezdívka, ikona a zprávy v chatu. Pokud zapnete sdílení portfolia, i seznam akcií, jejich podíl v % a datum posledního nákupu – ")}<b>{sk("nikdy částky ani ceny")}</b>{sk(". Tyto údaje vidí ostatní přihlášení uživatelé. Sdílení i účast můžete kdykoli ukončit. Právní základ: plnění smlouvy.")}</li>
        <li><b>{sk("Upozornění do telefonu")}</b>{sk(" (jen pokud je zapnete): technický identifikátor zařízení pro doručení upozornění a přehled upozornění odeslaných za posledních 30 dní. Právní základ: plnění smlouvy.")}</li>
        <li><b>{sk("E-maily")}</b>{sk(": týdenní přehled portfolia posíláme jen tomu, kdo si ho v menu účtu zapne (a kdykoli ho vypne). Právní základ: souhlas.")}</li>
        <li><b>{sk("Pozvánky")}</b>{sk(": pokud se zaregistrujete přes odkaz od kamaráda, uložíme kód pozvánky, aby bylo vidět, kdo koho pozval. Právní základ: oprávněný zájem.")}</li>
        <li><b>{sk("Hlášení chyb a statistika používání")}</b>{sk(": když v aplikaci nastane chyba, uloží se její popis a místo, kde nastala (bez obsahu vašeho portfolia; čísla se v textu maskují). Dále sledujeme, které části aplikace se používají (název funkce, den a náhodný identifikátor – ne e-mail ani obsah portfolia), abychom věděli, co vylepšovat. Právní základ: oprávněný zájem.")}</li>
        <li><b>{sk("Technické záznamy")}</b>{sk(": při každém načtení stránky zpracovává hosting (Vercel) běžné technické údaje, např. IP adresu a typ prohlížeče, kvůli provozu a bezpečnosti. Právní základ: oprávněný zájem.")}</li>
      </ul>
      <p><b>{sk("Co vidí správce aplikace:")}</b>{sk(" seznam účtů (e-mail, datum registrace a posledního přihlášení, kteří brokeři jsou nahraní a počet pozic), zprávy podpoře, hlášení chyb a souhrnnou statistiku používání. Obsah vašeho portfolia (konkrétní akcie a částky) neprohlíží – vidí jen to, co sami sdílíte v Komunitě. O nové registraci dostává správce upozornění e-mailem.")}</p>
      <p>{sk("Nepoužíváme reklamní ani analytické cookies a nesledujeme vás napříč weby. Prohlížeč ukládá jen údaje nutné pro fungování aplikace (tzv. local storage) – například vaše portfolio a přihlášení.")}</p>

      <h3>{sk("3. Komu údaje předáváme")}</h3>
      <ul>
        <li><b>{sk("Supabase")}</b>{sk(" – přihlašování a databáze (servery v EU, Irsko).")}</li>
        <li><b>{sk("Vercel")}</b>{sk(" – hosting aplikace (americká společnost; předávání do USA probíhá podle standardních smluvních doložek EU).")}</li>
        <li><b>{sk("Resend")}</b>{sk(" – odesílání e-mailů (týdenní přehled, upozornění správci; americká společnost, standardní smluvní doložky EU).")}</li>
        <li><b>{sk("Služby pro doručení upozornění")}</b>{sk(" (Google, Apple, Mozilla – podle vašeho prohlížeče) doručují upozornění do zařízení; dostávají jen text upozornění a technický identifikátor.")}</li>
        <li><b>{sk("Poskytovatelé tržních dat")}</b>{sk(" (Twelve Data, Finnhub, Yahoo Finance, Financial Modeling Prep, CoinGecko, americká SEC, OpenFIGI) a ")}<b>{sk("Anthropic")}</b>{sk(" (AI rozbor firmy) dostávají od našeho serveru ")}<b>{sk("jen tickery akcií a veřejné údaje o firmách")}</b>{sk(" (např. AAPL), nikdy vaše osobní údaje ani obsah portfolia spojený s vámi. Loga firem a obrázky ke zprávám načítá váš prohlížeč přímo od jejich poskytovatelů, kteří přitom vidí vaši IP adresu.")}</li>
      </ul>
      <p>{sk("Údaje neprodáváme a nepoužíváme je k reklamě.")}</p>

      <h3>{sk("4. Jak dlouho údaje uchováváme")}</h3>
      <p>{sk("Údaje účtu a data aplikace do zrušení účtu. Zprávy podpoře do vyřízení, nejdéle 2 roky. Hlášení chyb a statistiku používání do jejich smazání správcem. Technické záznamy hostingu podle jeho pravidel (obvykle dny až týdny).")}</p>

      <h3>{sk("5. Vaše práva")}</h3>
      <p>{sk("Máte právo na přístup ke svým údajům, jejich opravu, výmaz, omezení zpracování, přenositelnost a právo vznést námitku. ")}<b>{sk("Účet i všechna data smažete sami")}</b>{sk(" v menu účtu → „Smazat účet“. Ostatní žádosti pošlete přes 💬. Můžete také podat stížnost u Úřadu pro ochranu osobních údajů (uoou.gov.cz).")}</p>

      <h3>{sk("6. Zabezpečení")}</h3>
      <p>{sk("Spojení je šifrované (HTTPS), každý uživatel má přístup jen ke svým datům (zabezpečení na úrovni databáze) a tajné klíče k datovým službám jsou jen na serveru.")}</p>
    </>
  ) : (
    <>
      <p className="muted small">Effective from {UPDATED}</p>
      <h3>1. Who processes your data</h3>
      <p>The controller is {OPERATOR.en}. Contact us via the 💬 “Contact support” button in the app.</p>
      <h3>2. What we process and why</h3>
      <ul>
        <li><b>Account</b> (only if you create one): e-mail and password, stored by our sign-in provider (Supabase) only in encrypted form. Purpose: sign-in and sync. Legal basis: contract.</li>
        <li><b>App data</b>: portfolio, trades, watchlist, notes, alerts, saved valuations, settings. Without an account they stay <b>only in your browser</b>; with an account they are also stored in our database. Legal basis: contract.</li>
        <li><b>Broker statements</b> are processed <b>in your browser</b> – the file itself is not sent to our server.</li>
        <li><b>Support messages</b>: the text, an optional reply e-mail and your account id. Legal basis: legitimate interest.</li>
        <li><b>Community</b> (only if you join): nickname, icon, chat messages and – if you turn sharing on – your stocks with their % weight and last purchase date (never amounts). Visible to other signed-in users.</li>
        <li><b>Phone notifications</b> (only if enabled): a technical device identifier and the notifications sent in the last 30 days.</li>
        <li><b>E-mails</b>: the weekly summary only if you turn it on (consent).</li>
        <li><b>Invitations</b>: the invitation code if you signed up via a friend's link.</li>
        <li><b>Error reports and usage statistics</b>: error descriptions (numbers masked, no portfolio content) and which app features are used (feature, day, random id). Legal basis: legitimate interest.</li>
        <li><b>Technical logs</b> by our hosting (Vercel), e.g. IP address and browser type, for operation and security. Legal basis: legitimate interest.</li>
      </ul>
      <p><b>What the app administrator sees:</b> the list of accounts (e-mail, sign-up and last sign-in date, which brokers are uploaded and the number of positions), support messages, error reports and aggregate usage. Not the contents of your portfolio, except what you share in the Community.</p>
      <p>No advertising or analytics cookies, no cross-site tracking. The browser only stores what the app needs to work (local storage).</p>
      <h3>3. Who receives data</h3>
      <ul>
        <li><b>Supabase</b> – sign-in and database (EU servers, Ireland).</li>
        <li><b>Vercel</b> – hosting (US company; transfers under EU standard contractual clauses).</li>
        <li><b>Resend</b> – e-mail delivery (US company, EU standard contractual clauses).</li>
        <li><b>Push services</b> (Google, Apple, Mozilla) deliver notifications to your device.</li>
        <li><b>Market data providers</b> (Twelve Data, Finnhub, Yahoo Finance, Financial Modeling Prep, CoinGecko, US SEC, OpenFIGI) and <b>Anthropic</b> (AI company write-up) receive <b>only ticker symbols and public company data</b> from our server, never your personal data. Company logos and news images are loaded by your browser directly from their providers, who see your IP address.</li>
      </ul>
      <p>We do not sell data or use it for advertising.</p>
      <h3>4. Retention</h3>
      <p>Account and app data until you delete the account; support messages until resolved, at most 2 years; hosting logs per the host's rules.</p>
      <h3>5. Your rights</h3>
      <p>Access, rectification, erasure, restriction, portability and objection. <b>Delete your account and all data yourself</b> in the account menu → “Delete account”. Other requests via 💬. You may complain to your data protection authority.</p>
      <h3>6. Security</h3>
      <p>Encrypted connection (HTTPS), database-level access rules (each user sees only their own data), data-provider keys only on the server.</p>
    </>
  );
}

export function Terms({ cz }) {
  return cz ? (
    <>
      <p className="muted small">{sk("Platné od ")}{UPDATED}</p>
      <h3>{sk("1. O aplikaci")}</h3>
      <p>{sk("Equity Analyzer je nástroj pro přehled vlastního portfolia a vzdělávání v oblasti investic. Provozuje ho ")}{sk(OPERATOR.cz)}{sk(". Aplikace je zatím ve zkušebním provozu (beta) a je zdarma.")}</p>

      <h3>{sk("2. Nejde o investiční doporučení")}</h3>
      <p><b>{sk("Nic v aplikaci není investiční doporučení, investiční poradenství ani nabídka k nákupu či prodeji cenných papírů.")}</b>{sk(" „Odhad hodnoty“, modely ocenění, hodnocení zdraví firmy, přehledy superinvestorů a insiderů i zprávy jsou jen informativní výpočty a přehledy z veřejných zdrojů. O svých investicích rozhodujete sami a na vlastní riziko. Investování je spojeno s rizikem ztráty; minulé výnosy nezaručují budoucí.")}</p>

      <h3>{sk("3. Data a jejich přesnost")}</h3>
      <p>{sk("Ceny a další údaje pocházejí od třetích stran (např. Twelve Data, Finnhub, SEC) a mohou být zpožděné, neúplné nebo chybné. Část údajů může být označena jako ukázková. Výpočty z výpisů brokerů závisí na formátu souboru – výsledky si vždy ověřte u svého brokera. Za správnost dat třetích stran neodpovídáme.")}</p>

      <h3>{sk("4. Váš účet")}</h3>
      <p>{sk("Účet je nepovinný. Odpovídáte za bezpečnost svého hesla. Účet můžete kdykoli zrušit v menu účtu – smažou se tím i vaše data.")}</p>

      <h3>{sk("5. Zakázané použití")}</h3>
      <p>{sk("Aplikaci nesmíte zneužívat: přetěžovat ji automatizovanými dotazy, obcházet zabezpečení, hromadně stahovat data, posílat spam přes formulář podpory nebo ji používat v rozporu se zákonem. Při porušení můžeme účet zablokovat.")}</p>

      <h3>{sk("6. Dostupnost a změny")}</h3>
      <p>{sk("Aplikaci poskytujeme „tak, jak je“, bez záruky nepřetržité dostupnosti. Funkce můžeme měnit, přidávat nebo ukončit. O podstatných změnách těchto podmínek vás informujeme v aplikaci.")}</p>

      <h3>{sk("7. Odpovědnost")}</h3>
      <p>{sk("V rozsahu, který dovoluje zákon, neodpovídáme za ztráty z investičních rozhodnutí ani za škody vzniklé z nedostupnosti aplikace nebo chyb v datech.")}</p>

      <h3>{sk("8. Rozhodné právo")}</h3>
      <p>{sk("Tyto podmínky se řídí právem České republiky. Osobní údaje zpracováváme podle Zásad ochrany osobních údajů.")}</p>
    </>
  ) : (
    <>
      <p className="muted small">Effective from {UPDATED}</p>
      <h3>1. About</h3>
      <p>Equity Analyzer is a tool for tracking your own portfolio and for investment education, operated by {OPERATOR.en}. It is in beta and free of charge.</p>
      <h3>2. Not investment advice</h3>
      <p><b>Nothing in the app is investment advice, a recommendation or an offer to buy or sell securities.</b> Fair price, valuation models, health scores, superinvestor and insider overviews and news are informational only. You decide and invest at your own risk; past performance does not guarantee future results.</p>
      <h3>3. Data accuracy</h3>
      <p>Prices and other data come from third parties (e.g. Twelve Data, Finnhub, SEC) and may be delayed, incomplete or wrong; some values may be marked as demo. Always verify statement-based results with your broker.</p>
      <h3>4. Your account</h3>
      <p>The account is optional. You are responsible for your password. You can delete the account and its data at any time.</p>
      <h3>5. Prohibited use</h3>
      <p>No automated overloading, circumventing security, bulk data scraping, spam via the support form or unlawful use. We may block accounts that break these rules.</p>
      <h3>6. Availability and changes</h3>
      <p>Provided “as is”, without a guarantee of availability. Features may change. We announce material changes to these terms in the app.</p>
      <h3>7. Liability</h3>
      <p>To the extent permitted by law, we are not liable for investment losses or for damage from unavailability or data errors.</p>
      <h3>8. Governing law</h3>
      <p>Czech law. Personal data is processed under the Privacy Policy.</p>
    </>
  );
}

export default function LegalModal({ doc, lang, onClose, onSwitch }) {
  const cz = lang !== "en";
  const title = doc === "privacy" ? (cz ? sk("Zásady ochrany osobních údajů") : "Privacy policy") : (cz ? sk("Podmínky použití") : "Terms of use");
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card legal-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2 style={{ fontSize: 18 }}>{title}</h2>
          <button className="wl-x" onClick={onClose} aria-label="×">×</button>
        </div>
        <div className="legal-body">{doc === "privacy" ? <Privacy cz={cz} /> : <Terms cz={cz} />}</div>
        <div className="legal-foot">
          <button className="link-btn" onClick={() => onSwitch(doc === "privacy" ? "terms" : "privacy")}>
            {doc === "privacy" ? (cz ? sk("Podmínky použití →") : "Terms of use →") : (cz ? sk("Zásady ochrany osobních údajů →") : "Privacy policy →")}
          </button>
        </div>
      </div>
    </div>
  );
}
