// GET /api/financials?symbol=AAPL&period=annual|quarterly – income statement for the
// "where revenue goes" breakdown. Twelve Data /income_statement (may need a paid plan).
// Written from the provider's public docs; untested until a key is configured.
import { toProviderSymbol } from "./_lib/symbols.js";
import { isPaidPlan } from "./quotes.js";

const n = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export default async function handler(req, res) {
  const key = process.env.DATA_API_KEY;
  if (!key || !isPaidPlan()) { res.status(501).json({ error: "not_configured" }); return; }
  const symbol = String(req.query.symbol || "").trim();
  const period = req.query.period === "quarterly" ? "quarterly" : "annual";
  if (!symbol) { res.status(400).json({ error: "no_symbol" }); return; }
  try {
    const url = `https://api.twelvedata.com/income_statement?symbol=${encodeURIComponent(toProviderSymbol(symbol))}&period=${period}&apikey=${encodeURIComponent(key)}`;
    const d = await (await fetch(url)).json();
    if (!Array.isArray(d.income_statement)) throw new Error(d.message || "no income statement");
    const periods = d.income_statement.slice(0, 5).map((x) => {
      const op = x.operating_expense || {};
      const revenue = n(x.sales), cogs = n(x.cost_of_goods), gross = n(x.gross_profit) ?? (revenue != null && cogs != null ? revenue - cogs : null);
      const rnd = n(op.research_and_development), sga = n(op.selling_general_and_administrative);
      const opInc = n(x.operating_income);
      const opex = gross != null && opInc != null ? gross - opInc : null;
      return {
        date: x.fiscal_date, revenue, costOfRevenue: cogs ?? (revenue != null && gross != null ? revenue - gross : null), grossProfit: gross,
        rnd, sga, otherOpex: opex != null ? Math.max(0, opex - (rnd || 0) - (sga || 0)) : null,
        operatingIncome: opInc, tax: n(x.income_tax), netIncome: n(x.net_income),
      };
    }).reverse();
    res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=172800");
    res.status(200).json({ symbol, currency: d.meta?.currency || null, period, periods, segments: null });
  } catch (e) {
    res.status(502).json({ error: "provider_failed", detail: String(e.message || e) });
  }
}
