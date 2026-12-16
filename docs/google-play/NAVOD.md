# Equity Analyzer → Google Play: návod krok za krokem

Aplikace se do Obchodu Play dává jako **„TWA“**, tedy obal kolem webu. Aplikace v telefonu otevře
https://equity-analyzer-omega.vercel.app na celou obrazovku, bez adresního řádku. Všechno, co nahrajeme
na web, se proto v aplikaci z Obchodu objeví hned. Nový balíček do Obchodu je potřeba jen výjimečně.

Připravené soubory v této složce:

- `feature-graphic-1024x500.png` – banner do Obchodu (povinný)
- `icon-512.png` – ikona aplikace 512 × 512 (povinná)
- texty do Obchodu a odpovědi do formulářů najdete níže

Adresy, které Google chce (už fungují po nahrání na web):

- Zásady ochrany osobních údajů: https://equity-analyzer-omega.vercel.app/privacy.html
- Jak smazat účet: https://equity-analyzer-omega.vercel.app/delete-account.html

---

## Krok 0 – než začnete (důležité rozhodnutí)

**Vlastní doména?** Aplikace v Obchodě bude navždy svázaná s adresou webu. Teď je to
`equity-analyzer-omega.vercel.app`. Pokud chcete časem vlastní adresu (např. `equityanalyzer.cz`, stojí
kolem 200–300 Kč ročně), je nejlepší ji pořídit **před** prvním nahráním. Později by se aplikace
v Obchodě musela přebalit. Není to nutné, jde to i s adresou od Vercelu.

**Údaje o provozovateli.** V zásadách ochrany osobních údajů je zatím „identifikační údaje doplníme
před veřejným spuštěním“. Před zveřejněním v Obchodě tam musí být jméno (nebo firma) a kontaktní
e-mail. Pošlete mi je a doplním je. Stejné údaje stejně uvidí lidé v Obchodě u aplikace.

## Krok 1 – vývojářský účet Google Play (dělá majitel)

1. Otevřete https://play.google.com/console a přihlaste se svým účtem Google.
2. Zvolte **osobní účet** (Personal), zaplaťte jednorázový poplatek **25 $** a ověřte totožnost
   (občanský průkaz, telefon). Ověření trvá obvykle pár dní.

## Krok 2 – balíček aplikace přes PWABuilder

1. Otevřete https://www.pwabuilder.com, vložte adresu `https://equity-analyzer-omega.vercel.app` a klikněte **Start**.
2. Klikněte **Package For Stores → Android → Generate Package**. V nastavení vyplňte:
   - **Package ID:** `cz.equityanalyzer.app` (už nikdy nejde změnit)
   - **Start URL:** `/?source=play` (podle toho aplikace pozná, že běží z Obchodu Play, a nenabízí v ní placení)
   - **App name:** `Equity Analyzer`, **Short name:** `Equity`
   - **Signing key:** `Create new`, vyplňte jméno a heslo (heslo si zapište!)
   - ostatní nechte, jak je
3. Stáhněte ZIP. Je v něm:
   - soubor `.aab` – ten se nahrává do Obchodu
   - `signing.keystore` a `signing-key-info.txt` – **podpisový klíč**
   - `assetlinks.json`

> ⚠️ **Podpisový klíč a heslo si bezpečně uložte** (např. na flashku a do cloudu).
> Bez nich už nejde aplikaci v Obchodě nikdy aktualizovat. Klíč nikomu neposílejte.

4. **Pošlete mi obsah souboru `assetlinks.json`.** Je v něm jen veřejný otisk (SHA-256), nic tajného.
   Nahraju ho na web na adresu `/.well-known/assetlinks.json`. Díky tomu se aplikace otevře bez adresního řádku.

## Krok 3 – aplikace v Play Console

1. **Vytvořit aplikaci:** název `Equity Analyzer`, výchozí jazyk čeština, **Aplikace**, **Zdarma**.
2. **Interní / Uzavřené testování → Vytvořit verzi:** nahrajte soubor `.aab`.
   Google nabídne **Podepisování aplikací Google Play**: přijměte.
3. Po nahrání najdete v **Testování a vydání → Integrita aplikace → Podepisování aplikací** položku
   „Certifikát podpisového klíče aplikace“ s **otiskem SHA-256**. **Pošlete mi ho taky.**
   Přidám ho do `assetlinks.json` vedle otisku z PWABuilderu. Bez něj by aplikace
   stažená z Obchodu ukazovala nahoře adresní řádek.

