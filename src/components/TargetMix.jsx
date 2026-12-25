// "🎯 Cílové rozložení": the user sets how much of the portfolio each sector (or each stock) should be,
// the app shows how far today's mix is and what to buy with new money (without selling) to get closer.
// Informational only, not investment advice.
import { useMemo, useState } from "react";
import { sectorLabel } from "../lib/sectors.js";
import { fmtMoney, fmtNum } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const COLORS = ["#7c5cff", "#3ddc84", "#4ea1ff", "#f2a600", "#ff5c8a", "#22d3ee", "#a3e635", "#fb923c", "#e879f9", "#94a3b8"];
const num = (s) => { const v = Number(String(s).replace(/\s/g, "").replace(",", ".")); return Number.isFinite(v) ? v : NaN; };

/** buy-only plan: split `money` among items below their target so the mix gets as close as possible */
export function buyPlan(items, targets, money) {
  const total = items.reduce((a, x) => a + x.value, 0) + money;
  const gaps = items.map((x) => Math.max(0, ((targets[x.key] || 0) / 100) * total - x.value));
  const sum = gaps.reduce((a, b) => a + b, 0);
  return items.map((x, i) => (sum > 0 ? (gaps[i] / sum) * Math.min(money, sum) : 0));
}

export default function TargetMix({ rows, cash = 0, baseCcy, lang, goal, setGoal }) {
  const cz = lang !== "en";
  const mode = goal?.mode || "sector";
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState({});
  const [money, setMoney] = useState("");
  const items = useMemo(() => {
    const m = new Map();
    for (const r of rows) {
      if (!Number.isFinite(r.valueAcc) || r.valueAcc <= 0) continue;
      const key = mode === "sector" ? r.sector || "unknown" : r.ticker;
      const label = mode === "sector" ? sectorLabel(r.sector || "unknown", lang) : r.ticker;
      const o = m.get(key) || { key, label, value: 0 };
      o.value += r.valueAcc; m.set(key, o);
    }
    if (cash > 0) m.set("cash", { key: "cash", label: cz ? sk("Hotovost") : "Cash", value: cash });
    // a target for something not held any more stays visible (value 0)
    for (const k of Object.keys(goal?.[mode] || {})) if (!m.has(k) && (goal[mode][k] || 0) > 0) m.set(k, { key: k, label: mode === "sector" ? (k === "cash" ? (cz ? sk("Hotovost") : "Cash") : sectorLabel(k, lang)) : k, value: 0 });
    return [...m.values()].sort((a, b) => b.value - a.value);
  }, [rows, cash, mode, lang, goal]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = items.reduce((a, x) => a + x.value, 0);
  const targets = goal?.[mode] || {};
  const has = Object.values(targets).some((v) => v > 0);
  const setMode = (m) => setGoal({ ...(goal || {}), mode: m });
  const startEdit = (fill) => {
    const d = {};
    for (const x of items) d[x.key] = fill === "now" ? String(Math.round((x.value / total) * 100)) : fill === "even" ? String(Math.round(100 / items.length)) : targets[x.key] != null ? String(targets[x.key]) : "";
    setDraft(d); setEdit(true);
  };
  const dSum = Object.values(draft).reduce((a, v) => a + (Number.isFinite(num(v)) ? num(v) : 0), 0);
  const save = () => {
    const t = {};
    for (const [k, v] of Object.entries(draft)) { const n = num(v); if (Number.isFinite(n) && n > 0) t[k] = Math.round(n * 10) / 10; }
    setGoal({ ...(goal || {}), mode, [mode]: t }); setEdit(false);
  };
  const m = num(money);
  const plan = has && m > 0 ? buyPlan(items, targets, m) : null;
  const tSum = Object.values(targets).reduce((a, b) => a + b, 0);
  const fmt = (v) => fmtMoney(v, baseCcy, lang, 0);
  const off = has ? items.reduce((a, x) => a + Math.abs((x.value / total) * 100 - (targets[x.key] || 0)), 0) / 2 : 0; // share of the portfolio in the "wrong" place

  return (
    <div className="tmix">
      <div className="section-head" style={{ marginBottom: 4, flexWrap: "wrap", gap: 8 }}>
        <h3 className="card-title" style={{ margin: 0 }}>🎯 {cz ? sk("Cílové rozložení") : "Target allocation"}</h3>
        <div className="seg small">
          <button className={mode === "sector" ? "active" : ""} onClick={() => { setMode("sector"); setEdit(false); }}>{cz ? sk("Podle sektorů") : "By sector"}</button>
          <button className={mode === "stock" ? "active" : ""} onClick={() => { setMode("stock"); setEdit(false); }}>{cz ? sk("Podle akcií") : "By stock"}</button>
        </div>
      </div>
      <div className="muted small">{cz ? sk("Nastavte, kolik procent portfolia chcete mít v čem. Aplikace ukáže, jak daleko jste a co dokoupit, abyste se k cíli přiblížil – bez prodeje.") : "Set how much of the portfolio you want in what. The app shows how far you are and what to buy to get closer – without selling."}</div>

      {edit ? (
        <div className="tmix-edit">
          <div className="tmix-fill">
            <span className="muted small">{cz ? sk("Rychle vyplnit:") : "Quick fill:"}</span>
            <button type="button" onClick={() => startEdit("now")}>{cz ? sk("jako teď") : "as now"}</button>
            <button type="button" onClick={() => startEdit("even")}>{cz ? sk("rovnoměrně") : "evenly"}</button>
            <button type="button" onClick={() => setDraft(Object.fromEntries(items.map((x) => [x.key, ""])))}>{cz ? sk("vymazat") : "clear"}</button>
          </div>
          {items.map((x, i) => (
            <label key={x.key} className="tmix-in">
              <i style={{ background: COLORS[i % COLORS.length] }} /><span>{x.label}<small className="muted"> {cz ? sk("teď") : "now"} {fmtNum((x.value / total) * 100, lang, 0)} %</small></span>
              <input inputMode="decimal" value={draft[x.key] ?? ""} onChange={(e) => setDraft({ ...draft, [x.key]: e.target.value })} placeholder="0" /><em>%</em>
            </label>
          ))}
          <div className={`tmix-sum ${Math.abs(dSum - 100) < 0.5 ? "ok" : "bad"}`}>
            {cz ? sk("Součet:") : "Total:"} <b>{fmtNum(dSum, lang, 0)} %</b> {Math.abs(dSum - 100) < 0.5 ? "✓" : cz ? sk("– mělo by to dát 100 %") : "– should be 100 %"}
          </div>
          <div className="tmix-act">
            <button className="btn small" onClick={save} disabled={dSum <= 0}>{cz ? sk("Uložit cíl") : "Save target"}</button>
            <button className="btn secondary small" onClick={() => setEdit(false)}>{cz ? sk("Zrušit") : "Cancel"}</button>
          </div>
        </div>
      ) : !has ? (
        <div className="tmix-empty">
          <p>{cz ? sk("Zatím nemáte cíl. Začněte třeba podle současného stavu a procenta upravte.") : "No target yet. Start from today's mix and adjust."}</p>
          <button className="btn small" onClick={() => startEdit("now")}>🎯 {cz ? sk("Nastavit cíl") : "Set a target"}</button>
        </div>
      ) : (
        <>
          <p className={`tmix-verdict ${off < 5 ? "up" : off < 15 ? "" : "down"}`}>
            {off < 5 ? (cz ? sk("✅ Portfolio odpovídá vašemu cíli.") : "✅ Your portfolio matches the target.")
              : cz ? sk`Od cíle se liší zhruba ${fmtNum(off, lang, 0)} % portfolia (≈ ${fmt((off / 100) * total)}).` : `About ${fmtNum(off, lang, 0)} % of the portfolio (≈ ${fmt((off / 100) * total)}) is off target.`}
            {Math.abs(tSum - 100) >= 0.5 && <span className="muted small"> {cz ? sk`(součet cílů je ${fmtNum(tSum, lang, 0)} %, ne 100 %)` : `(targets add up to ${fmtNum(tSum, lang, 0)} %)`}</span>}
          </p>
          <div className="tmix-rows">
            {items.map((x, i) => {
              const now = total ? (x.value / total) * 100 : 0, tg = targets[x.key] || 0, d = now - tg;
              const amt = (tg / 100) * total - x.value;
              return (
                <div key={x.key} className="tmix-row">
                  <div className="tmix-top">
                    <span><i style={{ background: COLORS[i % COLORS.length] }} /><b>{x.label}</b></span>
                    <span className="muted small">{cz ? sk("teď") : "now"} <b>{fmtNum(now, lang, 1)} %</b> · {cz ? sk("cíl") : "target"} <b>{fmtNum(tg, lang, 1)} %</b></span>
                  </div>
                  <div className="tmix-bar"><span className="now" style={{ width: `${Math.min(100, now)}%`, background: COLORS[i % COLORS.length] }} /><span className="tg" style={{ left: `${Math.min(100, tg)}%` }} /></div>
                  <div className={`tmix-act-l small ${Math.abs(d) < 1.5 ? "muted" : d < 0 ? "up" : "down"}`}>
                    {Math.abs(d) < 1.5 ? (cz ? sk("✓ v pořádku") : "✓ on target") : d < 0 ? (cz ? sk`chybí ${fmtNum(-d, lang, 1)} p. b. → dokoupit za ≈ ${fmt(amt)}` : `${fmtNum(-d, lang, 1)} pp short → buy ≈ ${fmt(amt)}`) : (cz ? sk`navíc ${fmtNum(d, lang, 1)} p. b. (≈ ${fmt(-amt)} nad cílem)` : `${fmtNum(d, lang, 1)} pp over (≈ ${fmt(-amt)})`)}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="tmix-money">
            <label>{cz ? sk("💵 Kolik chcete teď investovat?") : "💵 How much do you want to invest now?"}
              <span className="palert-in"><input inputMode="decimal" value={money} onChange={(e) => setMoney(e.target.value)} placeholder={cz ? "10 000" : "10,000"} /><em>{baseCcy}</em></span>
            </label>
            {plan && (
              <div className="tmix-plan">
                <b>{cz ? sk("Návrh, kam peníze dát:") : "Where to put the money:"}</b>
                <ul>{items.map((x, i) => (plan[i] >= 1 ? <li key={x.key}><span>{x.label}</span><b className="up">{fmt(plan[i])}</b></li> : null))}</ul>
                {plan.reduce((a, b) => a + b, 0) < m - 1 && <p className="muted small">{cz ? sk`Zbytek ≈ ${fmt(m - plan.reduce((a, b) => a + b, 0))} rozdělte podle cíle – vše je už vyvážené.` : "The rest can follow the target – everything is balanced."}</p>}
              </div>
            )}
          </div>
          <button className="btn secondary small" style={{ marginTop: 10 }} onClick={() => startEdit()}>✏️ {cz ? sk("Upravit cíl") : "Edit target"}</button>
        </>
      )}
      <p className="muted tiny" style={{ marginTop: 10 }}>{cz ? sk("Slouží pro informaci, nejde o investiční doporučení. Cíl se ukládá do vašeho účtu.") : "Informational only, not investment advice. The target is saved to your account."}</p>
    </div>
  );
}
