// Broker registry. `status: "ready"` = statement import works,
// "soon" = listed but the parser still needs a sample statement.
// The readers themselves are loaded on demand (see parsers.js) – the app starts faster.
let P = null;
export const loadParsers = async () => (P ||= await import("./parsers.js"));
const lazy = (name) => (...a) => {
  if (!P) throw new Error("Čtečka výpisů se ještě nenačetla – zkuste to prosím znovu");
  return P[name](...a);
};
const parseXtb = lazy("parseXtb"), parseRevolutPdf = lazy("parseRevolutPdf"), parseTrading212 = lazy("parseTrading212"),
  mergeT212Sheets = lazy("mergeT212Sheets"), t212Raw = lazy("t212Raw"), combineT212 = lazy("combineT212"), parseEtoro = lazy("parseEtoro"),
  parseRevolutCsv = lazy("parseRevolutCsv"), parseRevolutCryptoPdf = lazy("parseRevolutCryptoPdf"), parseRevolutCryptoSheets = lazy("parseRevolutCryptoSheets"), parseDegiroPdf = lazy("parseDegiroPdf"),
  parseTastytradePdf = lazy("parseTastytradePdf"), combineTastyAll = lazy("combineTastyAll"), parseFioPdf = lazy("parseFioPdf"),
  combineFioStatements = lazy("combineFioStatements"), parseErstePdf = lazy("parseErstePdf");

