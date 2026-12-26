import { parseStatement, brokerById, loadParsers } from "../brokers/index.js";
import { mergeTrades } from "./trades.js";
import { reportError } from "./errlog.js";
import { track } from "./usage.js";

// a purchase price typed in by hand survives a new statement that still has none for that position
function keepManualAvg(prevPositions, positions) {
  positions = keepHandFills(prevPositions, positions);
  const man = new Map((prevPositions || []).filter((x) => x.avgManual && Number.isFinite(x.avgPrice)).map((x) => [x.brokerSymbol || x.ticker, x.avgPrice]));
  if (!man.size) return positions;
  return positions.map((x) => (!Number.isFinite(x.avgPrice) && man.has(x.brokerSymbol || x.ticker) ? { ...x, avgPrice: man.get(x.brokerSymbol || x.ticker), avgManual: true, investedAcc: undefined } : x));
}

// purchases typed in by hand into a fund / bond (the bank statement has no dates) and its yearly
// fee (TER) stay when a newer statement is uploaded
function keepHandFills(prevPositions, positions) {
  const old = new Map((prevPositions || []).filter((x) => x.noQuote && ((x.lots || []).some((l) => l.fill) || Number.isFinite(x.ter))).map((x) => [x.isin || x.brokerSymbol, x]));
  if (!old.size) return positions;
  return positions.map((x) => {
    const o = old.get(x.isin || x.brokerSymbol);
    if (!o) return x;
    return { ...x, lots: [...(x.lots || []), ...(o.lots || []).filter((l) => l.fill)], ...(Number.isFinite(o.ter) ? { ter: o.ter } : {}) };
  });
}
// account fees from several statements (Erste: "Cena za vedení investic" each quarter) – each once
function mergeFees(a = [], b = []) {
  const m = new Map();
  for (const f of [...a, ...b]) m.set(`${f.date}|${f.amount}|${f.label || ""}`, f);
  return [...m.values()].sort((x, y) => String(x.date).localeCompare(String(y.date)));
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
              fileName: safeName, trades: mergeTrades(full.trades, keepHandTrades(prev.trades, full.reportDate)), isinMap, importedAt: new Date().toISOString(), recombinedV: RECOMBINE_V,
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
          ...(res.accountFees ? { accountFees: mergeFees(prev.accountFees, res.accountFees) } : {}),
          trades: mergeTrades((prev.trades || []).filter((t) => !t.hand || !res.reportDate || String(t.closeTime || "") > String(res.reportDate)), res.trades || []),
          statements,
          importedAt: new Date().toISOString(),
        },
      },
    };
  });
  return res;
}

// Brokers whose uploads are always read together (Tastytrade): when the reader improves, the account
// is combined again from the uploads kept with the portfolio – the user does not have to upload again.
// v2: the same trade in two overlapping CSV histories counts once; trades carry dated cash flows (ČNB daily rates).
export const RECOMBINE_V = 2;
export async function recombineStored(portfolio, setPortfolio, brokerId = "tastytrade") {
  const b = brokerById(brokerId);
  const prev = portfolio?.brokers?.[brokerId];
  if (!b?.combine || !prev || prev.recombinedV === RECOMBINE_V) return false;
  const raws = Object.values(prev.statements || {}).flatMap((s) => s.raw || []);
  if (!raws.length) return false;
  await loadParsers();
  let full;
  try { full = b.combine(raws, prev.isinMap || {}); } catch (e) { reportError("recombine", `${brokerId}: ${e?.message || e}`.slice(0, 300)); return false; }
  if (!full || !full.positions) return false;
  setPortfolio((p) => {
    const cur = p.brokers?.[brokerId];
    if (!cur) return p;
    const holder = cur.fileName && cur.statements?.[cur.fileName] ? cur.fileName : Object.keys(cur.statements || {}).pop();
    const statements = full.cashSummary ? Object.fromEntries(Object.entries(cur.statements || {}).map(([k, v]) => [k, { ...v, cashSummary: k === holder ? full.cashSummary : v.raw ? null : v.cashSummary }])) : cur.statements;
    return {
      ...p,
      brokers: {
        ...p.brokers,
        [brokerId]: {
          ...cur, accountCurrency: full.accountCurrency, positions: keepManualAvg(cur.positions, full.positions), reportDate: full.reportDate, cash: full.cash || null,
          trades: mergeTrades(full.trades, keepHandTrades(cur.trades, full.reportDate)), statements, recombinedV: RECOMBINE_V,
        },
      },
    };
  });
  return true;
}
