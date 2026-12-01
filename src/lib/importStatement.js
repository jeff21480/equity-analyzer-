import { parseStatement } from "../brokers/index.js";
import { mergeTrades } from "./trades.js";

// Parses a statement file and merges it into the portfolio. Returns the parse result.
export async function importStatement(b, file, setPortfolio) {
  const res = await parseStatement(b, file);
  // hide account numbers (long digit runs) in the stored file name
  const safeName = (Array.isArray(file) ? file.map((f) => f.name).join(" + ") : file.name).replace(/\d{6,}/g, "•••");
  if (!res.positions.length && !(res.trades || []).length) throw new Error("0");
  setPortfolio((p) => {
    const prev = p.brokers?.[b.id] || {};
    // positions: keep the newest statement; trades & cash totals: accumulate over statements
    const newer = !prev.reportDate || !res.reportDate || res.reportDate >= prev.reportDate;
    const statements = { ...(prev.statements || {}), [safeName]: { reportDate: res.reportDate, cashSummary: res.cashSummary || null } };
    return {
      ...p,
      brokers: {
        ...p.brokers,
        [b.id]: {
          ...prev,
          ...(newer || !prev.positions
            ? { accountCurrency: res.accountCurrency, positions: res.positions, reportDate: res.reportDate, cash: res.cash || null, fileName: safeName }
            : {}),
          accountCurrency: prev.accountCurrency || res.accountCurrency,
          trades: mergeTrades(prev.trades, res.trades || []),
          statements,
          importedAt: new Date().toISOString(),
        },
      },
    };
  });
  return res;
}
