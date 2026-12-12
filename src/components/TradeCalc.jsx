import { useEffect, useState } from "react";
import { fmtMoney, fmtNum, fmtPct, parseNum } from "../lib/format.js";
import { fxRate } from "../data/provider.js";
import { sk } from "../lib/tr.js";

const L = {
  cz: {
    inputs: "Zadání obchodu", outputs: "Výsledek", symbol: "Akcie (nepovinné)", symbolPh: "např. AAPL", priceCcy: "Měna ceny akcie",
    dir: "Směr obchodu", long: "Long – nákup", short: "Short – prodej", nlv: "Velikost účtu", usePf: "Vzít hodnotu portfolia",
    exposure: "Kolik účtu do obchodu", stop: "Stop loss", entry: "Vstupní cena", slPrice: "Stop loss cena", target: "Cílová cena",
    hint: "Stop loss zadejte cenou, nebo procenty posuvníkem – druhá hodnota se dopočítá sama.",
    rounding: "Počet akcií", rNone: "Přesně (zlomky)", rDown: "Zaokrouhlit dolů", rNear: "Zaokrouhlit",
    save: "Uložit výpočet", reset: "Nový výpočet", saved: "Uložené výpočty", none: "Zatím nic uloženo.", load: "Načíst", del: "Smazat",
    shares: "Počet akcií", r: "Poměr zisk / riziko", rHint: (r) => sk`Na 1 riskovanou korunu cílíte ${r} Kč zisku.`,
    size: "Velikost pozice", ofNlv: "Podíl z účtu", targetPct: "Cíl – zhodnocení", stopPct: "Stop – pokles",
    gainShare: "Zisk na akcii", lossShare: "Ztráta na akcii", gainTrade: "Zisk při cíli", lossTrade: "Ztráta při stop lossu",
    accGain: "Účet při cíli", accLoss: "Účet při stop lossu", vEntry: "Vstup", vStop: "Stop", vTarget: "Cíl",
    bad: "Zkontrolujte ceny: u nákupu musí být stop pod vstupem a cíl nad ním (u prodeje naopak).",
    good: "Dobrý poměr – zisk je aspoň 2× větší než riziko.", ok: "Poměr je slabší – zvažte bližší stop nebo vyšší cíl.", risk1: (p) => sk`Při stop lossu přijdete o ${p} účtu.`,
    note: "Kalkulačka je pomůcka pro plánování, ne investiční doporučení.",
  },
  en: {
    inputs: "Trade inputs", outputs: "Result", symbol: "Stock (optional)", symbolPh: "e.g. AAPL", priceCcy: "Price currency",
    dir: "Direction", long: "Long – buy", short: "Short – sell", nlv: "Account size", usePf: "Use portfolio value",
    exposure: "Share of account in the trade", stop: "Stop loss", entry: "Entry price", slPrice: "Stop loss price", target: "Target price",
    hint: "Enter the stop as a price or as a percentage with the slider – the other value is calculated.",
    rounding: "Share count", rNone: "Exact (fractions)", rDown: "Round down", rNear: "Round",
    save: "Save calculation", reset: "New calculation", saved: "Saved calculations", none: "Nothing saved yet.", load: "Load", del: "Delete",
    shares: "Shares", r: "Reward / risk", rHint: (r) => `For every 1 you risk you aim to make ${r}.`,
    size: "Position size", ofNlv: "Share of account", targetPct: "Target – gain", stopPct: "Stop – drop",
    gainShare: "Gain per share", lossShare: "Loss per share", gainTrade: "Gain at target", lossTrade: "Loss at stop",
    accGain: "Account at target", accLoss: "Account at stop", vEntry: "Entry", vStop: "Stop", vTarget: "Target",
    bad: "Check the prices: for a buy the stop must be below entry and the target above it (reverse for a sell).",
    good: "Good ratio – the gain is at least 2× the risk.", ok: "Weaker ratio – consider a tighter stop or a higher target.", risk1: (p) => `At the stop you lose ${p} of the account.`,
    note: "This calculator is a planning aid, not investment advice.",
  },
};
const KEY = "ea_trade_calc_v1";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const store = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignore */ } };
const DEF = { symbol: "", priceCcy: "USD", dir: "long", nlv: "", nlvCcy: "CZK", exposure: 25, stopPct: 8, entry: "", sl: "", target: "", round: "none" };