## Krok 4 – testování (povinné pro nové osobní účty)

Google u nových osobních účtů vyžaduje **uzavřený test: aspoň 12 testerů, kteří mají aplikaci
14 dní po sobě nainstalovanou**. Teprve potom jde požádat o zveřejnění pro všechny.

1. **Uzavřené testování → Testeři:** vytvořte seznam e-mailů (účty Google testerů).
2. Testerům pošlete odkaz na připojení k testu (Play Console ho ukáže). Testeři se přihlásí a aplikaci nainstalují z Obchodu.
3. Kdo může testovat: noví uživatelé aplikace, kamarádi, rodina. Každý potřebuje Android a účet Google.
4. Po 14 dnech: **Produkce → Požádat o přístup k produkční verzi**. Google se zeptá, jak test proběhl.

## Krok 5 – Hlavní záznam v Obchodě (texty a obrázky)

**Název (max. 30 znaků):**

```
Equity Analyzer
```

**Krátký popis (max. 80 znaků):**

```
Portfolio od všech brokerů v korunách, dividendy, podklady k daním a watchlist.
```

**Úplný popis:**

```
Equity Analyzer je český přehled vašich investic. Nahrajte výpis od brokera a uvidíte všechny akcie, ETF i kryptoměny na jednom místě – v korunách, s opravdovým ziskem po poplatcích a měnové konverzi.

📊 MOJE PORTFOLIO
• Výpisy od XTB, Trading 212, Revolut (akcie i kryptoměny), Fio e-Broker, DEGIRO, Tastytrade a eToro – všechny účty dohromady
• Hodnota, zisk a ztráta, uzavřené obchody, srovnání s indexem S&P 500
• Vývoj portfolia v čase („Cesta portfolia“)

💸 DIVIDENDY
• Kolik a kdy vám přijde, dividendový výnos portfolia
• Upozornění, když máte nárok na dividendu nebo když je na cestě

🧾 DANĚ (ČR)
• Časový test 3 roky – které akcie už můžete prodat bez daně
• Hlídání limitu 100 000 Kč za rok
• Podklady k daňovému přiznání: prodeje (příloha č. 2) a zahraniční dividendy po státech (příloha č. 4) včetně odhadu daně k doplacení
• Kryptoměny podle pravidel od roku 2025 (vlastní limit 100 000 Kč a časový test)
• Stažení do PDF a Excelu, daňový archiv po letech

👑 WATCHLIST A UPOZORNĚNÍ
• Sledované akcie, cenové hranice a nákupní ceny
• Upozornění do telefonu na velké pohyby, výsledky firem a nákupy slavných investorů

🎯 ODHAD HODNOTY
• Odhad férové ceny akcie z čísel firmy (DCF a další modely)
• Zdraví firmy, růst, zadlužení a ziskovost přehledně

💬 KOMUNITA
• Společný chat investorů
• Portfolia, která se ostatní rozhodli sdílet (jen v %, nikdy částky)

🔒 SOUKROMÍ
• Výpisy se zpracují přímo ve vašem zařízení
• Vaše čísla vidíte jen vy, žádná reklama, data neprodáváme
• Účet i všechna data můžete kdykoli smazat

🤖 AI ROZBORY FIREM
• Čím se firma zabývá, nové zakázky, výsledky a výhled – česky a srozumitelně
• Ranní novinky o vašich akciích, předburzovní ceny amerických akcií

Základ aplikace je zdarma. Rozšířené funkce (podklady k daním, AI analýzy, ranní novinky) jsou součástí Premium. Nejde o investiční doporučení – slouží k přehledu a vzdělávání. Daňové výpočty jsou orientační.
```

**Obrázky:**

- Ikona: `icon-512.png`
- Hlavní obrázek (banner): `feature-graphic-1024x500.png`
- **Snímky obrazovky telefonu (min. 2, ideálně 4–6):** nejlepší je vyfotit je přímo v telefonu
  v nainstalované aplikaci. Aby nebyla vidět vaše čísla, zapněte nahoře **👁 (skrýt částky)**
  nebo použijte **Ukázkové portfolio**. Doporučené obrazovky: Watchlist, Moje portfolio,
  Dividendy, Daně, Odhad hodnoty, Komunita.

**Kategorie:** Finance. **Kontaktní e-mail:** váš e-mail pro uživatele (povinný, bude veřejně vidět v Obchodě).

## Platby v aplikaci z Obchodu Play

