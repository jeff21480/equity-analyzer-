// Privacy policy + terms of use, written to match what the app actually does.
// NOTE for the operator: have both texts reviewed by a lawyer before a public launch,
// and fill in the operator's identity (OPERATOR) once there is a trade licence / company.

const OPERATOR = {
  cz: "fyzická osoba – provozovatel aplikace (identifikační údaje doplníme před veřejným spuštěním)",
  en: "a private individual – the app operator (identification details will be added before the public launch)",
};
const UPDATED = "30. 11. 2026";

function Privacy({ cz }) {
  return cz ? (
    <>
      <p className="muted small">Platné od {UPDATED}</p>
      <h3>1. Kdo vaše údaje zpracovává</h3>
      <p>Správcem osobních údajů je {OPERATOR.cz}. Kontaktovat nás můžete přes tlačítko 💬 „Napsat podpoře“ v aplikaci.</p>

      <h3>2. Jaké údaje zpracováváme a proč</h3>
      <ul>
        <li><b>Účet</b> (jen pokud si ho vytvoříte): e-mail a heslo. Heslo ukládá poskytovatel přihlašování (Supabase) pouze v zašifrované podobě – nikdo ho nevidí. Účel: přihlášení a synchronizace mezi zařízeními. Právní základ: plnění smlouvy (podmínek použití).</li>
        <li><b>Data aplikace</b>: portfolio, obchody, watchlist, poznámky, upozornění, uložená ocenění a nastavení. Bez účtu zůstávají <b>jen ve vašem prohlížeči</b>. S účtem se ukládají i do databáze, abyste je měli na všech zařízeních a o nic nepřišli. Právní základ: plnění smlouvy.</li>
        <li><b>Výpisy od brokerů</b> (Excel, CSV, PDF) se zpracují <b>přímo ve vašem prohlížeči</b> – samotný soubor na náš server neodesíláme. Ukládají se jen z něj vypočtené pozice a obchody (viz výše).</li>
        <li><b>Zprávy podpoře</b>: text zprávy, případně e-mail pro odpověď a identifikátor účtu. Účel: vyřízení dotazu. Právní základ: oprávněný zájem odpovědět vám.</li>
        <li><b>Technické záznamy</b>: při každém načtení stránky zpracovává hosting (Vercel) běžné technické údaje, např. IP adresu a typ prohlížeče, kvůli provozu a bezpečnosti. Právní základ: oprávněný zájem.</li>
      </ul>
      <p>Nepoužíváme reklamní ani analytické cookies a nesledujeme vás napříč weby. Prohlížeč ukládá jen údaje nutné pro fungování aplikace (tzv. local storage) – například vaše portfolio a přihlášení.</p>

      <h3>3. Komu údaje předáváme</h3>
      <ul>
        <li><b>Supabase</b> – přihlašování a databáze (servery v EU, Irsko).</li>
        <li><b>Vercel</b> – hosting aplikace (americká společnost; předávání do USA probíhá podle standardních smluvních doložek EU).</li>
        <li><b>Poskytovatelé tržních dat</b> (Twelve Data, Finnhub, americká SEC, OpenFIGI) dostávají od našeho serveru <b>jen tickery akcií</b> (např. AAPL), nikdy vaše osobní údaje ani obsah portfolia spojený s vámi. Loga firem a obrázky ke zprávám načítá váš prohlížeč přímo od jejich poskytovatelů, kteří přitom vidí vaši IP adresu.</li>
      </ul>
      <p>Údaje neprodáváme a nepoužíváme je k reklamě.</p>

      <h3>4. Jak dlouho údaje uchováváme</h3>
      <p>Údaje účtu a data aplikace do zrušení účtu. Zprávy podpoře do vyřízení, nejdéle 2 roky. Technické záznamy hostingu podle jeho pravidel (obvykle dny až týdny).</p>

      <h3>5. Vaše práva</h3>
      <p>Máte právo na přístup ke svým údajům, jejich opravu, výmaz, omezení zpracování, přenositelnost a právo vznést námitku. <b>Účet i všechna data smažete sami</b> v menu účtu → „Smazat účet“. Ostatní žádosti pošlete přes 💬. Můžete také podat stížnost u Úřadu pro ochranu osobních údajů (uoou.gov.cz).</p>

      <h3>6. Zabezpečení</h3>
      <p>Spojení je šifrované (HTTPS), každý uživatel má přístup jen ke svým datům (zabezpečení na úrovni databáze) a tajné klíče k datovým službám jsou jen na serveru.</p>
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
        <li><b>Technical logs</b> by our hosting (Vercel), e.g. IP address and browser type, for operation and security. Legal basis: legitimate interest.</li>
      </ul>
      <p>No advertising or analytics cookies, no cross-site tracking. The browser only stores what the app needs to work (local storage).</p>
      <h3>3. Who receives data</h3>
      <ul>
        <li><b>Supabase</b> – sign-in and database (EU servers, Ireland).</li>
        <li><b>Vercel</b> – hosting (US company; transfers under EU standard contractual clauses).</li>
        <li><b>Market data providers</b> (Twelve Data, Finnhub, US SEC, OpenFIGI) receive <b>only ticker symbols</b> from our server, never your personal data. Company logos and news images are loaded by your browser directly from their providers, who see your IP address.</li>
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

function Terms({ cz }) {
  return cz ? (
    <>
      <p className="muted small">Platné od {UPDATED}</p>
      <h3>1. O aplikaci</h3>
      <p>Equity Analyzer je nástroj pro přehled vlastního portfolia a vzdělávání v oblasti investic. Provozuje ho {OPERATOR.cz}. Aplikace je zatím ve zkušebním provozu (beta) a je zdarma.</p>

      <h3>2. Nejde o investiční doporučení</h3>
      <p><b>Nic v aplikaci není investiční doporučení, investiční poradenství ani nabídka k nákupu či prodeji cenných papírů.</b> „Odhad hodnoty“, modely ocenění, hodnocení zdraví firmy, přehledy superinvestorů a insiderů i zprávy jsou jen informativní výpočty a přehledy z veřejných zdrojů. O svých investicích rozhodujete sami a na vlastní riziko. Investování je spojeno s rizikem ztráty; minulé výnosy nezaručují budoucí.</p>

      <h3>3. Data a jejich přesnost</h3>
      <p>Ceny a další údaje pocházejí od třetích stran (např. Twelve Data, Finnhub, SEC) a mohou být zpožděné, neúplné nebo chybné. Část údajů může být označena jako ukázková. Výpočty z výpisů brokerů závisí na formátu souboru – výsledky si vždy ověřte u svého brokera. Za správnost dat třetích stran neodpovídáme.</p>

      <h3>4. Váš účet</h3>
      <p>Účet je nepovinný. Odpovídáte za bezpečnost svého hesla. Účet můžete kdykoli zrušit v menu účtu – smažou se tím i vaše data.</p>

      <h3>5. Zakázané použití</h3>
      <p>Aplikaci nesmíte zneužívat: přetěžovat ji automatizovanými dotazy, obcházet zabezpečení, hromadně stahovat data, posílat spam přes formulář podpory nebo ji používat v rozporu se zákonem. Při porušení můžeme účet zablokovat.</p>

      <h3>6. Dostupnost a změny</h3>
      <p>Aplikaci poskytujeme „tak, jak je“, bez záruky nepřetržité dostupnosti. Funkce můžeme měnit, přidávat nebo ukončit. O podstatných změnách těchto podmínek vás informujeme v aplikaci.</p>

      <h3>7. Odpovědnost</h3>
      <p>V rozsahu, který dovoluje zákon, neodpovídáme za ztráty z investičních rozhodnutí ani za škody vzniklé z nedostupnosti aplikace nebo chyb v datech.</p>

      <h3>8. Rozhodné právo</h3>
      <p>Tyto podmínky se řídí právem České republiky. Osobní údaje zpracováváme podle Zásad ochrany osobních údajů.</p>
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
  const title = doc === "privacy" ? (cz ? "Zásady ochrany osobních údajů" : "Privacy policy") : (cz ? "Podmínky použití" : "Terms of use");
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
            {doc === "privacy" ? (cz ? "Podmínky použití →" : "Terms of use →") : (cz ? "Zásady ochrany osobních údajů →" : "Privacy policy →")}
          </button>
        </div>
      </div>
    </div>
  );
}
