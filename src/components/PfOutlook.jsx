// "🔮 Výhled portfolia": where today's portfolio could be in N years in three scenarios
// (cautious / average / optimistic yearly return), optionally with a monthly deposit and a goal.
// Informational only – not investment advice, past returns do not guarantee future ones.
import { useMemo, useState } from "react";
import { compound } from "../lib/compound.js";
import { fmtMoney, fmtNum, parseNum } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const KEY = "ea_outlook_v1";
const SCEN = [
  { k: "low", rate: 0.04, color: "#e76624", cz: "Opatrný", en: "Cautious" },
  { k: "mid", rate: 0.07, color: "#338ced", cz: "Průměrný", en: "Average" },
  { k: "high", rate: 0.10, color: "#53c556", cz: "Optimistický", en: "Optimistic" },
];
const YEARS = [5, 10, 20, 30];

function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; } }
function niceStep(v) {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function short(v, lang) {
  const a = Math.abs(v);
  if (a >= 1e9) return `${fmtNum(v / 1e9, lang, 1)} ${lang === "en" ? "bn" : sk("mld")}`;
  if (a >= 1e6) return `${fmtNum(v / 1e6, lang, 1)} ${lang === "en" ? "M" : sk("mil")}`;
  if (a >= 1e3) return `${fmtNum(v / 1e3, lang, 0)} ${lang === "en" ? "k" : sk("tis")}`;
  return fmtNum(v, lang, 0);
}

export default function PfOutlook({ value, baseCcy, lang }) {
  const en = lang === "en";
  const saved = useMemo(load, []);
  const [years, setYears] = useState(YEARS.includes(saved.years) ? saved.years : 10);
  const [monthly, setMonthly] = useState(Number.isFinite(saved.monthly) ? saved.monthly : 0);
  const [goal, setGoal] = useState(Number.isFinite(saved.goal) ? saved.goal : null);
  const [hover, setHover] = useState(null);
  const persist = (o) => { try { localStorage.setItem(KEY, JSON.stringify({ years, monthly, goal, ...o })); } catch { /* private mode */ } };

  const runs = SCEN.map((s) => ({ ...s, ...compound({ initial: value, monthly, rate: s.rate, years }) }));
  const deposits = [value, ...runs[0].rows.map((r) => r.deposited)];
  const series = runs.map((r) => [value, ...r.rows.map((x) => x.balance)]);
  const reach = (r) => { if (!(goal > 0)) return null; if (value >= goal) return 0; const i = r.rows.findIndex((x) => x.balance >= goal); return i >= 0 ? i + 1 : null; };
  // when the goal is beyond the chosen horizon: compute up to 60 years to say "in N years"
  const reachLong = (s) => { if (!(goal > 0)) return null; const c = compound({ initial: value, monthly, rate: s.rate, years: 60 }); const i = c.rows.findIndex((x) => x.balance >= goal); return i >= 0 ? i + 1 : null; };

  const m = (v) => fmtMoney(v, baseCcy, lang, 0);
  const narrow = typeof window !== "undefined" && window.innerWidth < 600;
  const W = narrow ? 360 : 720, H = narrow ? 230 : 250, padL = narrow ? 48 : 62, padR = 14, padT = 12, padB = 26;
  const top = Math.max(...series[2], goal > 0 ? goal : 0, 1);
  const step = niceStep(top / 4);
  const max = step * Math.ceil(top / step);
  const x = (i) => padL + ((W - padL - padR) * i) / years;
  const y = (v) => padT + (H - padT - padB) * (1 - v / max);
  const path = (arr) => arr.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const every = years > 10 ? 5 : years > 5 ? 2 : 1;
  const nowYear = new Date().getFullYear();
  const hi = hover;

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - padL) / (W - padL - padR)) * years);
    setHover(Math.max(0, Math.min(years, i)));
  };

  return (
    <div className="pfo">
      <h3 className="card-title" style={{ margin: 0 }}>🔮 {en ? "Portfolio outlook" : sk("Výhled portfolia")}</h3>
      <p className="muted small pfo-lead">
        {en ? `Where your portfolio of ${m(value)} could be if you keep it invested. Three scenarios of the average yearly return (price growth + dividends).`
          : sk`Kam by se mohlo dostat vaše portfolio v hodnotě ${m(value)}, když ho necháte investované. Tři scénáře průměrného ročního zhodnocení (růst cen + dividendy).`}
      </p>

      <div className="pfo-ctrl">
        <div className="seg pfo-years" role="group" aria-label={en ? "Years" : sk("Roky")}>
          {YEARS.map((n) => <button key={n} className={n === years ? "on" : ""} onClick={() => { setYears(n); setHover(null); persist({ years: n }); }}>{n} {en ? "y" : sk("let")}</button>)}
        </div>
        <label className="pfo-in">{en ? "Monthly deposit" : sk("Měsíčně přidám")}
          <input inputMode="decimal" defaultValue={monthly ? fmtNum(monthly, lang, 0) : ""} placeholder="0"
            onBlur={(e) => { const v = parseNum(e.target.value); const n = Number.isFinite(v) && v > 0 ? Math.round(v) : 0; setMonthly(n); persist({ monthly: n }); }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /> <span className="muted">{baseCcy}</span></label>
        <label className="pfo-in">{en ? "My goal" : sk("Můj cíl")}
          <input inputMode="decimal" defaultValue={goal ? fmtNum(goal, lang, 0) : ""} placeholder={en ? "e.g. 5 000 000" : sk("např. 5 000 000")}
            onBlur={(e) => { const v = parseNum(e.target.value); const n = Number.isFinite(v) && v > 0 ? Math.round(v) : null; setGoal(n); persist({ goal: n }); }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /> <span className="muted">{baseCcy}</span></label>
      </div>

      <div className="pfo-chart">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={en ? "Portfolio outlook chart" : sk("Graf výhledu portfolia")}
          onMouseMove={onMove} onMouseLeave={() => setHover(null)} onTouchStart={(e) => onMove(e.touches[0] ? { currentTarget: e.currentTarget, clientX: e.touches[0].clientX } : e)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="currentColor" strokeOpacity=".1" />
              <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="currentColor" opacity=".6">{short(t, lang)}</text>
            </g>
          ))}
          {Array.from({ length: years + 1 }, (_, i) => i).filter((i) => i % every === 0 || i === years).map((i) => (
            <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === years ? "end" : "middle"} fontSize="12" fill="currentColor" opacity=".6">{nowYear + i}</text>
          ))}
          <path d={`${path(deposits)} L${x(years)},${y(0)} L${x(0)},${y(0)} Z`} fill="currentColor" opacity=".07" />
          {goal > 0 && goal <= max && <g>
            <line x1={padL} x2={W - padR} y1={y(goal)} y2={y(goal)} stroke="#f5c542" strokeWidth="1.5" strokeDasharray="6 5" />
            <text x={W - padR} y={y(goal) - 6} textAnchor="end" fontSize="12" fill="#f5c542">🎯 {short(goal, lang)}</text>
          </g>}
          {runs.map((r, k) => <path key={r.k} d={path(series[k])} fill="none" stroke={r.color} strokeWidth={r.k === "mid" ? 3 : 2} strokeLinejoin="round" />)}
          {hi != null && <g>
            <line x1={x(hi)} x2={x(hi)} y1={padT} y2={H - padB} stroke="currentColor" strokeOpacity=".3" />
            {runs.map((r, k) => <circle key={r.k} cx={x(hi)} cy={y(series[k][hi])} r="4" fill={r.color} />)}
          </g>}
        </svg>
        {hi != null && (
          <div className="pfo-tip" style={{ left: `${Math.min(70, Math.max(8, (x(hi) / W) * 100))}%` }}>
            <b>{nowYear + hi}</b>
            {runs.map((r, k) => <div key={r.k}><i style={{ background: r.color }} /> {en ? r.en : sk(r.cz)}: <b>{m(series[k][hi])}</b></div>)}
            <div className="muted"><i style={{ background: "rgba(255,255,255,.25)" }} /> {en ? "Invested" : sk("Vloženo")}: {m(deposits[hi])}</div>
          </div>
        )}
      </div>

      <div className="pfo-sc">
        {runs.map((r) => {
          const yr = reach(r);
          const yl = goal > 0 && yr == null ? reachLong(r) : null;
          return (
            <div key={r.k} className="pfo-card" style={{ borderTopColor: r.color }}>
              <span className="pfo-name"><i style={{ background: r.color }} /> {en ? r.en : sk(r.cz)} · {fmtNum(r.rate * 100, lang, 0)} % {en ? "a year" : sk("ročně")}</span>
              <b className="pfo-val">{m(r.final)}</b>
              <span className="muted small">{en ? `in ${nowYear + years}` : sk`v roce ${nowYear + years}`} · {en ? "gain" : sk("zisk")} {m(r.final - r.deposited)}</span>
              {goal > 0 && <span className={`pfo-goal ${yr != null ? "ok" : ""}`}>🎯 {yr === 0 ? (en ? "Goal already reached" : sk("Cíl už máte splněný"))
                : yr != null ? (en ? `Goal in ${yr} years (${nowYear + yr})` : sk`Cíl za ${yr} let (${nowYear + yr})`)
                : yl != null ? (en ? `Goal in ${yl} years (${nowYear + yl})` : sk`Cíl až za ${yl} let (${nowYear + yl})`)
                : (en ? "Goal not within 60 years" : sk("Cíl ani za 60 let"))}</span>}
            </div>
          );
        })}
      </div>
      <p className="muted small pfo-note">
        {en ? "For comparison: world stock markets returned roughly 7–10 % a year on average over the long run, but with big swings – some years −30 %, others +30 %. Before tax and inflation. Informational estimate, not investment advice; past returns do not guarantee future ones."
          : sk("Pro srovnání: světové akciové trhy dlouhodobě vynášely v průměru zhruba 7–10 % ročně, ale s velkými výkyvy – některé roky −30 %, jiné +30 %. Před zdaněním a inflací. Orientační odhad, nejde o investiční doporučení; minulé výnosy nezaručují budoucí.")}
      </p>
    </div>
  );
}