Google chce, aby se digitální věci (Premium, hloubková analýza) v aplikacích z Obchodu Play platily
přes platby Googlu. Aplikace proto ve verzi z Obchodu Play **placení nenabízí**: nejsou tam ceny,
QR platba ani tlačítko „Prodloužit“. Premium koupené na webu je vázané na účet, takže se v aplikaci
z Obchodu odemkne samo. Ve formulářích Googlu tedy uveďte, že aplikace **neprodává digitální obsah**.

## Krok 6 – formuláře „Obsah aplikace“

| Formulář | Co vyplnit |
|---|---|
| Zásady ochrany osobních údajů | `https://equity-analyzer-omega.vercel.app/privacy.html` |
| Přístup k aplikaci | **Celá aplikace nebo její část je omezená** → vytvořte testovací účet (e-mail + heslo) a zadejte ho, aby se recenzent Google mohl přihlásit |
| Reklamy | **Ne, aplikace neobsahuje reklamy** |
| Hodnocení obsahu | Dotazník: kategorie „Všechny ostatní typy aplikací“; násilí, sex, hazard: **ne**; komunikace mezi uživateli: **ano** (chat v Komunitě) |
| Cílová skupina | **18 a více let** |
| Zpravodajská aplikace | **Ne** |
| Finanční funkce | Aplikace **nenabízí** půjčky, obchodování ani platby. Vyberte, že nemá žádné z uvedených finančních funkcí (jde jen o přehled portfolia) |
| Zdravotní aplikace / vládní aplikace | **Ne** |
| Smazání účtu | Ano, uživatelé si účet mohou vytvořit. Adresa: `https://equity-analyzer-omega.vercel.app/delete-account.html` |

### Zabezpečení dat (Data safety)

- **Shromažďuje aplikace data?** Ano. **Sdílí je s třetími stranami?** Ne
  (služby jako hosting a databáze zpracovávají data jen naším jménem, to se za sdílení nepočítá).
- **Jsou data šifrovaná při přenosu?** Ano. **Mohou uživatelé požádat o smazání?** Ano.

Zaškrtněte tyto typy dat. U všech: **shromažďováno, nesdíleno, ne dočasně**:

| Typ dat | Povinné? | Účel |
|---|---|---|
| Osobní údaje → **E-mailová adresa** | povinné pro účet | Funkčnost aplikace, Správa účtu, Komunikace (týdenní e-mail, jen když ho uživatel zapne) |
| Finanční údaje → **Jiné finanční údaje** (portfolio, obchody, dividendy z výpisů) | volitelné | Funkčnost aplikace |
| Zprávy → **Jiné zprávy v aplikaci** (chat Komunity, zprávy podpoře) | volitelné | Funkčnost aplikace, Podpora |
| Fotky a videa | – | **nezaškrtávat** (ikona účtu je kreslená, ne fotka) |
| Aktivita v aplikaci → **Interakce s aplikací** (které části se používají) | povinné | Analytika |
| Aktivita v aplikaci → **Jiný obsah vytvořený uživatelem** (poznámky, watchlist) | volitelné | Funkčnost aplikace |
| Informace o aplikaci a výkonu → **Diagnostika / protokoly o selhání** (hlášení chyb) | povinné | Analytika, Funkčnost aplikace |
| ID zařízení nebo jiná ID → **ID zařízení nebo jiná ID** (pro upozornění do telefonu) | volitelné | Funkčnost aplikace |

## Co dělám já a co vy

| Kdo | Úkol | Stav |
|---|---|---|
| já | Zásady ochrany osobních údajů na vlastní adrese, stránka o mazání účtu | ✅ hotovo |
| já | Manifest aplikace (popis, kategorie, jazyk) | ✅ hotovo |
| já | Banner 1024×500, ikona 512, texty, odpovědi do formulářů | ✅ hotovo |
| vy | Rozhodnutí o vlastní doméně (volitelné) | ⏳ |
| vy | Jméno a e-mail provozovatele → já je doplním do zásad | ⏳ |
| vy | Účet Google Play (25 $) | ⏳ |
| vy | Balíček v PWABuilderu, uložit klíč, poslat mi `assetlinks.json` | ⏳ |
| já | Nahrát `assetlinks.json` na web | ⏳ po vašem souboru |
| vy | Nahrát `.aab`, poslat mi otisk SHA-256 z Play Console | ⏳ |
| vy | 12 testerů na 14 dní, pak žádost o produkci | ⏳ |