export const BROKERS = [
  { id: "xtb", name: "XTB", status: "ready", formats: ".xlsx", parse: parseXtb,
    years: { cz: "Celou historii stáhnete jedním souborem: v xStation → Historie účtu nastavte období od založení účtu (např. 1. 1. 2020) do dneška a dejte Exportovat. Chcete-li doplnit starší roky k už nahranému výpisu, stáhněte soubor za starší období a nahrajte ho také – uzavřené obchody se přičtou a nic se nezdvojí.", en: "Download the whole history in one file: in xStation → Account history set the period from account opening to today and Export. To add older years later, export the older period and upload it too – closed trades are added, nothing is doubled." },
    steps: { cz: ["Otevřete xStation 5 na počítači (xstation5.xtb.com) – v mobilní aplikaci export nejde.", "Vlevo dole klikněte na „Historie účtu“ (Account history).", "Nahoře zvolte období – ideálně od založení účtu do dneška.", "Klikněte na „Exportovat“ (Export) → formát Excel (.xlsx).", "Zde v aplikaci klikněte na „Nahrát výpis“ u XTB a vyberte stažený soubor."], en: ["Open xStation 5 on a computer (xstation5.xtb.com) – export is not available in the mobile app.", "Bottom left click “Account history”.", "Choose the period at the top – ideally from account opening until today.", "Click “Export” → Excel (.xlsx).", "Here in the app tap “Upload statement” next to XTB and pick the file."] },
    howto: { cz: "xStation → Moje účty / Historie → Exportovat výpis (Excel).", en: "xStation → My accounts / History → Export statement (Excel)." } },
  { id: "trading212", name: "Trading 212", status: "ready", formats: ".csv", parse: parseTrading212, combine: combineT212,
    years: { cz: "Trading 212 vyexportuje najednou obvykle jen 1 rok. Udělejte proto export za každý rok zvlášť (např. 2022, 2023, 2024, 2025, 2026). Soubory můžete nahrát všechny najednou (na počítači držte Ctrl), ale i postupně – aplikace si dřív nahrané roky pamatuje a vždy je spojí do jedné historie. Stačí kdykoli kliknout „Nahrát nový výpis Trading 212“ a přidat další rok.", en: "Trading 212 usually exports 1 year at a time. Export each year separately. Upload them all at once or one by one – the app remembers earlier years and always joins them into one history." },
    steps: { cz: ["Otevřete Trading 212 (aplikace nebo web) a přepněte na účet Invest.", "Klikněte na ikonu hodin / „Historie“ (History).", "Klikněte na ikonu Exportu (šipka ze čtverečku) → „Export CSV“.", "Zvolte celé období od založení účtu a zaškrtněte všechny typy (Orders, Dividends, Transactions).", "Až přijde soubor (e-mailem nebo do Stažených), nahrajte ho zde přes „Nahrát výpis“ u Trading 212."], en: ["Open Trading 212 (app or web) and switch to the Invest account.", "Tap the clock icon / “History”.", "Tap the Export icon → “Export CSV”.", "Pick the full period since account opening and tick all types (Orders, Dividends, Transactions).", "When the file arrives (e-mail or Downloads), upload it here via “Upload statement” next to Trading 212."] },
    howto: { cz: "Trading 212 → Historie → ikona Export → vyberte celé období a všechny typy → Export CSV.", en: "Trading 212 → History → Export icon → full period, all types → Export CSV." } },
  { id: "ibkr", name: "Interactive Brokers", status: "soon", formats: ".csv" },
  { id: "tastytrade", name: "Tastytrade", status: "ready", formats: ".pdf / .csv", parseFile: parseTastytradePdf, multiFile: true, combine: combineTastyAll,
    years: { cz: "Tastytrade má jen měsíční výpisy. Stáhněte měsíce od založení účtu a nahrajte je – všechny najednou (na počítači Ctrl+A ve složce), nebo postupně třeba po rocích. Aplikace si dřív nahrané měsíce pamatuje a vždy je spojí dohromady, takže z nákupů dopočítá nákupní ceny i zisky z prodejů.", en: "Tastytrade has monthly statements only. Upload the months all at once or in parts (e.g. year by year) – the app remembers earlier months and always combines them, so purchase prices and sale profits are worked out." },
    steps: { cz: ["Přihlaste se na my.tastytrade.com (web) nebo v aplikaci tastytrade.", "Otevřete „Account“ → „Statements“ (Výpisy) – na webu Manage → My Account → Documents → Statements.", "Stáhněte měsíční výpisy (Monthly Statement, PDF) – ideálně všechny od založení účtu. Nebo místo nich historii transakcí: Activity → History → období od založení účtu → Download CSV.", "Zde u Tastytrade klikněte na „Nahrát výpis“ a vyberte PDF – všechny najednou, nebo postupně; aplikace si dřív nahrané měsíce pamatuje a z nákupů spočítá nákupní ceny.", "Akcie koupené před nejstarším nahraným výpisem nebudou mít nákupní cenu – doplníte ji ručně u pozice."], en: ["Sign in at my.tastytrade.com or in the tastytrade app.", "Open Account → Statements (web: Manage → My Account → Documents → Statements).", "Download the monthly statements (PDF) – ideally all since account opening. Or the transaction history instead: Activity → History → since account opening → Download CSV.", "Here tap “Upload statement” next to Tastytrade and select all PDFs at once – purchase prices are rebuilt from the trades.", "Shares bought before the oldest uploaded statement have no purchase price – enter it by hand."] },
    howto: { cz: "tastytrade → Account → Statements → měsíční výpisy (PDF), nebo Activity → History → Download CSV; nahrát najednou nebo postupně.", en: "tastytrade → Account → Statements → monthly statements (PDF), upload at once or in parts." } },
  { id: "etoro", name: "eToro", status: "ready", formats: ".xlsx / .csv", parse: parseEtoro,
    years: { cz: "Celou historii stáhnete jedním souborem: ve Výpisu z účtu zvolte období od založení účtu do dneška. Starší roky můžete nahrát i dodatečně dalším souborem – uzavřené obchody se přičtou.", en: "One file covers it all: pick the period from account opening to today. Older years can be uploaded later as another file." },
    steps: { cz: ["Přihlaste se na webu etoro.com (na počítači).", "Klikněte na „Nastavení“ (⚙️) → „Účet“ (Account) → „Výpis z účtu“ (Account statement).", "Zvolte období od založení účtu do dneška a klikněte „Vytvořit“ (Create).", "Vpravo nahoře klikněte na ikonu XLS – stáhne se Excel.", "Zde nahrajte soubor přes „Nahrát výpis“ u eToro."], en: ["Log in at etoro.com (on a computer).", "Click “Settings” (⚙️) → “Account” → “Account statement”.", "Pick dates from account opening until today and click “Create”.", "Top right click the XLS icon – an Excel file downloads.", "Upload the file here via “Upload statement” next to eToro."] },
    howto: { cz: "eToro → Nastavení (⚙️) → Účet → Výpis z účtu → období → Vytvořit → ikona XLS.", en: "eToro → Settings (⚙️) → Account → Account statement → dates → Create → XLS icon." } },
  { id: "degiro", name: "Degiro", status: "ready", formats: ".pdf", parseFile: parseDegiroPdf,
    years: { cz: "Přehled portfolia z DEGIRO obsahuje jen dnešní stav (co právě držíte). Historii obchodů z minulých let zatím z DEGIRO nenačítáme.", en: "The DEGIRO portfolio overview holds only today's holdings; past years' trades are not read yet." },
    steps: { cz: ["Přihlaste se na webu DEGIRO (trader.degiro.nl) na počítači.", "Vlevo klikněte na „Portfolio“.", "Vpravo nahoře klikněte na ikonu tisku / „Export“ a zvolte PDF (Přehled portfolia).", "Zde v aplikaci klikněte na „Nahrát výpis“ u Degiro a vyberte stažené PDF."], en: ["Sign in to DEGIRO on the web (trader.degiro.nl).", "Click “Portfolio” on the left.", "Top right click the print / “Export” icon and choose PDF (portfolio overview).", "Here in the app tap “Upload statement” next to Degiro and pick the PDF."] },
    howto: { cz: "DEGIRO web → Portfolio → Export → PDF (Přehled portfolia). Nákupní ceny zatím výpis neobsahuje.", en: "DEGIRO web → Portfolio → Export → PDF." } },
  { id: "fio", name: "Fio e-Broker", status: "ready", formats: ".pdf", parseFile: parseFioPdf, multiFile: true, combine: combineFioStatements,
    years: { cz: "Fio dává čtvrtletní výpisy – za 5 let je to asi 20 PDF. Můžete je nahrát všechny najednou (označte je s Ctrl), ale i postupně: aplikace si dřív nahrané výpisy pamatuje a vždy je spojí dohromady. Stačí tedy kdykoli kliknout „Nahrát nový výpis Fio“ a přidat starší čtvrtletí.", en: "Fio gives quarterly PDFs – about 20 for 5 years. Upload them all at once or in parts: the app remembers earlier statements and always combines them." },
    steps: { cz: ["Přihlaste se do Fio internetbankingu (ib.fio.cz) na počítači a přepněte na svůj obchodní účet e-Broker (OÚ – Obchodní účet).", "Otevřete „Výpisy“ (Přehledy → Výpisy z účtu) a stáhněte čtvrtletní výpisy v PDF.", "Stáhněte všechny výpisy od založení účtu – z nich spočítáme nákupní ceny, zisky i dividendy.", "Zde v aplikaci klikněte na „Nahrát výpis“ u Fio e-Broker a vyberte všechny PDF najednou."], en: ["Log in to Fio internet banking (ib.fio.cz) on a computer and switch to your e-Broker trading account.", "Open “Statements” and download the quarterly PDF statements.", "Download all statements since the account was opened – purchase prices, gains and dividends are calculated from them.", "Here in the app tap “Upload statement” next to Fio e-Broker and pick all the PDFs at once."] },
    howto: { cz: "Fio internetbanking → obchodní účet → Výpisy → čtvrtletní PDF, nahrát všechny najednou.", en: "Fio internet banking → trading account → Statements → quarterly PDFs, upload all at once." } },
  { id: "revolut", name: "Revolut", status: "ready", formats: ".pdf / .csv / .xlsx", parseFile: parseRevolutPdf, parse: parseRevolutCsv,
    years: { cz: "V aplikaci Revolut u výpisu zvolte období od založení účtu do dneška – celá historie pak bude v jednom souboru. Pokud Revolut dovolí jen kratší období, stáhněte nejdřív nejstarší roky a jako poslední nahrajte výpis až do dneška.", en: "In Revolut pick the period from account opening to today – the whole history is then in one file. If only shorter periods are allowed, upload the oldest years first and the statement up to today last." },
    steps: { cz: ["Otevřete aplikaci Revolut → záložka „Investice“ (Invest).", "Klepněte na „…“ (Více) → „Dokumenty“ (Documents) → „Účet s akciemi“ (Brokerage account).", "Zvolte „Výpis z účtu“ (Account statement) – PDF; nebo „Výpis transakcí“ (Transaction statement) – Excel/CSV.", "Zvolte období od založení účtu a uložte soubor do telefonu.", "Zde nahrajte soubor přes „Nahrát výpis“ u Revolutu (PDF i Excel/CSV)."], en: ["Open the Revolut app → “Invest” tab.", "Tap “…” (More) → “Documents” → “Brokerage account”.", "Choose “Account statement” (PDF) or “Transaction statement” (Excel/CSV).", "Pick the period since account opening and save the file to your phone.", "Upload it here via “Upload statement” next to Revolut (PDF or Excel/CSV)."] },
    howto: { cz: "Aplikace Revolut → Investice → Dokumenty → Výpis z účtu (Account statement, PDF).", en: "Revolut app → Invest → Documents → Account statement (PDF)." } },
  { id: "revolut_crypto", name: "Revolut Krypto", nameEn: "Revolut Crypto", status: "ready", formats: ".pdf / .csv / .xlsx", parseFile: parseRevolutCryptoPdf, parse: parseRevolutCryptoSheets, crypto: true,
    years: { cz: "Ve výpisu zvolte období od prvního nákupu kryptoměn do dneška – celá historie je pak v jednom PDF a aplikace z ní spočítá nákupní ceny i zisky z prodejů.", en: "Pick the period from your first crypto purchase until today – the whole history is then in one PDF and purchase prices and sale profits are worked out from it." },
    steps: { cz: ["Otevřete aplikaci Revolut a přejděte do části „Krypto“.", "Klepněte na „…“ (Více) → „Výpisy“ (Statements).", "Zvolte „Výpis z účtu“ (Account statement) v PDF – nebo „Výpis transakcí“ v Excelu (CSV). Obojí funguje.", "Jako období zvolte od prvního nákupu kryptoměn do dneška a soubor uložte do telefonu.", "Zde u „Revolut Krypto“ klikněte na „Nahrát výpis“ a vyberte soubor přímo tak, jak ho Revolut stáhl."], en: ["Open the Revolut app and go to “Crypto”.", "Tap “…” (More) → “Statements”.", "Choose “Account statement” (PDF) or the transaction statement (Excel/CSV) – both work.", "Pick the period from your first crypto purchase until today and save it.", "Here tap “Upload statement” next to “Revolut Crypto” and pick the file exactly as Revolut saved it."] },
    howto: { cz: "Aplikace Revolut → Krypto → … → Výpisy → Výpis z účtu (PDF) nebo Excel/CSV, období od prvního nákupu.", en: "Revolut app → Crypto → … → Statements → Account statement (PDF), since the first purchase." } },
  { id: "portu", name: "Portu", status: "soon", formats: ".csv" },
  // banks and their investment products (funds, bonds) – shown in their own group "Banky a fondy"
  { id: "erste", name: "Erste Premier / Česká spořitelna", nameEn: "Erste Premier / Česká spořitelna", group: "bank", status: "ready", formats: ".pdf", parseFile: parseErstePdf,
    years: { cz: "Výpis „Přehled portfolia“ ukazuje, co držíte ke dni výpisu (fondy, dluhopisy, hodnotu a investovanou částku). Nahrávejte vždy ten nejnovější – nahrazuje předchozí. Fondy a dluhopisy nemají burzovní cenu v reálném čase, proto se ukazuje hodnota z výpisu.", en: "The “Přehled portfolia” statement shows what you hold on its date (funds, bonds, value and amount invested). Always upload the newest one – it replaces the previous one. Funds and bonds have no live market price, so the statement value is shown." },
    steps: { cz: ["Přihlaste se do George (george.csas.cz) nebo do aplikace George.", "Otevřete svůj majetkový (investiční) účet Erste Premier – v Georgi „Investice“.", "Stáhněte výpis „Přehled portfolia – Výpis z majetkového účtu“ v PDF (chodí také e-mailem nebo do Dokumentů v Georgi; případně o něj požádejte bankéře).", "Zde u „Erste Premier / Česká spořitelna“ klikněte na „Nahrát výpis“ a vyberte PDF."], en: ["Sign in to George (george.csas.cz) or the George app.", "Open your Erste Premier securities (investment) account – “Investments” in George.", "Download the “Přehled portfolia – Výpis z majetkového účtu” PDF (also sent by e-mail or in George Documents; or ask your banker).", "Here tap “Upload statement” next to “Erste Premier / Česká spořitelna” and pick the PDF."] },
    howto: { cz: "George → Investice → výpis „Přehled portfolia“ (PDF).", en: "George → Investments → “Přehled portfolia” statement (PDF)." } },
  { id: "manual", name: "Ruční zadání", nameEn: "Manual entry", status: "ready", formats: "" },
];

