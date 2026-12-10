// "Analýzy" tab: the user types a ticker (or taps one of their stocks), AI prepares an in-depth
// analysis with a 1–10 scorecard, and every analysis is kept in "Moje analýzy" in this browser.
import { useEffect, useMemo, useState } from "react";
import { getSupabase } from "../lib/supabase.js";
import { buildOverview } from "../lib/portfolio.js";
import { quoteSymbol } from "../data/provider.js";
import { Md } from "./CompanyAbout.jsx";

const MAX = 40;
const base = (s) => String(s || "").replace(/\.US$/, ""); // the list lives in App (saved in this browser + synced to the account)

const scoreColor = (s) => (s >= 7 ? "var(--green, #22c55e)" : s >= 5 ? "#eab308" : "var(--red, #ef4444)");

function Scorecard({ scores, cz }) {
  if (!scores?.length) return null;
  const avg = scores.reduce((a, s) => a + s.score, 0) / scores.length;
  return (
    <div className="an-scores">
      <div className="an-avg" style={{ borderColor: scoreColor(avg) }}>
        <b style={{ color: scoreColor(avg) }}>{avg.toFixed(1)}</b><span>/10</span>
        <small>{cz ? "celkem" : "overall"}</small>
      </div>
      <div className="an-bars">
        {scores.map((s) => (
          <div key={s.label} className="an-bar" title={s.note}>
            <span className="an-lbl">{s.label}</span>
            <span className="an-track"><span style={{ width: `${s.score * 10}%`, background: scoreColor(s.score) }} /></span>
            <b>{s.score}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

// the text without the "## Hodnocení" section (it is shown as the scorecard + notes)
function splitText(text) {
  const [main, rest] = text.split(/^##\s*Hodnocení\s*$/m);
  return { main: main.trim(), rest: rest?.trim() || "" };
}

export default function Analyses({ list = [], setList, setRemoved, portfolio, quotes, sectorOverrides, displayCcy, lang }) {
  const cz = lang !== "en";
  const [input, setInput] = useState("");
  const [openSym, setOpenSym] = useState(() => list[0]?.symbol || null);
  const [busy, setBusy] = useState(null); // symbol being analysed
  const [err, setErr] = useState(null);
  const [access, setAccess] = useState(null); // null = checking, true / false

  // only the administrator and people the administrator allowed may use the AI analyses
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const sb = await getSupabase();
        const token = sb ? (await sb.auth.getSession())?.data?.session?.access_token : null;
        if (!token) { if (live) setAccess(false); return; }
        const r = await fetch("/api/stats?access=1&symbol=-", { headers: { Authorization: `Bearer ${token}` } });
        const d = await r.json().catch(() => null);
        if (live) setAccess(d ? d.allowed === true : true); // unknown → let the server decide on "Analyzovat"
      } catch { if (live) setAccess(true); }
    })();
    return () => { live = false; };
  }, []);

  const mine = useMemo(() => {
    try {
      const { rows } = buildOverview(portfolio, quotes, displayCcy, sectorOverrides);
      const m = new Map();
      for (const r of rows) if (!m.has(r.ticker)) m.set(r.ticker, { ticker: r.ticker, name: r.name, symbol: quoteSymbol(r) });
      return [...m.values()].slice(0, 16);
    } catch { return []; }
  }, [portfolio, quotes, displayCcy, sectorOverrides]);

  async function analyse(sym, name) {
    sym = String(sym || "").trim().toUpperCase().replace(/\s+/g, "").replace(/\.US$/, ""); // "APP.US" → "APP"
    if (!sym || busy) return;
    setErr(null);
    setBusy(sym);
    try {
      const sb = await getSupabase();
      let token = sb ? (await sb.auth.getSession())?.data?.session?.access_token : null;
      if (!token && sb) token = (await sb.auth.refreshSession().catch(() => null))?.data?.session?.access_token || null;
      if (!token) { setErr("login"); return; }
      const day = new Date().toISOString().slice(0, 10);
      const r = await fetch(`/api/stats?analysis=1&symbol=${encodeURIComponent(sym)}&name=${encodeURIComponent(name || "")}&v=${day}`, { headers: { Authorization: `Bearer ${token}` } });
      const d = r.headers.get("content-type")?.includes("json") ? await r.json() : { error: r.status === 504 ? "timeout" : "failed" };
      if (d.error === "not_allowed") setAccess(false);
      if (d.error || !d.text) { setErr(d.error === "not_allowed" ? "not_allowed" : d.error === "not_configured" ? "off" : d.error === "login" ? "server_login" : d.error === "timeout" ? "timeout" : "failed"); return; }
      const item = { ...d, symbol: sym, name: d.name || name || null, savedAt: Date.now() };
      setList((cur) => [item, ...(cur || []).filter((x) => base(x.symbol) !== sym)].slice(0, MAX));
      setRemoved((r) => { if (!r?.[sym]) return r; const n = { ...r }; delete n[sym]; return n; });
      setOpenSym(sym);
    } catch { setErr("failed"); } finally { setBusy(null); }
  }

  function remove(sym) {
    const next = list.filter((x) => x.symbol !== sym);
    setList(next);
    setRemoved((r) => ({ ...(r || {}), [sym]: Date.now() }));
    if (openSym === sym) setOpenSym(next[0]?.symbol || null);
  }

  const cur = list.find((x) => x.symbol === openSym);
  const parts = cur ? splitText(cur.text) : null;
  const errText = {
    not_allowed: "",
    login: cz ? "Analýzy jsou dostupné po přihlášení." : "Sign in to use analyses.",
    off: cz ? "Analýzy zatím nejsou zapnuté (chybí klíč k AI na serveru)." : "Not enabled (no AI key on the server).",
    server_login: cz ? "Server vaše přihlášení neověřil. Zkuste se odhlásit a znovu přihlásit." : "The server could not verify your sign-in. Please sign out and in again.",
    timeout: cz ? "Analýza trvala moc dlouho. Zkuste to prosím znovu." : "Took too long – please try again.",
    failed: cz ? "Analýzu se teď nepodařilo připravit. Zkontrolujte zkratku akcie a zkuste to znovu." : "Could not prepare the analysis. Check the ticker and retry.",
  };

  return (
    <section className="card analyses">
      <h2 className="card-title">🔬 {cz ? "Analýza firmy" : "Company analysis"}</h2>
      <p className="muted small">{cz ? "Napište zkratku akcie (ticker) a AI připraví podrobný rozbor: byznys, růst, finanční zdraví, ocenění, konkurenci, scénáře, rizika a celkové hodnocení." : "Type a ticker and AI prepares an in-depth analysis with a scorecard."}</p>
      {access === false && (
        <div className="an-locked">
          <b>🔒 {cz ? "Analýzy jsou zatím jen pro pozvané" : "Analyses are invite-only for now"}</b>
          <p className="small">{cz ? "Každá analýza stojí peníze za výpočet AI, proto je tato funkce zatím dostupná jen lidem, kterým ji povolí správce aplikace. Pokud ji chcete používat, napište správci." : "Each analysis costs money, so this feature is only available to people the app administrator allows. Write to the administrator to ask for access."}</p>
          <button className="btn small" onClick={() => window.dispatchEvent(new Event("ea-support"))}>💬 {cz ? "Napsat správci" : "Contact the administrator"}</button>
        </div>
      )}
      {access !== false && <><form className="an-form" onSubmit={(e) => { e.preventDefault(); analyse(input); }}>
        <input value={input} onChange={(e) => setInput(e.target.value.toUpperCase())} placeholder={cz ? "např. AAPL, NVDA, MSFT" : "e.g. AAPL, NVDA"} aria-label="Ticker" maxLength={20} disabled={!!busy} />
        <button className="btn" type="submit" disabled={!!busy || !input.trim()}>✨ {cz ? "Analyzovat" : "Analyse"}</button>
      </form>
      {mine.length > 0 && (
        <div className="an-chips">
          <span className="muted tiny">{cz ? "Moje akcie:" : "My stocks:"}</span>
          {mine.map((m) => <button key={m.ticker} className={`chip ${busy && busy === String(m.symbol || m.ticker).toUpperCase().replace(/\.US$/, "") ? "on" : ""}`} disabled={!!busy} onClick={() => { setInput(String(m.ticker).toUpperCase()); analyse(m.symbol || m.ticker, m.name); }}>{m.ticker}</button>)}
        </div>
      )}</>}
      {busy && <p className="muted small about-wait">⏳ {cz ? `AI analyzuje ${busy}… hledá nejnovější informace, může to trvat až minutu.` : `Analysing ${busy}… up to a minute.`}</p>}
      {err && errText[err] && <p className="an-err small">{errText[err]}</p>}

      {list.length > 0 && (
        <>
          <h3 className="an-sub">{cz ? "Moje analýzy" : "My analyses"}</h3>
          <div className="an-list">
            {list.map((x) => {
              const avg = x.scores?.length ? x.scores.reduce((a, s) => a + s.score, 0) / x.scores.length : null;
              return (
                <button key={x.symbol} className={`an-item ${x.symbol === openSym ? "active" : ""}`} onClick={() => setOpenSym(x.symbol)}>
                  <b>{base(x.symbol)}</b>
                  {avg != null && <span className="an-mini" style={{ color: scoreColor(avg) }}>{avg.toFixed(1)}</span>}
                  <small>{new Date(x.date).toLocaleDateString(cz ? "cs-CZ" : "en-US")}</small>
                </button>
              );
            })}
          </div>
        </>
      )}

      {cur && (
        <article className="an-doc">
          <div className="an-doc-head">
            <div>
              <h3>{cur.name ? `${cur.name} (${base(cur.symbol)})` : base(cur.symbol)}</h3>
              <span className="muted tiny">{cz ? "Analýza ze dne" : "Analysis from"} {new Date(cur.date).toLocaleDateString(cz ? "cs-CZ" : "en-US")}</span>
            </div>
            <div className="an-actions">
              <button className="btn small secondary" disabled={!!busy} onClick={() => analyse(cur.symbol, cur.name)}>🔄 {cz ? "Aktualizovat" : "Refresh"}</button>
              <button className="btn small secondary" onClick={() => { if (confirm(cz ? `Smazat analýzu ${base(cur.symbol)}?` : `Delete ${base(cur.symbol)}?`)) remove(cur.symbol); }}>🗑️</button>
            </div>
          </div>
          <Scorecard scores={cur.scores} cz={cz} />
          {parts.rest && <details className="an-why"><summary>{cz ? "Proč takové hodnocení" : "Why these scores"}</summary><Md text={parts.rest} /></details>}
          <Md text={parts.main} />
          {cur.sources?.length > 0 && (
            <details className="about-src">
              <summary>{cz ? "Zdroje" : "Sources"} ({cur.sources.length})</summary>
              <ul>{cur.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}</ul>
            </details>
          )}
          <p className="muted tiny">{cz ? "Analýzu připravila AI z veřejných zdrojů. Může obsahovat chyby a není to investiční doporučení." : "AI analysis from public sources. May contain errors – not investment advice."}</p>
        </article>
      )}
    </section>
  );
}