export default function TradeCalc({ lang, quotes = {}, portfolioValue, portfolioCcy }) {
  const T = sk(L[lang] || L.cz);
  const st = load();
  const [f, setF] = useState(() => ({ ...DEF, nlv: portfolioValue ? String(Math.round(portfolioValue)) : "", nlvCcy: portfolioCcy || "CZK", ...(st.current || {}) }));
  const [saved, setSaved] = useState(() => st.saved || []);
  useEffect(() => { store({ current: f, saved }); }, [f, saved]);
  const set = (patch) => setF((o) => ({ ...o, ...patch }));
  const long = f.dir === "long";

  const entry = parseNum(f.entry), target = parseNum(f.target), nlv = parseNum(f.nlv);
  // stop: price ⇄ percent
  const onStopPct = (pct) => set({ stopPct: pct, sl: Number.isFinite(entry) ? String(+(entry * (long ? 1 - pct / 100 : 1 + pct / 100)).toFixed(2)) : f.sl });
  const onSlPrice = (v) => { const p = parseNum(v); set({ sl: v, stopPct: Number.isFinite(p) && Number.isFinite(entry) && entry > 0 ? +Math.abs((1 - p / entry) * 100).toFixed(2) : f.stopPct }); };
  const onEntry = (v) => { const e = parseNum(v); set({ entry: v, sl: Number.isFinite(e) ? String(+(e * (long ? 1 - f.stopPct / 100 : 1 + f.stopPct / 100)).toFixed(2)) : f.sl }); };
  const onDir = (dir) => { const e = entry; set({ dir, sl: Number.isFinite(e) ? String(+(e * (dir === "long" ? 1 - f.stopPct / 100 : 1 + f.stopPct / 100)).toFixed(2)) : f.sl }); };
  const onSymbol = (v) => {
    const tk = v.toUpperCase();
    const q = quotes[tk];
    if (q && Number.isFinite(q.price) && !f.entry) set({ symbol: tk, priceCcy: q.currency || f.priceCcy, entry: String(q.price), sl: String(+(q.price * (long ? 1 - f.stopPct / 100 : 1 + f.stopPct / 100)).toFixed(2)) });
    else set({ symbol: tk });
  };

  const sl = parseNum(f.sl);
  const k = fxRate(f.nlvCcy, f.priceCcy); // account currency → price currency
  const budget = Number.isFinite(nlv) ? nlv * k * (f.exposure / 100) : NaN;
  let shares = Number.isFinite(budget) && entry > 0 ? budget / entry : NaN;
  if (f.round === "down") shares = Math.floor(shares);
  if (f.round === "near") shares = Math.round(shares);
  const gps = long ? target - entry : entry - target;
  const lps = long ? entry - sl : sl - entry;
  const valid = entry > 0 && lps > 0 && gps > 0;
  const R = valid ? gps / lps : NaN;
  const size = shares * entry;
  const gain = shares * gps, loss = shares * lps;
  const nlvP = Number.isFinite(nlv) ? nlv * k : NaN;
  const cur = f.priceCcy;
  const m = (v, d = 2) => fmtMoney(v, cur, lang, d);
  const signed = (v, d = 2) => (Number.isFinite(v) ? `${v >= 0 ? "+" : "−"}${fmtMoney(Math.abs(v), cur, lang, d)}` : "—");

  // price ladder (stop … entry … target)
  const lo = Math.min(sl, entry, target), hi = Math.max(sl, entry, target);
  const posOf = (v) => (hi > lo ? ((v - lo) / (hi - lo)) * 100 : 50);
  const ringC = 2 * Math.PI * 40;
  const rFill = Number.isFinite(R) ? Math.min(1, R / 5) : 0;
  const rColor = !Number.isFinite(R) ? "var(--muted)" : R >= 2 ? "#1fc95f" : R >= 1 ? "#f2b544" : "#ff5c6c";

  return (
    <div className="tc">
      <div className="tc-grid">
        <section className="panel tc-in">
          <h3 className="card-title">{T.inputs}</h3>
          <div className="tc-row2">
            <label>{T.symbol}<input value={f.symbol} placeholder={T.symbolPh} onChange={(e) => onSymbol(e.target.value)} /></label>
            <label>{T.priceCcy}<select value={f.priceCcy} onChange={(e) => set({ priceCcy: e.target.value })}>{["USD", "EUR", "CZK", "GBP"].map((c) => <option key={c}>{c}</option>)}</select></label>
          </div>
          <div className="tc-lbl">{T.dir}</div>
          <div className="tc-dir">
            <button className={long ? "on long" : ""} onClick={() => onDir("long")}>▲ {T.long}</button>
            <button className={!long ? "on short" : ""} onClick={() => onDir("short")}>▼ {T.short}</button>
          </div>
          <div className="tc-lbl">{T.nlv}</div>
          <div className="tc-nlv">
            <input inputMode="decimal" value={f.nlv} onChange={(e) => set({ nlv: e.target.value })} />
            <select value={f.nlvCcy} onChange={(e) => set({ nlvCcy: e.target.value })}>{["CZK", "USD", "EUR"].map((c) => <option key={c}>{c}</option>)}</select>
            {portfolioValue > 0 && <button className="btn secondary small" onClick={() => set({ nlv: String(Math.round(portfolioValue)), nlvCcy: portfolioCcy })}>{T.usePf}</button>}
          </div>
          <div className="tc-slider">
            <div className="tc-sl-head"><span>{T.exposure}</span><b>{fmtPct(f.exposure, lang, 1, false)}</b></div>
            <input type="range" min="1" max="100" step="0.5" value={f.exposure} onChange={(e) => set({ exposure: +e.target.value })} className="rg-blue" style={{ "--p": `${f.exposure}%` }} />
          </div>
          <div className="tc-slider">
            <div className="tc-sl-head"><span>{T.stop}</span><b>{fmtPct(f.stopPct, lang, 2, false)}</b></div>
            <input type="range" min="0.5" max="30" step="0.25" value={f.stopPct} onChange={(e) => onStopPct(+e.target.value)} className="rg-red" style={{ "--p": `${((f.stopPct - 0.5) / 29.5) * 100}%` }} />
          </div>
          <div className="tc-row3">
            <label>{T.entry}<input inputMode="decimal" value={f.entry} onChange={(e) => onEntry(e.target.value)} /></label>
            <label className="red">{T.slPrice}<input inputMode="decimal" value={f.sl} onChange={(e) => onSlPrice(e.target.value)} /></label>
            <label className="green">{T.target}<input inputMode="decimal" value={f.target} onChange={(e) => set({ target: e.target.value })} /></label>
          </div>
          <p className="muted tiny">{T.hint}</p>
          <div className="tc-lbl">{T.rounding}</div>
          <div className="seg small tc-round">
            {[["none", T.rNone], ["down", T.rDown], ["near", T.rNear]].map(([k2, l]) => <button key={k2} className={f.round === k2 ? "active" : ""} onClick={() => set({ round: k2 })}>{l}</button>)}
          </div>
          <div className="tc-actions">
            <button className="btn" disabled={!valid} onClick={() => setSaved((s) => [{ ...f, at: new Date().toISOString(), R, shares }, ...s].slice(0, 30))}>{T.save}</button>
            <button className="btn secondary" onClick={() => setF({ ...DEF, nlv: f.nlv, nlvCcy: f.nlvCcy })}>{T.reset}</button>
          </div>
        </section>

        <section className="panel tc-out">
          <h3 className="card-title">{T.outputs}</h3>
          <div className="tc-hero">
            <div>
              <div className="tc-lbl">{T.shares}</div>
              <div className="tc-big">{Number.isFinite(shares) ? fmtNum(shares, lang, f.round === "none" ? 2 : 0) : "—"}</div>
              {f.symbol && <div className="muted small">{f.symbol} · {long ? T.long : T.short}</div>}
            </div>
            <div className="tc-r">
              <svg viewBox="0 0 100 100" width="96" height="96">
                <circle cx="50" cy="50" r="40" className="tc-r-track" />
                <circle cx="50" cy="50" r="40" fill="none" stroke={rColor} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${rFill * ringC} ${ringC}`} transform="rotate(-90 50 50)" />
                <text x="50" y="56" textAnchor="middle" className="tc-r-num" fill={rColor}>{Number.isFinite(R) ? `${fmtNum(R, lang, 2)}R` : "—"}</text>
              </svg>
              <div className="muted tiny" style={{ maxWidth: 120 }}>{T.r}</div>
            </div>
          </div>

          {valid ? (
            <div className="tc-ladder">
              <div className="tc-bar">
                <span className="tc-seg red" style={{ left: `${Math.min(posOf(sl), posOf(entry))}%`, width: `${Math.abs(posOf(entry) - posOf(sl))}%` }} />
                <span className="tc-seg green" style={{ left: `${Math.min(posOf(entry), posOf(target))}%`, width: `${Math.abs(posOf(target) - posOf(entry))}%` }} />
                {[["stop", sl, T.vStop], ["entry", entry, T.vEntry], ["target", target, T.vTarget]].map(([c, v, l]) => (
                  <span key={c} className={`tc-mark ${c}`} style={{ left: `${posOf(v)}%` }}><i /><em>{l}<b>{fmtNum(v, lang, 2)}</b></em></span>
                ))}
              </div>
            </div>
          ) : <div className="hint-box" style={{ margin: "10px 0" }}>{T.bad}</div>}

          <div className="tc-cards">
            <div><span>{T.size}</span><b>{m(size)}</b></div>
            <div><span>{T.ofNlv}</span><b>{fmtPct(nlvP ? (size / nlvP) * 100 : NaN, lang, 1, false)}</b></div>
            <div><span>{T.targetPct}</span><b className="up">{fmtPct(valid ? (gps / entry) * 100 : NaN, lang, 2)}</b></div>
            <div><span>{T.stopPct}</span><b className="down">{fmtPct(valid ? (-lps / entry) * 100 : NaN, lang, 2)}</b></div>
            <div><span>{T.gainShare}</span><b className="up">{valid ? signed(gps) : "—"}</b></div>
            <div><span>{T.lossShare}</span><b className="down">{valid ? signed(-lps) : "—"}</b></div>
            <div className="g"><span>{T.gainTrade}</span><b className="up">{valid ? signed(gain) : "—"}</b></div>
            <div className="r"><span>{T.lossTrade}</span><b className="down">{valid ? signed(-loss) : "—"}</b></div>
            <div><span>{T.accGain}</span><b className="up">{valid && nlvP ? fmtPct((gain / nlvP) * 100, lang, 2) : "—"}</b></div>
            <div><span>{T.accLoss}</span><b className="down">{valid && nlvP ? fmtPct((-loss / nlvP) * 100, lang, 2) : "—"}</b></div>
          </div>
          {valid && (
            <ul className="tc-tips">
              <li className={R >= 2 ? "up" : "warn"}>{R >= 2 ? T.good : T.ok}</li>
              {nlvP > 0 && <li className={loss / nlvP > 0.02 ? "warn" : "muted"}>{T.risk1(fmtPct((loss / nlvP) * 100, lang, 2, false))}</li>}
            </ul>
          )}
          <p className="muted tiny">{T.note}</p>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 14 }}>
        <h3 className="card-title">{T.saved}</h3>
        {!saved.length ? <p className="muted small">{T.none}</p> : (
          <ul className="tc-saved">
            {saved.map((x, i) => (
              <li key={x.at}>
                <span className={`tc-dirtag ${x.dir}`}>{x.dir === "long" ? "▲" : "▼"}</span>
                <b>{x.symbol || "—"}</b>
                <span className="muted small">{fmtNum(parseNum(x.entry), lang, 2)} → {fmtNum(parseNum(x.target), lang, 2)} · SL {fmtNum(parseNum(x.sl), lang, 2)} {x.priceCcy}</span>
                <span className="tc-rtag">{fmtNum(x.R, lang, 2)}R</span>
                <span className="muted small">{new Date(x.at).toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"))}</span>
                <span className="tc-sv-act">
                  <button className="mini" onClick={() => { const { at, R: _r, shares: _s, ...rest } = x; setF({ ...DEF, ...rest }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{T.load}</button>
                  <button className="mini danger" onClick={() => setSaved((s) => s.filter((_, j) => j !== i))}>{T.del}</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
