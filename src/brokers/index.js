// Broker registry. `status: "ready"` = statement import works,
// "soon" = listed but the parser still needs a sample statement.
import { parseXtb } from "./xtb.js";
import { parseRevolutPdf } from "./revolut.js";
import { parseTrading212 } from "./trading212.js";
import { parseEtoro } from "./etoro.js";

export const BROKERS = [
  { id: "xtb", name: "XTB", status: "ready", formats: ".xlsx", parse: parseXtb,
    howto: { cz: "xStation → Moje účty / Historie → Exportovat výpis (Excel).", en: "xStation → My accounts / History → Export statement (Excel)." } },
  { id: "trading212", name: "Trading 212", status: "ready", formats: ".csv", parse: parseTrading212,
    howto: { cz: "Trading 212 → Historie → ikona Export → vyberte celé období a všechny typy → Export CSV.", en: "Trading 212 → History → Export icon → full period, all types → Export CSV." } },
  { id: "ibkr", name: "Interactive Brokers", status: "soon", formats: ".csv" },
  { id: "tastytrade", name: "Tastytrade", status: "soon", formats: ".csv" },
  { id: "etoro", name: "eToro", status: "ready", formats: ".xlsx / .csv", parse: parseEtoro,
    howto: { cz: "eToro → Nastavení (⚙️) → Účet → Výpis z účtu → období → Vytvořit → ikona XLS.", en: "eToro → Settings (⚙️) → Account → Account statement → dates → Create → XLS icon." } },
  { id: "degiro", name: "Degiro", status: "soon", formats: ".csv" },
  { id: "fio", name: "Fio e-Broker", status: "soon", formats: ".csv" },
  { id: "revolut", name: "Revolut", status: "ready", formats: ".pdf", parseFile: parseRevolutPdf,
    howto: { cz: "Aplikace Revolut → Investice → Dokumenty → Výpis z účtu (Account statement, PDF).", en: "Revolut app → Invest → Documents → Account statement (PDF)." } },
  { id: "portu", name: "Portu", status: "soon", formats: ".csv" },
  { id: "manual", name: "Ruční zadání", nameEn: "Manual entry", status: "ready", formats: "" },
];

export const brokerById = (id) => BROKERS.find((b) => b.id === id);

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
