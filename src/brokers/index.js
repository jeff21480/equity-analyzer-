// Broker registry. `status: "ready"` = statement import works,
// "soon" = listed but the parser still needs a sample statement.
import { parseXtb } from "./xtb.js";
import { parseRevolutPdf } from "./revolut.js";
import { parseTrading212, mergeT212Sheets } from "./trading212.js";
import { parseEtoro } from "./etoro.js";
import { parseRevolutCsv } from "./revolutCsv.js";
import { parseDegiroPdf } from "./degiro.js";
import { parseTastytradePdf } from "./tastytrade.js";
import { parseFioPdf, combineFioStatements } from "./fio.js";

export const BROKERS = [
  { id: "xtb", name: "XTB", status: "ready", formats: ".xlsx", parse: parseXtb,
    years: { cz: "Celou historii stáhnete jedním souborem: v xStation → Historie účtu nastavte období od založení účtu (např. 1. 1. 2020) do dneška a dejte Exportovat. Chcete-li doplnit starší roky k už nahranému výpisu, stáhněte soubor za starší období a nahrajte ho také – uzavřené obchody se přičtou a nic se nezdvojí.", en: "Download the whole history in one file: in xStation → Account history set the period from account opening to today and Export. To add older years later, export the older period and upload it too – closed trades are added, nothing is doubled." },
    steps: { cz: ["Otevřete xStation 5 na počítači (xstation5.xtb.com) – v mobilní aplikaci export nejde.", "Vlevo dole klikněte na „Historie účtu“ (Account history).", "Nahoře zvolte období – ideálně od založení účtu do dneška.", "Klikněte na „Exportovat“ (Export) → formát Excel (.xlsx).", "Zde v aplikaci klikněte na „Nahrát výpis“ u XTB a vyberte stažený soubor."], en: ["Open xStation 5 on a computer (xstation5.xtb.com) – export is not available in the mobile app.", "Bottom left click “Account history”.", "Choose the period at the top – ideally from account opening until today.", "Click “Export” → Excel (.xlsx).", "Here in the app tap “Upload statement” next to XTB and pick the file."] },
    howto: { cz: "xStation → Moje účty / Historie → Exportovat výpis (Excel).", en: "xStation → My accounts / History → Export statement (Excel)." } },
  { id: "trading212", name: "Trading 212", status: "ready", formats: ".csv", parse: parseTrading212,
    years: { cz: "Trading 212 vyexportuje najednou obvykle jen 1 rok. Udělejte proto export za každý rok zvlášť (např. 2022, 2023, 2024, 2025, 2026) a pak u Trading 212 klikněte „Nahrát výpis“ a VŠECHNY soubory vyberte najednou (na počítači držte Ctrl, na telefonu označte víc souborů). Aplikace je spojí do jedné historie.", en: "Trading 212 usually exports 1 year at a time. Export each year separately, then click “Upload statement” and select ALL files at once (hold Ctrl). The app joins them into one history." },
    steps: { cz: ["Otevřete Trading 212 (aplikace nebo web) a přepněte na účet Invest.", "Klikněte na ikonu hodin / „Historie“ (History).", "Klikněte na ikonu Exportu (šipka ze čtverečku) → „Export CSV“.", "Zvolte celé období od založení účtu a zaškrtněte všechny typy (Orders, Dividends, Transactions).", "Až přijde soubor (e-mailem nebo do Stažených), nahrajte ho zde přes „Nahrát výpis“ u Trading 212."], en: ["Open Trading 212 (app or web) and switch to the Invest account.", "Tap the clock icon / “History”.", "Tap the Export icon → “Export CSV”.", "Pick the full period since account opening and tick all types (Orders, Dividends, Transactions).", "When the file arrives (e-mail or Downloads), upload it here via “Upload statement” next to Trading 212."] },
    howto: { cz: "Trading 212 → Historie → ikona Export → vyberte celé období a všechny typy → Export CSV.", en: "Trading 212 → History → Export icon → full period, all types → Export CSV." } },
  { id: "ibkr", name: "Interactive Brokers", status: "soon", formats: ".csv" },
  { id: "tastytrade", name: "Tastytrade", status: "ready", formats: ".pdf", parseFile: parseTastytradePdf, multiFile: true,
    years: { cz: "Tastytrade má jen měsíční výpisy. Stáhněte všechny měsíce od založení účtu a při nahrávání je VŠECHNY vyberte najednou (na počítači Ctrl+A ve složce, nebo držte Ctrl). Nákupní ceny se počítají z nákupů v souborech nahraných spolu – když chcete doplnit další roky, nahrajte znovu všechny měsíce dohromady.", en: "Tastytrade has monthly statements only. Download every month since opening and select ALL of them at once when uploading. To add more years, upload all months together again." },
    steps: { cz: ["Přihlaste se na my.tastytrade.com (web) nebo v aplikaci tastytrade.", "Otevřete „Account“ → „Statements“ (Výpisy) – na webu Manage → My Account → Documents → Statements.", "Stáhněte měsíční výpisy (Monthly Statement, PDF) – ideálně všechny od založení účtu.", "Zde u Tastytrade klikněte na „Nahrát výpis“ a vyberte všechny PDF najednou – z nákupů v nich appka spočítá nákupní ceny.", "Akcie koupené před nejstarším nahraným výpisem nebudou mít nákupní cenu – doplníte ji ručně u pozice."], en: ["Sign in at my.tastytrade.com or in the tastytrade app.", "Open Account → Statements (web: Manage → My Account → Documents → Statements).", "Download the monthly statements (PDF) – ideally all since account opening.", "Here tap “Upload statement” next to Tastytrade and select all PDFs at once – purchase prices are rebuilt from the trades.", "Shares bought before the oldest uploaded statement have no purchase price – enter it by hand."] },
    howto: { cz: "tastytrade → Account → Statements → měsíční výpisy (PDF), nahrát všechny najednou.", en: "tastytrade → Account → Statements → monthly statements (PDF), upload all at once." } },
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
  { id: "portu", name: "Portu", status: "soon", formats: ".csv" },
  { id: "manual", name: "Ruční zadání", nameEn: "Manual entry", status: "ready", formats: "" },
];

