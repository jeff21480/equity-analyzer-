import { useEffect, useState } from "react";
import { dcfValuation } from "../lib/dcf.js";
import { fmtMoney, fmtPct, parseNum, tone } from "../lib/format.js";

const TYPE_DEFAULTS = {
  growth: { disc: "9", term: "2.5", base: "12", spread: "2" },
  mature: { disc: "8", term: "2", base: "6", spread: "1.5" },
  cyclical: { disc: "10", term: "2", base: "4", spread: "2.5" },
};

const EMPTY = {
  ticker: "", currency: "USD", type: "growth", price: "", mos: "0", years: "10",
  fcf: "", units: "raw", shares: "", cash: "", debt: "", ...TYPE_DEFAULTS.growth,
};

// Illustrative inputs only – not current company data.
const DEMO = {
  ticker: "AAPL", currency: "USD", type: "mature", price: "228", mos: "0", years: "10",
  fcf: "100", units: "b", shares: "15", cash: "65", debt: "100", disc: "9", term: "2.5", base: "7", spread: "2",
};

export default function DcfModel({ lang, t, toast, onSave, preset }) {
  const d = t.dcf;
  const [f, setF] = useState(EMPTY);
  const [res, setRes] = useState(null);

  useEffect(() => {
    if (preset) {
      setF((x) => ({ ...x, ticker: preset.ticker || preset.name || "", currency: preset.currency || "USD", price: preset.price != null ? String(preset.price) : "" }));
      setRes(preset.base != null ? { ...preset, fromSaved: true } : null);
    }
  }, [preset]);

  const set = (k) => (e) => {
    const v = e.target.value;
    setF((x) => (k === "type" ? { ...x, type: v, ...TYPE_DEFAULTS[v] } : { ...x, [k]: v }));
  };

  function calc() {
    const scale = f.units === "m" ? 1e6 : f.units === "b" ? 1e9 : 1;
    const fcfRaw = parseNum(f.fcf), shares = parseNum(f.shares);
    const years = Math.round(parseNum(f.years));
    const r = parseNum(f.disc) / 100, gT = parseNum(f.term) / 100;
    const baseG = parseNum(f.base) / 100, spread = parseNum(f.spread) / 100;
    if (!Number.isFinite(fcfRaw)) return toast(d.errFcf);
    if (!Number.isFinite(shares) || shares <= 0) return toast(d.errShares);
    if (!Number.isFinite(years) || years < 1 || years > 50) return toast(d.errYears);
    if (!Number.isFinite(r) || !Number.isFinite(gT) || r <= gT) return toast(d.errRates);

    const cash = parseNum(f.cash), debt = parseNum(f.debt);
    const v = dcfValuation({
      fcf0: fcfRaw * scale,
      shares: shares * (f.units === "raw" ? 1 : scale),
      cash: Number.isFinite(cash) ? cash * scale : 0,
      debt: Number.isFinite(debt) ? debt * scale : 0,
      r, gT, baseG, spread: Number.isFinite(spread) ? spread : 0, years,
      mos: parseNum(f.mos) / 100 || 0,
    });
    const price = parseNum(f.price);
    const upside = Number.isFinite(price) && price > 0 ? (v.baseMos / price - 1) * 100 : NaN;
    const warns = [];
    if (baseG + spread > r - 0.005) warns.push(d.warnBull);
    if (gT > 0.03) warns.push(d.warnTerm);
    if (years > 15) warns.push(d.warnLong);
    if (fcfRaw < 0) warns.push(d.warnNeg);
    setRes({
      ticker: f.ticker.trim().toUpperCase(),
      name: f.ticker.trim() || "—",
      currency: f.currency,
      date: new Date().toISOString().slice(0, 10),
      base: v.baseMos,
      bear: v.bear,
      bull: v.bull,
      price: Number.isFinite(price) ? price : null,
      upside: Number.isFinite(upside) ? upside : null,
      warns,
    });
  }

  function save() {
    if (!res) return toast(d.calcFirst);
    const { warns, fromSaved, ...item } = res;
    onSave(item);
    toast(d.saved);
  }

  const field = (k, label, props = {}) => (
    <label className="field">
      <span>{label}</span>
      <input value={f[k]} onChange={set(k)} inputMode="decimal" {...props} />
    </label>
  );
  const select = (k, label, opts) => (
    <label className="field">
      <span>{label}</span>
      <select value={f[k]} onChange={set(k)}>
        {Object.entries(opts).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );

  return (
    <section className="card">
      <div className="section-head">
        <div>
          <h2>{d.title}</h2>
          <div className="muted small">{d.desc}</div>
        </div>
        <button className="btn secondary" onClick={() => { setF(DEMO); setRes(null); }}>{d.demo}</button>
      </div>

      <div className="form-grid">
        {field("ticker", d.ticker, { inputMode: "text", placeholder: "AAPL" })}
        {select("currency", d.currency, { USD: "USD", EUR: "EUR", CZK: "CZK", GBP: "GBP" })}
        {select("type", d.type, d.types)}
        {field("price", d.price)}
        {select("mos", d.mos, { 0: "0 %", 10: "10 %", 15: "15 %", 20: "20 %", 30: "30 %" })}
        {field("years", d.years)}
        {field("fcf", d.fcf)}
        {select("units", d.units, d.unitsOpt)}
        {field("shares", d.shares)}
        {field("cash", d.cash)}
        {field("debt", d.debt)}
        {field("disc", d.disc)}
        {field("term", d.term)}
        {field("base", d.baseg)}
        {field("spread", d.spread)}
      </div>

      <div className="row-actions">
        <button className="btn" onClick={calc}>{d.calc}</button>
        <button className="btn secondary" onClick={() => { setF(EMPTY); setRes(null); }}>{d.reset}</button>
        <button className="btn secondary" onClick={save}>{d.save}</button>
      </div>

      <div className="tiles four">
        <div className="tile">
          <div className="tile-label">{d.outBase}</div>
          <div className="tile-value">{res ? fmtMoney(res.base, res.currency, lang) : "—"}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{d.outRange}</div>
          <div className="tile-value small">{res ? `${fmtMoney(res.bear, "", lang)} → ${fmtMoney(res.bull, "", lang)}` : "—"}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{d.outUpside}</div>
          <div className={`tile-value ${tone(res?.upside)}`}>{res?.upside != null ? fmtPct(res.upside, lang) : "—"}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{d.outWarn}</div>
          <div className="tile-sub">{res?.warns?.length ? res.warns.join(" • ") : "—"}</div>
        </div>
      </div>
    </section>
  );
}