// File picker filter. Extensions alone grey out CSVs on many Android phones (the file is saved as
// "text/comma-separated-values" or "application/octet-stream"), so the MIME types are listed too.
export const STATEMENT_ACCEPT = [".xlsx", ".xls", ".csv", ".pdf", "text/csv", "text/comma-separated-values", "application/csv", "text/plain",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/pdf", "application/octet-stream"].join(",");

export const brokerById = (id) => BROKERS.find((b) => b.id === id);

// Picks the right reader by file type: PDF → b.parseFile, spreadsheet/CSV → b.parse.
export async function parseStatement(b, file, inner = false) {
  await loadParsers();
  // several files at once (Trading 212: one CSV per year) → merged into one statement
  if (Array.isArray(file)) {
    if (file.length === 1) return parseStatement(b, file[0]);
    if (b.multiFile) return b.parseFile(file); // e.g. Tastytrade: several monthly PDFs
    if (b.id !== "trading212") throw new Error(`${b.name}: nahrajte prosím jeden soubor`);
    if (file.some((f) => /\.pdf$/i.test(f.name))) throw new Error("Trading 212: nahrajte CSV soubory, ne PDF");
    const sheets = mergeT212Sheets(await Promise.all(file.map(readSpreadsheet)));
    return { ...b.parse(sheets, file.map((f) => f.name).join(" + ")), raw: t212Raw(sheets) };
  }
  const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
  // Revolut's "Consolidated statement" (souhrnný výpis všech účtů) has no crypto / stock trades → say which statement to take instead
  if (!inner && /^revolut/.test(b.id) && /consolidated|souhrnn/i.test(file.name || "")) {
    try { return await parseStatement(b, file, true); }
    catch (e) {
      if (e?.hard) throw e;
      throw new Error("Tohle je „Souhrnný výpis“ Revolutu (consolidated statement) – je v něm přehled všech účtů, ale ne obchody s akciemi ani s kryptoměnami. Stáhněte výpis přímo z části Krypto: Revolut → Krypto → … (Více) → Výpisy → Výpis z účtu → Excel nebo PDF. U akcií: Investice → … → Dokumenty → Účet s akciemi → Výpis z účtu.");
    }
  }
  // a crypto statement uploaded under "Revolut" (stocks) → read as Revolut Krypto and saved there
  if (b.id === "revolut") {
    const c = brokerById("revolut_crypto");
    try { return { ...(await parseStatement(c, file, true)), redirect: c.id }; } catch (e) { if (e?.hard) throw e; /* not crypto → stocks */ }
    try { return await parseStatement({ ...b, id: "revolut_stocks" }, file, true); }
    catch (e) { throw new Error(`Tento soubor jsme nepoznali ani jako výpis akcií, ani jako výpis kryptoměn z Revolutu (${e?.message || e}). V Revolutu stáhněte „Výpis z účtu“ (Account statement) – u akcií v části Investice, u kryptoměn v části Krypto.`); }
  }
  if (isPdf) {
    if (b.id === "trading212") throw new Error("Trading 212 PDF neumíme – v Trading 212 dejte Historie → ikona Export → Export CSV a nahrajte ten CSV soubor (je-li účet starší než rok, stáhněte CSV za každý rok a vyberte je zde všechny najednou)");
    if (!b.parseFile) throw new Error(`PDF výpis od ${b.name} zatím neumíme – nahrajte Excel / CSV, nebo nám pošlete ukázkové PDF a doplníme ho`);
    return b.parseFile(file);
  }
  if (b.multiFile && b.id === "tastytrade") return b.parseFile(file); // tastytrade: CSV history is read by the same reader as the PDFs
  if (!b.parse) throw new Error(`${b.name}: nahrajte prosím PDF výpis`);
  const sheets = await readSpreadsheet(file);
  if (b.id === "trading212") return { ...b.parse(sheets, file.name), raw: t212Raw(sheets) }; // kept → later years are combined with it
  return b.parse(sheets, file.name);
}

// Reads a File into { sheetName: rows[][] } using SheetJS (loaded on demand).
export async function readSpreadsheet(file) {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  // CSV without a BOM is read as Latin-1 by SheetJS ("€" → "â¬") → decoded as UTF-8 first when it is valid UTF-8
  let wb = null;
  if (/\.(csv|txt)$/i.test(file.name || "") || /csv|text\/plain/.test(file.type || "")) {
    const text = new TextDecoder("utf-8").decode(buf);
    if (!text.includes("\uFFFD")) wb = XLSX.read(text.replace(/^\uFEFF/, ""), { type: "string", cellDates: true });
  }
  wb ||= XLSX.read(buf, { type: "array", cellDates: true });
  const out = {};
  for (const name of wb.SheetNames) {
    out[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" });
  }
  return out;
}
