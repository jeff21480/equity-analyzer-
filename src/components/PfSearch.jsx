// 🔍 Search in "Moje portfolio": type a ticker or a company name → which brokers hold it and how many shares.
import { useMemo, useState } from "react";
import { quoteSymbol, fxRate } from "../data/provider.js";
import { brokerById } from "../brokers/index.js";
import { fmtMoney } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export default function PfSearch({ portfolio, quotes = {}, baseCcy, lang, onOpen }) {
  const cz = lang !== "en";
  const [q, setQ] = useState("");
  const all = useMemo(() => {
    const m = new Map();
    for (const [id, acc] of Object.entries(portfolio?.brokers || {})) {
      for (const p of acc.positions || []) {
        if (!(p.qty > 0)) continue;
        const key = String(p.ticker || "").toUpperCase();
        if (!m.has(key)) m.set(key, { ticker: p.ticker, symbol: quoteSymbol(p), name: p.name && p.name !== p.ticker ? p.name : "", currency: p.currency, at: [] });
        const it = m.get(key);
        if (!it.name && p.name && p.name !== p.ticker) it.name = p.name;
        it.at.push({ id, qty: p.qty, avg: p.avgPrice, currency: p.currency, price: p.statementPrice });
      }
    }
    return [...m.values()];
  }, [portfolio]);

  const hits = useMemo(() => {
    const s = norm(q);
    if (!s) return [];
    return all
      .map((it) => {
        const tk = norm(it.ticker), nm = norm(it.name);
        const score = tk === s ? 0 : tk.startsWith(s) ? 1 : nm.startsWith(s) ? 2 : nm.includes(s) || tk.includes(s) ? 3 : 9;
        return { it, score };
      })
      .filter((x) => x.score < 9)
      .sort((a, b) => a.score - b.score || a.it.ticker.localeCompare(b.it.ticker))
      .slice(0, 8)
      .map((x) => x.it);
  }, [q, all]);

  const bName = (id) => (id === "manual" ? (cz ? sk("Ruční zadání") : "Manual") : brokerById(id)?.name || id);
  const nf = (n) => Number(n).toLocaleString(cz ? "cs-CZ" : "en-US", { maximumFractionDigits: 4 });
  const pf = (n, c) => (Number.isFinite(n) && n > 0 ? `${Number(n).toLocaleString(cz ? "cs-CZ" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c || ""}`.trim() : null);

  if (!all.length) return null;
  return (
    <div className="pf-search">
      <div className="pfq-box">
        <span aria-hidden="true">🔍</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder={cz ? sk("Hledat v portfoliu – ticker nebo název (např. AAPL, Apple)") : "Search portfolio – ticker or name (e.g. AAPL, Apple)"}
          aria-label={cz ? sk("Hledat v portfoliu") : "Search portfolio"} />
        {q && <button className="pfq-clear" onClick={() => setQ("")} aria-label={cz ? sk("Smazat") : "Clear"}>✕</button>}
      </div>
      {q.trim() && (
        <div className="pfq-res">
          {!hits.length && <div className="pfq-none">{cz ? sk("Tuto akcii v portfoliu nemáte.") : "Not in your portfolio."}</div>}
          {hits.map((it) => {
            const total = it.at.reduce((t, a) => t + a.qty, 0);
            const qt = quotes[it.symbol];
            const price = qt && qt.price > 0 ? qt.price : it.at[0]?.price;
            const ccy = (qt && qt.currency) || it.currency;
            const value = price > 0 ? total * price * fxRate(ccy, baseCcy) : NaN;
            return (
              <button key={it.ticker} className="pfq-item" onClick={() => onOpen?.({ ticker: it.ticker, symbol: it.symbol, name: it.name, currency: it.currency })}>
                <div className="pfq-top">
                  <b>{it.ticker}</b>{it.name && <span className="pfq-name">{it.name}</span>}
                  <span className="pfq-total">{cz ? sk("celkem") : "total"} <b>{nf(total)} {cz ? sk("ks") : "sh."}</b>{Number.isFinite(value) && <> · {fmtMoney(value, baseCcy, lang, 0)}</>}</span>
                </div>
                <div className="pfq-at">
                  {it.at.map((a, i) => (
                    <span key={a.id + i} className="pfq-chip">{bName(a.id)}: <b>{nf(a.qty)} {cz ? sk("ks") : "sh."}</b>{pf(a.avg, a.currency) && <> · {cz ? sk("nákup") : "avg"} {pf(a.avg, a.currency)}</>}</span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
