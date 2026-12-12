import { useMemo, useState } from "react";
import { compound, doublingYears } from "../lib/compound.js";
import { fmtMoney, fmtNum, parseNum } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const DEPOSIT = "#338ced"; // categorical slot 1
const GAIN = "#e76624"; // categorical slot 2

function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

function shortMoney(v, lang) {
  const a = Math.abs(v);
  if (a >= 1e9) return `${fmtNum(v / 1e9, lang, 1)} ${lang === "en" ? "bn" : sk("mld")}`;
  if (a >= 1e6) return `${fmtNum(v / 1e6, lang, 1)} ${lang === "en" ? "M" : sk("mil")}`;
  if (a >= 1e3) return `${fmtNum(v / 1e3, lang, 0)} ${lang === "en" ? "k" : sk("tis")}`;
  return fmtNum(v, lang, 0);
}

function Chart({ rows, ccy, lang, C }) {
  const [hover, setHover] = useState(null);
  // narrower drawing on phones so labels stay readable
  const narrow = typeof window !== "undefined" && window.innerWidth < 600;
  const W = narrow ? 360 : 720, H = narrow ? 240 : 260, padL = narrow ? 46 : 64, padR = 8, padT = 12, padB = 26;
  // round axis steps (1 / 2 / 2.5 / 5 × 10^n) so tick labels stay clean
  const step = niceMax(Math.max(...rows.map((r) => r.balance)) / 4);
  const max = step * Math.max(1, Math.ceil(Math.max(...rows.map((r) => r.balance)) / step));
  const n = rows.length;
  const slot = (W - padL - padR) / n;
  const bw = Math.max(3, Math.min(34, slot - 4));
  const y = (v) => padT + (H - padT - padB) * (1 - v / max);
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const every = Math.ceil(n / (narrow ? 6 : 12));
  const h = hover != null ? rows[hover] : null;

  return (
    <div className="cc-chart">
      <div className="legend-row">
        <span><i style={{ background: DEPOSIT }} /> {C.deposits}</span>
        <span><i style={{ background: GAIN }} /> {C.gains}</span>
      </div>
      <div style={{ position: "relative" }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="cc-svg" role="img" aria-label={C.chartLabel}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} className="grid" />
              <text x={padL - 8} y={y(v) + 4} textAnchor="end" className="axis">{shortMoney(v, lang)}</text>
            </g>
          ))}
          {rows.map((r, i) => {
            const x = padL + i * slot + (slot - bw) / 2;
            const yd = y(r.deposited), yb = y(r.balance), y0 = y(0);
            const gainH = Math.max(0, yd - yb - 2);
            return (
              <g key={r.year} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(i)}>
                <rect x={padL + i * slot} y={padT} width={slot} height={H - padT - padB} fill="transparent" />
                <rect x={x} y={yd} width={bw} height={Math.max(0, y0 - yd)} fill={DEPOSIT} opacity={hover == null || hover === i ? 1 : 0.5} />
                {gainH > 0 && <rect x={x} y={yb} width={bw} height={gainH} rx={Math.min(4, bw / 2)} fill={GAIN} opacity={hover == null || hover === i ? 1 : 0.5} />}
                {(i % every === every - 1 || i === n - 1) && (
                  <text x={x + bw / 2} y={H - 8} textAnchor="middle" className="axis">{r.year}</text>
                )}
              </g>
            );
          })}
          <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} className="baseline" />
        </svg>
        {h && (
          <div className="cc-tip" style={{ left: `${Math.min(80, Math.max(20, ((padL + hover * slot + slot / 2) / W) * 100))}%` }}>
            <b>{C.yearN(h.year)}</b>
            <div>{C.total}: <b>{fmtMoney(h.balance, ccy, lang, 0)}</b></div>
            <div><i style={{ background: DEPOSIT }} /> {C.deposits}: {fmtMoney(h.deposited, ccy, lang, 0)}</div>
            <div><i style={{ background: GAIN }} /> {C.gains}: {fmtMoney(h.interest, ccy, lang, 0)}</div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CompoundCalc({ lang, t, displayCcy }) {
  const C = t.calc;
  const [f, setF] = useState({ initial: "100000", monthly: "5000", rate: "7", years: "20", perYear: "12", inflation: "2.5", growth: "0" });
  const [ccy, setCcy] = useState(displayCcy || "CZK");
  const [showTable, setShowTable] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const input = useMemo(() => {
    const v = (k) => parseNum(f[k]);
    return {
      initial: Math.max(0, v("initial") || 0),
      monthly: Math.max(0, v("monthly") || 0),
      rate: (v("rate") || 0) / 100,
      years: Math.min(60, Math.max(1, Math.round(v("years") || 1))),
      perYear: Number(f.perYear),
      inflation: (v("inflation") || 0) / 100,
      growth: (v("growth") || 0) / 100,
    };
  }, [f]);
  const res = useMemo(() => compound(input), [input]);
  const dbl = doublingYears(input.rate);

  const field = (k, label, suffix) => (
    <label className="field">
      <span>{label}</span>
      <div className="input-suffix">
        <input value={f[k]} inputMode="decimal" onChange={set(k)} />
        {suffix && <em>{suffix}</em>}
      </div>
    </label>
  );

  return (
    <section className="card">
      <div className="section-head">
        <div>
          <h2>{C.title}</h2>
          <div className="muted small">{C.desc}</div>
        </div>
        <div className="seg">
          {["CZK", "EUR", "USD"].map((c) => (
            <button key={c} className={ccy === c ? "active" : ""} onClick={() => setCcy(c)}>{c}</button>
          ))}
        </div>
      </div>

      <div className="form-grid">
        {field("initial", C.initial, ccy)}
        {field("monthly", C.monthly, ccy)}
        {field("rate", C.rate, "%")}
        {field("years", C.years, C.yearsUnit)}
        <label className="field">
          <span>{C.perYear}</span>
          <select value={f.perYear} onChange={set("perYear")}>
            <option value="12">{C.freq.monthly}</option>
            <option value="4">{C.freq.quarterly}</option>
            <option value="1">{C.freq.yearly}</option>
          </select>
        </label>
        {field("inflation", C.inflation, "%")}
        {field("growth", C.growth, "%")}
      </div>
      <div className="muted tiny" style={{ marginTop: 6 }}>{C.rateHint}</div>

      <div className="tiles four" style={{ marginTop: 16 }}>
        <div className="tile">
          <div className="tile-label">{C.final(input.years)}</div>
          <div className="tile-value">{fmtMoney(res.final, ccy, lang, 0)}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{C.depositedTotal}</div>
          <div className="tile-value">{fmtMoney(res.deposited, ccy, lang, 0)}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{C.interestTotal}</div>
          <div className="tile-value up">{fmtMoney(res.interest, ccy, lang, 0)}</div>
          <div className="tile-sub">{res.deposited > 0 ? C.multiple(fmtNum(res.final / res.deposited, lang, 2)) : ""}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{C.real}</div>
          <div className="tile-value">{fmtMoney(res.real, ccy, lang, 0)}</div>
          <div className="tile-sub">{C.realSub(fmtNum(input.inflation * 100, lang, 1))}</div>
        </div>
      </div>
      {Number.isFinite(dbl) && <div className="muted small" style={{ marginTop: 8 }}>{C.doubling(fmtNum(dbl, lang, 1))}</div>}

      <Chart rows={res.rows} ccy={ccy} lang={lang} C={C} />

      <button className="link-btn" onClick={() => setShowTable((v) => !v)}>{showTable ? "▾" : "▸"} {C.table}</button>
      {showTable && (
        <div className="table-wrap">
          <table className="positions">
            <thead>
              <tr>
                <th>{C.year}</th><th className="num">{C.monthlyCol}</th><th className="num">{C.deposits}</th>
                <th className="num">{C.gains}</th><th className="num">{C.total}</th><th className="num">{C.realCol}</th>
              </tr>
            </thead>
            <tbody>
              {res.rows.map((r) => (
                <tr key={r.year}>
                  <td>{r.year}</td>
                  <td className="num">{fmtMoney(r.monthly, ccy, lang, 0)}</td>
                  <td className="num">{fmtMoney(r.deposited, ccy, lang, 0)}</td>
                  <td className="num up">{fmtMoney(r.interest, ccy, lang, 0)}</td>
                  <td className="num strong">{fmtMoney(r.balance, ccy, lang, 0)}</td>
                  <td className="num">{fmtMoney(r.real, ccy, lang, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="warn-box disclaimer">{C.disclaimer}</p>
    </section>
  );
}
