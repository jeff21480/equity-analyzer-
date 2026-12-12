import { useEffect, useState } from "react";
import { recommendModel } from "../lib/recommendModel.js";
import { getStats, getQuotes, getFundamentals } from "../data/provider.js";
import { VT } from "../valuationText.js";
import { MODELS, TYPE_TO_MODEL, dcfFcf, dcfRevenue, ddm, peMultiple, graham, bookValue } from "../lib/valuation.js";
import { fmtMoney, fmtPct, parseNum, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

// Field kinds: money = scaled by units (DCF models), pct = percent, num = plain number, int = whole number
const FIELDS = {
  dcf: [["fcf", "money"], ["g", "pct"], ["years", "int"], ["r", "pct"], ["gT", "pct"], ["spread", "pct"], ["shares", "money"], ["cash", "money", true], ["debt", "money", true]],
  revenue: [["revenue", "money"], ["g", "pct"], ["m0", "pct"], ["m1", "pct"], ["years", "int"], ["r", "pct"], ["gT", "pct"], ["spread", "pct"], ["shares", "money"], ["cash", "money", true], ["debt", "money", true]],
  ddm: [["d0", "num"], ["g1", "pct"], ["years", "int"], ["gT", "pct"], ["r", "pct"], ["spread", "pct"]],
  pe: [["eps", "num"], ["g", "pct"], ["peBear", "num"], ["peBase", "num"], ["peBull", "num"]],
  graham: [["eps", "num"], ["gPct", "num"], ["yPct", "num"], ["spread", "num"]],
  pb: [["bvps", "num"], ["roe", "pct"], ["g", "pct"], ["r", "pct"], ["spread", "pct"]],
};

// Defaults (assumptions) and illustrative example inputs – NOT real company data.
const DEFAULTS = {
  dcf: { years: "10", r: "9", gT: "2.5", g: "10", spread: "2" },
  revenue: { years: "10", r: "10", gT: "2.5", g: "20", m0: "-5", m1: "20", spread: "4" },
  ddm: { years: "5", r: "8", gT: "3", g1: "6", spread: "1" },
  pe: { g: "8" },
  graham: { yPct: "5", spread: "2" },
  pb: { r: "10", g: "3", spread: "2" },
};
const EXAMPLES = {
  dcf: { ticker: "EXAMPLE", price: "52", units: "b", fcf: "10", g: "10", years: "10", r: "9", gT: "2.5", spread: "2", shares: "5", cash: "20", debt: "10" },
  revenue: { ticker: "EXAMPLE", price: "40", units: "b", revenue: "2", g: "25", m0: "-5", m1: "20", years: "10", r: "11", gT: "3", spread: "5", shares: "0.5", cash: "1", debt: "0.3" },
  ddm: { ticker: "EXAMPLE", price: "60", d0: "2", g1: "5", years: "5", gT: "3", r: "7.5", spread: "1" },
  pe: { ticker: "EXAMPLE", price: "150", eps: "6.5", g: "8", peBear: "18", peBase: "24", peBull: "30" },
  graham: { ticker: "EXAMPLE", price: "90", eps: "5", gPct: "6", yPct: "5", spread: "2" },
  pb: { ticker: "EXAMPLE", price: "200", bvps: "110", roe: "15", g: "4", r: "10", spread: "2" },
};

// Builds model inputs from key statistics (per-share basis, units = raw). Returns null when data is missing.
const r1 = (v, d = 2) => (Number.isFinite(v) ? String(Math.round(v * 10 ** d) / 10 ** d) : "");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function autoInputs(model, st, f, price) {
  if (!st) return null;
  const g = clamp(Number.isFinite(st.revGrowth) ? st.revGrowth : 6, -5, 25);
  // per-share data can come in the company's reporting currency or per ordinary share (TSM: TWD, 1 ADR = 5 shares),
  // while P/E is a plain ratio → when EPS does not match price / P/E, rescale every per-share figure to the quote
  const implied = Number.isFinite(st.pe) && st.pe > 0 && price ? price / st.pe : NaN;
  const k = Number.isFinite(st.eps) && st.eps > 0 && implied > 0 && (st.eps / implied > 1.5 || st.eps / implied < 0.67) ? implied / st.eps : 1;
  const eps = Number.isFinite(st.eps) && st.eps > 0 ? st.eps * k : implied;
  switch (model) {
    case "dcf": {
      const fcf = Number.isFinite(st.fcfPerShare) ? st.fcfPerShare * k : eps;
      if (!(fcf > 0)) return null;
      return { fcf: r1(fcf, 3), g: r1(clamp(g, 0, 12), 1), years: "10", r: "9", gT: "2.5", spread: "2", shares: "1", cash: "0", debt: "0" };
    }
    case "revenue": {
      const rps = Number.isFinite(st.ps) && st.ps > 0 && price ? price / st.ps : NaN;
      if (!(rps > 0)) return null;
      return { revenue: r1(rps, 3), g: r1(clamp(g, 10, 40), 1), m0: r1(Number.isFinite(st.netMargin) ? st.netMargin : -5, 1), m1: "20", years: "10", r: "10", gT: "2.5", spread: "4", shares: "1", cash: "0", debt: "0" };
    }
    case "ddm": {
      // dividend from the yield (a ratio, currency-safe) unless the per-share figure agrees with it
      const fromYield = f?.dividendYield > 0 && price ? (price * f.dividendYield) / 100 : NaN;
      const raw = Number.isFinite(f?.dividendAnnual) && f.dividendAnnual > 0 ? f.dividendAnnual : NaN;
      const d0 = raw > 0 && (!(fromYield > 0) || (raw / fromYield < 1.5 && raw / fromYield > 0.67)) ? raw : fromYield;
      if (!(d0 > 0)) return null;
      return { d0: r1(d0, 3), g1: r1(clamp(g, 0, 8), 1), years: "5", gT: "3", r: "8", spread: "1" };
    }
    case "pe": {
      if (!(eps > 0)) return null;
      const pe = Number.isFinite(st.pe) && st.pe > 0 ? clamp(st.pe, 8, 40) : 18;
      return { eps: r1(eps, 2), g: r1(clamp(Number.isFinite(st.epsGrowth) ? st.epsGrowth : g, 0, 20), 1), peBear: r1(pe * 0.75, 1), peBase: r1(pe, 1), peBull: r1(pe * 1.25, 1) };
    }
    case "graham": {
      if (!(eps > 0)) return null;
      return { eps: r1(eps, 2), gPct: r1(clamp(g, 0, 15), 1), yPct: "4.5", spread: "2" };
    }
    case "pb": {
      const bvps = Number.isFinite(st.pb) && st.pb > 0 && price ? price / st.pb : NaN;
      if (!(bvps > 0)) return null;
      return { bvps: r1(bvps, 2), roe: r1(clamp(Number.isFinite(st.roe) ? st.roe : 10, 0, 30), 1), g: "3", r: "10", spread: "2" };
    }
    default: return null;
  }
}

export default function Valuation({ lang, toast, saveLimit = null, onSave, onBack, backLabel, preset, quotes = {}, fundamentals = {} }) {
  const V = sk(VT[lang] || VT.cz);
  const [model, setModel] = useState("dcf");
  const [common, setCommon] = useState({ ticker: "", currency: "USD", price: "", mos: "0", units: "raw" });
  const [vals, setVals] = useState({ ...DEFAULTS.dcf });
  const [res, setRes] = useState(null);
  const [helperType, setHelperType] = useState("");
  const [showHelper, setShowHelper] = useState(false);
  const [tkInput, setTkInput] = useState("");
  const [advice, setAdvice] = useState(null); // { ticker, model, reasons, ... }
  const [busyAdv, setBusyAdv] = useState(false);
  const [autoInfo, setAutoInfo] = useState(null); // { demo } | { missing }
  async function advise(e, tkOverride, nameHint) {
    e?.preventDefault();
    const tk = String(tkOverride ?? tkInput).trim().toUpperCase();
    if (!tk) return;
    setBusyAdv(true);
    let q = quotes[tk] || quotes[`${tk}.US`];
    if (!q) { try { q = (await getQuotes([tk])).quotes[tk]; } catch { /* ignore */ } }
    let st = null;
    try { st = await getStats(tk, q?.price); } catch { /* ignore */ }
    let fund = fundamentals[tk] || fundamentals[`${tk}.US`];
    if (!fund) { try { fund = (await getFundamentals([tk], { [tk]: q?.price })).data[tk]; } catch { /* ignore */ } }
    const name = nameHint || q?.name || (st && !st.demo ? st.name : "") || "";
    const rec = recommendModel(tk, { name, stats: st, fund, lang });
    setAdvice({ ticker: tk, name, ...rec });
    setBusyAdv(false);
    // prefill: ticker, price, currency + switch to the recommended model
    setCommon((c) => ({ ...c, ticker: tk, price: Number.isFinite(q?.price) ? String(Math.round(q.price * 100) / 100) : c.price, currency: q?.currency || c.currency }));
    const all = Object.fromEntries(MODELS.map((m) => [m, autoInputs(m, st, fund, q?.price)]));
    setAutoAll(all);
    if (rec.model) {
      const auto = all[rec.model];
      setModel(rec.model);
      setVals(auto ? { ...DEFAULTS[rec.model], ...auto } : { ...DEFAULTS[rec.model] });
      setCommon((c) => ({ ...c, units: "raw" }));
      setAutoInfo(auto ? { demo: !!st?.demo } : { missing: true });
      setRes(null);
    }
  }

  useEffect(() => {
    if (!preset) return;
    setCommon((c) => ({ ...c, ticker: preset.ticker || preset.name || "", currency: preset.currency || "USD", price: preset.price != null ? String(preset.price) : "" }));
    if (preset.model && FIELDS[preset.model]) {
      setModel(preset.model);
      setVals(preset.inputs || { ...DEFAULTS[preset.model] });
      if (preset.inputs?.units) setCommon((c) => ({ ...c, units: preset.inputs.units }));
    }
    setRes(preset.base != null ? { ...preset, warns: [] } : null);
    // opened from the watchlist / stock detail (no saved model yet): recommend a model and
    // fill in every input automatically – the user only presses "Spočítat odhad hodnoty"
    if (!preset.model && preset.base == null && preset.ticker) {
      setTkInput(preset.ticker);
      advise(null, preset.ticker, preset.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  // inputs prepared from the company's data for every model (so switching models keeps them filled)
  const [autoAll, setAutoAll] = useState(null);
  function pickModel(m) {
    setModel(m);
    const a = autoAll?.[m];
    setVals(a ? { ...DEFAULTS[m], ...a } : { ...DEFAULTS[m] });
    if (a) setCommon((c) => ({ ...c, units: "raw" }));
    setRes(null);
  }

  const M = V.models[model];
  const scale = common.units === "m" ? 1e6 : common.units === "b" ? 1e9 : 1;

  function num(k, kind, optional) {
    const v = parseNum(vals[k]);
    if (!Number.isFinite(v)) return optional ? 0 : NaN;
    if (kind === "pct") return v / 100;
    if (kind === "money") return v * scale;
    if (kind === "int") return Math.round(v);
    return v;
  }

  function calc() {
    const x = {};
    for (const [k, kind, opt] of FIELDS[model]) x[k] = num(k, kind, opt);
    if (Object.values(x).some((v) => !Number.isFinite(v)) || (x.years != null && (x.years < 1 || x.years > 50))) return toast(V.errInput);
    if (["dcf", "revenue", "ddm"].includes(model) && x.r <= x.gT) return toast(V.errRates);
    if (model === "pb" && x.r <= x.g) return toast(V.errRates);
    if ((x.shares != null && x.shares <= 0)) return toast(V.errInput);

    const s = x.spread || 0;
    let bear, base, bull;
    if (model === "dcf") [bear, base, bull] = [-s, 0, s].map((d) => dcfFcf({ ...x, g: x.g + d }));
    if (model === "revenue") [bear, base, bull] = [-s, 0, s].map((d) => dcfRevenue({ ...x, g: x.g + d }));
    if (model === "ddm") [bear, base, bull] = [-s, 0, s].map((d) => ddm({ ...x, g1: x.g1 + d }));
    if (model === "pe") [bear, base, bull] = [x.peBear, x.peBase, x.peBull].map((pe) => peMultiple({ ...x, pe }));
    if (model === "graham") [bear, base, bull] = [-s, 0, s].map((d) => graham({ ...x, gPct: Math.max(0, x.gPct + d) }));
    if (model === "pb") [bear, base, bull] = [-s, 0, s].map((d) => bookValue({ ...x, roe: x.roe + d }));

    const mos = parseNum(common.mos) / 100 || 0;
    const baseMos = mos > 0 ? base * (1 - mos) : base;
    const price = parseNum(common.price);
    const upside = Number.isFinite(price) && price > 0 ? (baseMos / price - 1) * 100 : NaN;

    const warns = [];
    const growth = x.g ?? x.g1;
    if (x.r != null && growth != null && growth + s > x.r - 0.01) warns.push(V.warn.close);
    if (x.gT != null && x.gT > 0.03) warns.push(V.warn.term);
    if ([x.fcf, x.eps, x.d0, x.bvps].some((v) => v != null && v < 0)) warns.push(V.warn.neg);

    setRes({
      ticker: common.ticker.trim().toUpperCase(),
      name: common.ticker.trim() || "—",
      currency: common.currency,
      date: new Date().toISOString().slice(0, 10),
      model,
      modelName: M.name,
      inputs: { ...vals, units: common.units },
      base: baseMos,
      bear: Math.min(bear, bull),
      bull: Math.max(bear, bull),
      price: Number.isFinite(price) ? price : null,
      upside: Number.isFinite(upside) ? upside : null,
      warns,
    });
  }

  const [limitHit, setLimitHit] = useState(false);
  function save() {
    if (!res) return toast(V.calcFirst);
    const { warns, ...item } = res;
    if (onSave(item) === false) { setLimitHit(true); return; }
    toast(V.saved);
    if (onBack) onBack(); // came from a stock (e.g. in My portfolio) → straight back there
  }

  const usesUnits = FIELDS[model].some(([, kind]) => kind === "money");
  const recommended = advice?.model || (helperType ? TYPE_TO_MODEL[helperType] : null);

  return (
    <section className="card">
      {onBack && <button className="val-back" onClick={onBack}>← {lang === "en" ? `Back to ${backLabel}` : sk`Zpět do: ${backLabel}`}</button>}
      <div className="section-head">
        <div>
          <h2>{V.title}</h2>
          <div className="muted small">{V.desc}</div>
        </div>
      </div>
      {saveLimit && (() => {
        const left = Math.max(0, saveLimit.max - saveLimit.used);
        const en = lang === "en";
        return (
          <div className={`dcf-left ${left === 0 ? "none" : left <= 2 ? "low" : ""}`}>
            <span>🧮 {left > 0
              ? (en ? <>You can save <b>{left}</b> more fair-value {left === 1 ? "estimate" : "estimates"} for free <span className="muted">(of {saveLimit.max})</span></> : <>{sk("Můžete si uložit ještě ")}<b>{left}</b> {left === 1 ? sk("odhad") : left < 5 ? sk("odhady") : sk("odhadů")}{sk(" férové ceny zdarma ")}<span className="muted">{sk("(z ")}{saveLimit.max})</span></>)
              : (en ? <>You have used all <b>{saveLimit.max}</b> free saved estimates</> : <>{sk("Využili jste všech ")}<b>{saveLimit.max}</b>{sk(" uložení odhadu zdarma")}</>)}</span>
            <div className="dcf-left-btns">
              <button className="btn small secondary" onClick={() => window.dispatchEvent(new Event("ea-invite"))}>🎁 {en ? "+5 for an invite" : sk("+5 za pozvánku")}</button>
              {left <= 2 && <button className="btn small secondary" onClick={() => window.dispatchEvent(new Event("ea-support"))}>💬 {en ? "Contact the administrator" : sk("Napsat správci")}</button>}
            </div>
            {left <= 2 && <div className="dcf-left-info small">ℹ️ {en ? "Calculating still works. Only saving is limited – to save more, invite a friend or contact the administrator." : sk("Počítat můžete dál bez omezení. Omezené je jen ukládání – pro další uložení pozvěte kamaráda nebo napište správci.")}</div>}
          </div>
        );
      })()}

      <form className="adv-box" onSubmit={advise}>
        <div className="adv-title">🔎 {lang === "en" ? "Enter a ticker – we will recommend a suitable model and fill in the data" : sk("Zadejte ticker – doporučíme vhodný model a doplníme data")}</div>
        <div className="adv-row">
          <input value={tkInput} onChange={(e) => setTkInput(e.target.value.toUpperCase())} placeholder={lang === "en" ? "e.g. KO, MSFT, JPM" : sk("např. KO, MSFT, JPM")} aria-label="Ticker" />
          <button className="btn" type="submit" disabled={!tkInput.trim() || busyAdv}>{busyAdv ? "…" : lang === "en" ? "Recommend model" : sk("Doporučit model")}</button>
        </div>
        {advice && (
          <div className={`adv-res ${advice.model ? "" : "none"}`}>
            {advice.model
              ? <div className="adv-head">{lang === "en" ? "For" : sk("Pro")} <b>{advice.ticker}</b>{advice.name ? ` (${advice.name})` : ""} {lang === "en" ? "we recommend:" : sk("doporučujeme:")} <b className="adv-model">{V.models[advice.model].name}</b></div>
              : <div className="adv-head"><b>{advice.ticker}</b>{advice.name ? ` (${advice.name})` : ""}</div>}
            <ul>{advice.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul>
            {advice.model && autoInfo && !autoInfo.missing && (
              <div className="adv-ok">✅ {lang === "en" ? "All inputs below were filled in from the company's data – just press Calculate." : sk("Všechny údaje níže jsme doplnili z dat firmy – stačí kliknout na Spočítat odhad hodnoty.")}</div>
            )}
            {advice.model && autoInfo?.missing && (
              <div className="muted tiny">{lang === "en" ? "We could not find all data for this company – please complete the empty fields." : sk("Pro tuto firmu jsme nenašli všechna data – doplňte prosím prázdná pole.")}</div>
            )}
            {advice.model && autoInfo?.demo && (
              <div className="adv-demo">⚠️ {lang === "en" ? "The company figures are DEMO values for now (made up) – the fair value is only illustrative. Real figures load once a data plan with company fundamentals is connected." : sk("Čísla firmy jsou zatím UKÁZKOVÁ (vymyšlená) – odhad hodnoty je jen orientační ukázka. Skutečná čísla se načtou po připojení datového tarifu s finančními výkazy.")}</div>
            )}
          </div>
        )}
      </form>

      <h3 className="card-title">{V.pickModel}</h3>
      <div className="model-grid">
        {MODELS.map((m) => (
          <button key={m} className={`model-card ${model === m ? "active" : ""} ${recommended === m ? "recommended" : ""}`} onClick={() => pickModel(m)}>
            <span className="model-name">{V.models[m].name}</span>
            <span className="model-short">{V.models[m].short}</span>
            {recommended === m && <span className="badge ready">{V.recommend}</span>}
          </button>
        ))}
      </div>

      <button className="link-btn" style={{ marginTop: 10 }} onClick={() => setShowHelper((v) => !v)}>
        {showHelper ? "▾" : "▸"} {V.helper}
      </button>
      {showHelper && (
        <div className="panel helper">
          <div className="muted small" style={{ marginBottom: 8 }}>{V.helperQ}</div>
          <div className="type-list">
            {Object.entries(V.types).map(([k, label]) => (
              <label key={k} className={`type-opt ${helperType === k ? "active" : ""}`}>
                <input type="radio" name="ctype" checked={helperType === k} onChange={() => { setHelperType(k); pickModel(TYPE_TO_MODEL[k]); }} />
                {label}
              </label>
            ))}
          </div>
          {helperType && (
            <div className="hint-box">
              {V.recommend}: <b>{V.models[TYPE_TO_MODEL[helperType]].name}</b>
              {helperType === "cyclical" && <> – {V.cyclicalNote}</>}
            </div>
          )}
        </div>
      )}

      <div className="model-info">
        <div><b>{V.goodFor}:</b> {M.goodFor}</div>
        <div><b>{V.howItWorks}:</b> {M.how}</div>
      </div>

      <h3 className="card-title" style={{ marginTop: 16 }}>{V.inputs}</h3>
      <div className="form-grid">
        <label className="field"><span>{V.common.ticker}</span>
          <input value={common.ticker} onChange={(e) => setCommon({ ...common, ticker: e.target.value })} placeholder="AAPL" />
        </label>
        <label className="field"><span>{V.common.currency}</span>
          <select value={common.currency} onChange={(e) => setCommon({ ...common, currency: e.target.value })}>
            {["USD", "EUR", "CZK", "GBP"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field"><span>{V.common.price}</span>
          <input value={common.price} inputMode="decimal" onChange={(e) => setCommon({ ...common, price: e.target.value })} />
        </label>
        <label className="field"><span>{V.common.mos}</span>
          <select value={common.mos} onChange={(e) => setCommon({ ...common, mos: e.target.value })}>
            {["0", "10", "15", "20", "30"].map((v) => <option key={v} value={v}>{v} %</option>)}
          </select>
        </label>
        {usesUnits && (
          <label className="field"><span>{V.units}</span>
            <select value={common.units} onChange={(e) => setCommon({ ...common, units: e.target.value })}>
              {Object.entries(V.unitsOpt).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
        )}
        {FIELDS[model].map(([k]) => (
          <label key={model + k} className="field"><span>{M.f[k]}</span>
            <input value={vals[k] ?? ""} inputMode="decimal" onChange={(e) => setVals({ ...vals, [k]: e.target.value })} />
          </label>
        ))}
      </div>

      <div className="row-actions">
        <button className="btn calc-big" onClick={calc}>🧮 {V.calc}</button>
        <button className="btn secondary" onClick={() => { const ex = EXAMPLES[model]; setCommon({ ...common, ticker: ex.ticker, price: ex.price, units: ex.units || "raw" }); setVals(ex); setRes(null); }}>{V.demo}</button>
        <button className="btn secondary" onClick={() => { setVals({ ...DEFAULTS[model] }); setCommon({ ticker: "", currency: "USD", price: "", mos: "0", units: "raw" }); setRes(null); }}>{V.reset}</button>
      </div>

      <div className="tiles four">
        <div className="tile">
          <div className="tile-label">{V.outBase}</div>
          <div className="tile-value">{res ? fmtMoney(res.base, res.currency, lang) : "—"}</div>
          {res?.modelName && <div className="tile-sub">{res.modelName}</div>}
        </div>
        <div className="tile">
          <div className="tile-label">{V.outRange}</div>
          <div className="tile-value small">{res ? `${fmtMoney(res.bear, "", lang)} → ${fmtMoney(res.bull, "", lang)}` : "—"}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{V.outUpside}</div>
          <div className={`tile-value ${tone(res?.upside)}`}>{res?.upside != null ? fmtPct(res.upside, lang) : "—"}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{V.outWarn}</div>
          <div className="tile-sub">{res?.warns?.length ? res.warns.join(" • ") : "—"}</div>
        </div>
      </div>
      {res && <p className="muted small" style={{ margin: "8px 0 0" }}>ℹ️ {lang === "en" ? "This is the result of your own model based on the assumptions entered – not investment advice and not a forecast of the future price." : sk("Jde o výsledek vašeho vlastního modelu podle zadaných předpokladů – není to investiční doporučení ani předpověď budoucí ceny.")}</p>}

      {(limitHit || (saveLimit && saveLimit.used >= saveLimit.max)) && res && (
        <div className="an-locked">
          <b>🔒 {lang === "en" ? `You have ${saveLimit?.used ?? saveLimit?.max} of ${saveLimit?.max} free saved valuations` : sk`Máte uloženo ${saveLimit?.used} z ${saveLimit?.max} odhadů zdarma`}</b>
          <p className="small">{lang === "en" ? "A new valuation of a stock you already saved replaces the old one. To save more stocks, delete an older valuation or ask the app administrator for full access." : sk("Nový odhad akcie, kterou už máte uloženou, ten starý jen nahradí. Pro uložení další akcie smažte některý starší odhad, nebo požádejte správce aplikace o plný přístup.")}</p>
          <p className="small">🎁 {lang === "en" ? "Tip: for every new member who joins through your invitation you get +5 more free valuations." : sk("Tip: za každého nového člena, který se přidá na vaši pozvánku, získáte +5 dalších odhadů zdarma.")}</p>
          <div className="an-pay-actions">
            <button className="btn small" onClick={() => window.dispatchEvent(new Event("ea-invite"))}>🎁 {lang === "en" ? "Invite a friend" : sk("Pozvat kamaráda")}</button>
            <button className="btn small secondary" onClick={() => window.dispatchEvent(new Event("ea-support"))}>💬 {lang === "en" ? "Contact the administrator" : sk("Napsat správci")}</button>
          </div>
        </div>
      )}
      {res && saveLimit && saveLimit.used < saveLimit.max && <p className="muted tiny">{lang === "en" ? `Saved valuations: ${saveLimit.used} of ${saveLimit.max} free` : sk`Uložené odhady: ${saveLimit.used} z ${saveLimit.max} zdarma`}</p>}
      {res && <button className="btn save-big" onClick={save}>⭐ {onBack ? (lang === "en" ? `Save and back to ${backLabel}` : sk`Uložit a vrátit se do: ${backLabel}`) : V.save}</button>}

      <p className="warn-box disclaimer">{V.disclaimer}</p>
    </section>
  );
}
