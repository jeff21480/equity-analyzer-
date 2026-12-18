// 🔍 Search across the whole app: my stocks, watchlist, fair-value estimates, analyses, app sections,
// and any ticker typed in (opens its detail). Opened from the menu bar or with Ctrl+K / "/".
import { useEffect, useMemo, useRef, useState } from "react";
import { quoteSymbol } from "../data/provider.js";
import { SP500 } from "../data/sp500.js";
import { sk } from "../lib/tr.js";

const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export default function GlobalSearch({ open, onClose, lang, portfolio, watchTickers = [], saved = [], analyses = [], sections = [], onOpenStock, onGo }) {
  const cz = lang !== "en";
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inp = useRef(null);
  useEffect(() => { if (open) { setQ(""); setSel(0); setTimeout(() => inp.current?.focus(), 30); } }, [open]);

  const pool = useMemo(() => {
    const held = new Map();
    for (const acc of Object.values(portfolio?.brokers || {})) for (const p of acc.positions || []) {
      if (!(p.qty > 0)) continue;
      const tk = String(p.ticker || "").toUpperCase();
      if (!held.has(tk)) held.set(tk, { ticker: p.ticker, symbol: quoteSymbol(p), name: p.name && p.name !== p.ticker ? p.name : "", currency: p.currency });
    }
    const out = [];
    for (const it of held.values()) out.push({ kind: "held", key: "h" + it.ticker, tk: it.ticker, name: it.name, icon: "💼", tag: cz ? sk("v portfoliu") : "in portfolio", run: () => onOpenStock(it) });
    for (const tk of watchTickers) if (!held.has(String(tk).toUpperCase())) out.push({ kind: "watch", key: "w" + tk, tk, name: "", icon: "⭐", tag: "watchlist", run: () => onOpenStock({ ticker: tk, symbol: tk }) });
    for (const it of saved) if (it?.ticker) out.push({ kind: "dcf", key: "d" + it.ticker + it.date, tk: it.ticker, name: it.name || "", icon: "🧮", tag: cz ? sk("odhad férové ceny") : "fair value", run: () => onGo({ dcf: it }) });
    for (const it of analyses) if (it?.symbol) out.push({ kind: "an", key: "a" + it.symbol, tk: String(it.symbol).split(".")[0], name: it.name || "", icon: "📑", tag: cz ? sk("moje analýza") : "my analysis", run: () => onGo({ tab: "analyses" }) });
    for (const s of sections) out.push({ kind: "sect", key: "s" + s.id, tk: "", name: s.label, icon: s.icon, tag: cz ? sk("část aplikace") : "section", words: s.words, run: () => onGo(s.go) });
    return out;
  }, [portfolio, watchTickers, saved, analyses, sections, cz]);

  const hits = useMemo(() => {
    const s = norm(q);
    if (!s) return pool.filter((x) => x.kind === "sect").slice(0, 8);
    const scored = pool.map((x) => {
      const tk = norm(x.tk), nm = norm(x.name), w = norm(x.words || "");
      const score = tk && tk === s ? 0 : tk && tk.startsWith(s) ? 1 : nm.startsWith(s) ? 2 : nm.includes(s) || (tk && tk.includes(s)) ? 3 : w && w.split(" ").some((y) => y.startsWith(s)) ? 4 : 9;
      return { x, score };
    }).filter((y) => y.score < 9).sort((a, b) => a.score - b.score).map((y) => y.x);
    // any ticker-looking input → open its detail (also S&P 500 names not in my lists)
    const up = q.trim().toUpperCase();
    if (/^[A-Z][A-Z0-9.\-]{0,9}$/.test(up) && (up.length <= 5 || up.includes(".") || !scored.length) && !scored.some((x) => x.tk && x.tk.toUpperCase() === up)) {
      const inSp = SP500.some(([t]) => t === up);
      scored.splice(inSp ? 0 : Math.min(scored.length, 3), 0, { kind: "any", key: "t" + up, tk: up, name: "", icon: "🔎", tag: cz ? sk("otevřít detail akcie") : "open stock detail", run: () => onOpenStock({ ticker: up, symbol: up }) });
    }
    return scored.slice(0, 10);
  }, [q, pool, cz]);

  useEffect(() => { setSel(0); }, [q]);
  if (!open) return null;
  const pick = (x) => { onClose(); x.run(); };
  const onKey = (e) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") { e.preventDefault(); setSel((i) => Math.min(i + 1, hits.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && hits[sel]) { e.preventDefault(); pick(hits[sel]); }
  };
  return (
    <div className="modal-backdrop gs-back" onClick={onClose}>
      <div className="modal card gs" role="dialog" aria-modal="true" aria-label={cz ? sk("Hledat") : "Search"} onClick={(e) => e.stopPropagation()}>
        <div className="gs-box">
          <span aria-hidden="true">🔍</span>
          <input ref={inp} type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
            placeholder={cz ? sk("Akcie, ticker nebo část aplikace (např. NVDA, daně, dividendy)") : "Stock, ticker or app section (e.g. NVDA, taxes)"} />
          <button className="wl-x" onClick={onClose} aria-label={cz ? sk("Zavřít") : "Close"}>×</button>
        </div>
        {!q.trim() && <div className="gs-hint muted small">{cz ? sk("Rychle přejít na:") : "Jump to:"}</div>}
        <div className="gs-res">
          {q.trim() && !hits.length && <div className="gs-none muted">{cz ? sk("Nic nenalezeno.") : "Nothing found."}</div>}
          {hits.map((x, i) => (
            <button key={x.key} className={`gs-item${i === sel ? " on" : ""}`} onMouseEnter={() => setSel(i)} onClick={() => pick(x)}>
              <span className="gs-ic" aria-hidden="true">{x.icon}</span>
              <span className="gs-main">{x.tk && <b>{x.tk}</b>}{x.name && <span className={x.tk ? "gs-name" : "gs-sect"}>{x.name}</span>}</span>
              <span className="gs-tag">{x.tag}</span>
            </button>
          ))}
        </div>
        <div className="gs-foot muted tiny">{cz ? sk("Tip: na počítači otevřete hledání klávesami Ctrl+K.") : "Tip: press Ctrl+K to open search."}</div>
      </div>
    </div>
  );
}
