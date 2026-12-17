import { parseStatement, brokerById } from "../brokers/index.js";
import { mergeTrades } from "./trades.js";
import { reportError } from "./errlog.js";
import { track } from "./usage.js";

// a purchase price typed in by hand survives a new statement that still has none for that position
function keepManualAvg(prevPositions, positions) {
  const man = new Map((prevPositions || []).filter((x) => x.avgManual && Number.isFinite(x.avgPrice)).map((x) => [x.brokerSymbol || x.ticker, x.avgPrice]));
  if (!man.size) return positions;
  return positions.map((x) => (!Number.isFinite(x.avgPrice) && man.has(x.brokerSymbol || x.ticker) ? { ...x, avgPrice: man.get(x.brokerSymbol || x.ticker), avgManual: true, investedAcc: undefined } : x));
}

// a sale typed in by hand stays until a statement that already covers its day arrives
function keepHandTrades(prevTrades, reportDate) {
  return (prevTrades || []).filter((t) => t.hand && (!reportDate || String(t.closeTime || "") > String(reportDate)));
}

// Parses a statement file and merges it into the portfolio. Returns the parse result.
export async function importStatement(b, file, setPortfolio) {
  const ext = (Array.isArray(file) ? file : [file]).map((f) => (String(f?.name || "").split(".").pop() || "?").toLowerCase()).join("+");
  let res;
  try { res = await parseStatement(b, file); }
  catch (e) { reportError("import", `${b.id}: ${e?.message || e}`.slice(0, 300), `soubor .${ext}`); throw e; }
  if (res.redirect && brokerById(res.redirect)) { b = brokerById(res.redirect); delete res.redirect; } // e.g. crypto statement uploaded under Revolut
  // hide account numbers (long digit runs) in the stored file name
  const safeName = (Array.isArray(file) ? file.map((f) => f.name).join(" + ") : file.name).replace(/\d{6,}/g, "•••");
  if (!res.positions.length && !(res.trades || []).length) { reportError("import", `${b.id}: ve výpisu nebyly nalezeny pozice ani obchody`, `soubor .${ext}`); throw new Error("0"); }
  track(`import:${b.id}`);
  setPortfolio((p) => {
    const prev = p.brokers?.[b.id] || {};
    // positions: keep the newest statement; trades & cash totals: accumulate over statements
    const newer = !prev.reportDate || !res.reportDate || res.reportDate >= prev.reportDate;
    const statements = { ...(prev.statements || {}), [safeName]: { reportDate: res.reportDate, cashSummary: res.cashSummary || null, ...(res.raw ? { raw: res.raw } : {}) } };
    // brokers whose statements must be read together (Fio: a sale in 2026 needs the purchase from 2022):
    // everything uploaded so far is combined again, whatever order and batches it came in
    if (b.combine && res.raw) {
      const isinMap = { ...(prev.isinMap || {}), ...(res.isinMap || {}) };
      let full = null;
      try { full = b.combine(Object.values(statements).flatMap((s) => s.raw || []), isinMap); } catch { /* keep this upload alone */ }
      if (full) {
        return {
          ...p,
          brokers: {
            ...p.brokers,
            [b.id]: {
              ...prev, accountCurrency: full.accountCurrency, positions: keepManualAvg(prev.positions, full.positions), reportDate: full.reportDate, cash: full.cash || null,
              fileName: safeName, trades: mergeTrades(full.trades, keepHandTrades(prev.trades, full.reportDate)), isinMap, importedAt: new Date().toISOString(),
              // the combined result already holds all uploads → its cash totals are kept once, not added per file
              statements: full.cashSummary ? Object.fromEntries(Object.entries(statements).map(([k, v]) => [k, { ...v, cashSummary: k === safeName ? full.cashSummary : v.raw ? null : v.cashSummary }])) : statements,
            },
          },
        };
      }
    }
    return {
      ...p,
      brokers: {
        ...p.brokers,
        [b.id]: {
          ...prev,
          ...(newer || !prev.positions
            ? { accountCurrency: res.accountCurrency, positions: keepManualAvg(prev.positions, res.positions), reportDate: res.reportDate, cash: res.cash || null, fileName: safeName }
            : {}),
          accountCurrency: prev.accountCurrency || res.accountCurrency,
          trades: mergeTrades((prev.trades || []).filter((t) => !t.hand || !res.reportDate || String(t.closeTime || "") > String(res.reportDate)), res.trades || []),
          statements,
          importedAt: new Date().toISOString(),
        },
      },
    };
  });
  return res;
}