// File picker filter. Extensions alone grey out CSVs on many Android phones (the file is saved as
// "text/comma-separated-values" or "application/octet-stream"), so the MIME types are listed too.
export const STATEMENT_ACCEPT = [".xlsx", ".xls", ".csv", ".pdf", "text/csv", "text/comma-separated-values", "application/csv", "text/plain",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/pdf", "application/octet-stream"].join(",");

export const brokerById = (id) => BROKERS.find((b) => b.id === id);

// Picks the right reader by file type: PDF → b.parseFile, spreadsheet/CSV → b.parse.
export async function parseStatement(b, file) {
  // several files at once (Trading 212: one CSV per year) → merged into one statement
  if (Array.isArray(file)) {
    if (file.length === 1) return parseStatement(b, file[0]);
    if (b.multiFile) return b.parseFile(file); // e.g. Tastytrade: several monthly PDFs
    if (b.id !== "trading212") throw new Error(`${b.name}: nahrajte prosím jeden soubor`);
    if (file.some((f) => /\.pdf$/i.test(f.name))) throw new Error("Trading 212: nahrajte CSV soubory, ne PDF");
    const sheets = mergeT212Sheets(await Promise.all(file.map(readSpreadsheet)));
    return b.parse(sheets, file.map((f) => f.name).join(" + "));
  }
  const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
  if (isPdf) {
    if (b.id === "trading212") throw new Error("Trading 212 PDF neumíme – v Trading 212 dejte Historie → ikona Export → Export CSV a nahrajte ten CSV soubor (je-li účet starší než rok, stáhněte CSV za každý rok a vyberte je zde všechny najednou)");
    if (!b.parseFile) throw new Error(`PDF výpis od ${b.name} zatím neumíme – nahrajte Excel / CSV, nebo nám pošlete ukázkové PDF a doplníme ho`);
    return b.parseFile(file);
  }
  if (!b.parse) throw new Error(`${b.name}: nahrajte prosím PDF výpis`);
  return b.parse(await readSpreadsheet(file), file.name);
}

// Reads a File into { sheetName: rows[][] } using SheetJS (loaded on demand).
export async function readSpreadsheet(file) {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  const out = {};
  for (const name of wb.SheetNames) {
    out[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" });
  }
  return out;
}
