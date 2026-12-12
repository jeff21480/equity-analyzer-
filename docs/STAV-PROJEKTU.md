# Equity Analyzer – stav projektu a co je rozdělané

Poslední aktualizace: 12. 12. 2026

## Jak spolupracujeme
- Majitel aplikace komunikuje česky, diktuje hlasem a není programátor → vysvětlovat krok za krokem česky.
- Změny se dělají ve větvi `etapa-1-react`, na hlavní web (`main`, Vercel) jdou až po slově **„nahraj“**.
- Klíče a hesla (FIO_TOKEN, ANTHROPIC_API_KEY, …) patří jen do Vercelu → Settings → Environment Variables. Nikdy je neposílat do chatu.
- Po nasazení: aplikaci úplně zavřít a otevřít, nebo Ctrl+Shift+R.

## Hotovo (nasazeno)
- Slovenština (přepínač CZ / SK / EN).
- 📰 Ranní novinky: všední dny po 7:00 AI vybere důležité zprávy o akciích uživatele za noc (20:00–7:00).
- Oprava indexů DAX a Euro Stoxx 50.
- Úvodní stránka pro nové lidi: `/uvod`.
- 👑 Premium: 129 Kč / měsíc nebo 990 Kč / rok, placení QR kódem na Fio účet (zpráva `Premium EAP <kód>`).
  - Do 31. 12. 2026 je vše zdarma (beta). Od 1. 1. 2027 se samo zamkne pro lidi bez Premium:
    stahování daňových podkladů (PDF, Excel), Ranní novinky, neomezené odhady férové ceny.
  - Premium obsahuje 10 AI analýz měsíčně.
  - Hloubková analýza se platí zvlášť: 99 Kč, pro členy Premium 69 Kč.
  - Správa aplikace: u každého uživatele „👑 Premium do …“ a tlačítka +1 měsíc / +1 rok / −1 měsíc.
- Ve Vercelu je nastavené `DEEP_PAY_ACCOUNT` (číslo účtu) – QR kód se zobrazuje.

## Rozdělané / čeká na majitele
1. **FIO_TOKEN** (aby se platby ověřovaly samy, tlačítko „Zaplatil jsem – ověřit platbu“):
   - internetové bankovnictví Fio je zablokované (špatné heslo) → v pondělí zavolat na infolinku Fio
     (číslo ve Smartbankingu: Moje Fio → Kontakty) a nechat odblokovat;
   - pak na ib.fio.cz → Nastavení → API → Přidat nový token, oprávnění „Pouze sledovat účet“;
   - token vložit do Vercelu jako `FIO_TOKEN` (Secret) a dát Redeploy.
   - Do té doby: platbu najít ve Smartbankingu a Premium zapnout ručně ve Správě aplikace.
2. V prosinci oznámit uživatelům, že od ledna začíná Premium (případně prvním uživatelům darovat měsíc zdarma).
3. Zkontrolovat v pondělí ráno, jestli se objevily Ranní novinky.
4. Krypto sekce – čeká se na ukázkový export z burzy.
5. Google Play – návod v `docs/google-play/NAVOD.md`; doplnit údaje provozovatele do privacy.html a terms.html,
   v aplikaci z Google Play skrýt placení, opravit `public/.well-known/assetlinks.json`.
6. Volitelně: zapnout dvoufázové ověření (2FA) ve Vercelu.
