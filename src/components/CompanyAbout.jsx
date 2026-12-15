// "🏢 O firmě a výhled" in the stock detail: an AI write-up (Claude + web search) of what the
// company does, its latest deals and contracts, what it is building, the last results and the
// outlook for the next quarter. Cached per stock until the next earnings date / for a month
// (in this browser and on the server), so it is not generated again on every open.
import { useEffect, useState } from "react";
import { getSupabase } from "../lib/supabase.js";
import { isPreviewFree } from "../lib/previewFree.js";
import { sk } from "../lib/tr.js";

const CACHE = "ea_about_v1";
const readCache = () => { if (isPreviewFree()) return {}; try { return JSON.parse(localStorage.getItem(CACHE)) || {}; } catch { return {}; } };
const writeCache = (k, v) => {
  try {
    const c = readCache();
    c[k] = v;
    const keys = Object.keys(c);
    for (const old of keys.slice(0, Math.max(0, keys.length - 60))) delete c[old]; // keep the newest 60
    localStorage.setItem(CACHE, JSON.stringify(c));
  } catch { /* storage full / private mode */ }
};

// tiny Markdown → React: "## heading", "- bullet", **bold**
function inline(s) {
  return s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (/^\*\*[^*]+\*\*$/.test(p) ? <b key={i}>{p.slice(2, -2)}</b> : p));
}
export function Md({ text }) {
  const out = [];
  let list = [], rows = [];
  const cells = (l) => l.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  const flushTable = () => {
    if (!rows.length) return;
    const [head, ...body] = rows.filter((r) => !/^\|?[\s:|-]+\|?$/.test(r)).map(cells);
    out.push(<div key={`t${out.length}`} className="an-table-wrap"><table className="an-table"><thead><tr>{head.map((c, i) => <th key={i}>{inline(c)}</th>)}</tr></thead><tbody>{body.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody></table></div>);
    rows = [];
  };
  const flush = () => { flushTable(); if (list.length) { out.push(<ul key={`u${out.length}`}>{list.map((x, i) => <li key={i}>{inline(x)}</li>)}</ul>); list = []; } };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    if (/^\|.*\|$/.test(line)) { if (list.length) flush(); rows.push(line); continue; }
    flushTable();
    if (/^#{2,4}\s/.test(line)) { flush(); out.push(<h4 key={`h${out.length}`}>{sk(line.replace(/^#+\s*/, ""))}</h4>); continue; }
    if (/^[-*•]\s/.test(line)) { list.push(line.replace(/^[-*•]\s+/, "")); continue; }
    flush();
    out.push(<p key={`p${out.length}`}>{inline(line)}</p>);
  }
  flush();
  return <div className="about-md">{out}</div>;
}

export default function CompanyAbout({ symbol, name, nextEarnings, auto, lang }) {
  const cz = lang !== "en";
  // a new version after each earnings date, at the latest once a month
  const version = `${nextEarnings || ""}|${new Date().toISOString().slice(0, 7)}`;
  const key = `${symbol}|${version}`;
  const [data, setData] = useState(() => readCache()[key] || null);
  const [state, setState] = useState("idle"); // idle | loading | error | login | off
  const [open, setOpen] = useState(true);

  async function load() {
    setState("loading");
    try {
      const sb = await getSupabase();
      const token = sb ? (await sb.auth.getSession())?.data?.session?.access_token : null;
      if (!token) { setState("login"); return; }
      const r = await fetch(`/api/stats?about=1&symbol=${encodeURIComponent(symbol)}&name=${encodeURIComponent(name || "")}&v=${encodeURIComponent(version)}${lang === "sk" ? "&lang=sk" : ""}`, { headers: { Authorization: `Bearer ${token}` } });
      const d = r.headers.get("content-type")?.includes("json") ? await r.json() : { error: "failed" };
      if (d.error === "not_configured") { setState("off"); return; }
      if (d.error === "login") { setState("login"); return; }
      if (d.error === "not_allowed") { setState("locked"); return; }
      if (d.error || !d.text) { setState("error"); return; }
      writeCache(key, d);
      setData(d);
      setState("idle");
    } catch { setState("error"); }
  }

  useEffect(() => {
    const cached = readCache()[key] || null;
    setData(cached);
    setState("idle");
    if (!cached && auto) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, auto]);

  return (
    <div className="panel about-panel">
      <div className="about-head">
        <h3 className="card-title">🏢 {cz ? sk("O firmě a výhled") : "Company & outlook"}</h3>
        {data && <button className="about-toggle" onClick={() => setOpen((v) => !v)}>{open ? (cz ? sk("Skrýt") : "Hide") : (cz ? sk("Zobrazit") : "Show")}</button>}
      </div>
      {data && open && (
        <>
          <Md text={data.text} />
          {data.sources?.length > 0 && (
            <details className="about-src">
              <summary>{cz ? sk("Zdroje") : "Sources"} ({data.sources.length})</summary>
              <ul>{data.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}</ul>
            </details>
          )}
          <p className="muted tiny">{cz ? sk`Rozbor připravila AI z veřejných zdrojů k ${new Date(data.date).toLocaleDateString("cs-CZ")}. Může obsahovat chyby – není to investiční doporučení. Obnoví se po dalších výsledcích firmy.` : `AI write-up from public sources as of ${data.date}. May contain errors – not investment advice.`}</p>
        </>
      )}
      {!data && state === "idle" && (
        <div className="about-cta">
          <span className="muted small">{cz ? sk("Čím se firma zabývá, aktuální zakázky a smlouvy, co chystá a jak by se jí mělo dařit v dalším kvartálu.") : "What the company does, latest deals, plans and next-quarter outlook."}</span>
          <button className="btn small" onClick={load}>✨ {cz ? sk("Připravit rozbor") : "Prepare write-up"}</button>
        </div>
      )}
      {state === "loading" && <p className="muted small about-wait">⏳ {cz ? sk("AI hledá nejnovější zprávy a připravuje rozbor… může to trvat až minutu.") : "Researching… up to a minute."}</p>}
      {state === "error" && <p className="muted small">{cz ? sk("Rozbor se teď nepodařilo připravit.") : "Could not prepare the write-up."} <button className="linkish" onClick={load}>{cz ? sk("Zkusit znovu") : "Retry"}</button></p>}
      {state === "login" && <p className="muted small">{cz ? sk("Rozbor je dostupný po přihlášení.") : "Sign in to see the write-up."}</p>}
      {state === "locked" && <p className="muted small">🔒 {cz ? sk("Rozbor firmy od AI je součástí Premium.") : "The AI company overview is part of Premium."} <button className="linkish" onClick={() => window.dispatchEvent(new Event("ea-premium"))}>👑 {cz ? sk("Pořídit Premium") : "Get Premium"}</button></p>}
      {state === "off" && <p className="muted small">{cz ? sk("Rozbory firem zatím nejsou zapnuté (chybí klíč k AI na serveru).") : "Not enabled yet (no AI key on the server)."}</p>}
    </div>
  );
}
