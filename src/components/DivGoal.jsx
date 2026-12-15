// "🎯 Dividendový cíl": how much the user wants to get in dividends per month (after tax, base currency),
// how much of it the current holdings already pay, and roughly how much more would have to be invested.
// Informational only – not investment advice.
import { useState } from "react";
import { fmtMoney, fmtPct, parseNum } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const TYPICAL = 4; // % gross dividend yield of typical dividend stocks, when the user's own payers are lower

export default function DivGoal({ goal, setGoal, netYear = 0, grossYield = NaN, baseCcy, lang }) {
  const en = lang === "en";
  const [edit, setEdit] = useState(false);
  const m = (v) => fmtMoney(v, baseCcy, lang, 0);
  const has = Number.isFinite(goal) && goal > 0;
  const netMonth = netYear / 12;
  const pct = has ? Math.min(100, (netMonth / goal) * 100) : 0;
  const missingYear = has ? Math.max(0, goal * 12 - netYear) : 0;
  // gross yield used for the estimate: the user's own dividend payers, at least the typical 4 %
  const y = Number.isFinite(grossYield) && grossYield >= TYPICAL ? grossYield : TYPICAL;
  const needInvest = missingYear / ((y / 100) * 0.85); // 15 % tax
  const save = (e) => { e.preventDefault(); const v = parseNum(e.currentTarget.elements.goal.value); setGoal(Number.isFinite(v) && v > 0 ? Math.round(v) : null); setEdit(false); };

  if (!has && !edit) return (
    <div className="dgoal dgoal-empty">
      <span>🎯 {en ? "Set a dividend goal – how much you want to receive each month." : sk("Nastavte si dividendový cíl – kolik chcete každý měsíc dostávat.")}</span>
      <button className="btn small" onClick={() => setEdit(true)}>{en ? "Set goal" : sk("Nastavit cíl")}</button>
    </div>
  );
  if (edit) return (
    <form className="dgoal dgoal-form" onSubmit={save}>
      <label>🎯 {en ? `How much do you want per month (after tax, ${baseCcy})?` : sk`Kolik chcete dostávat měsíčně (po zdanění, ${baseCcy})?`}
        <input name="goal" autoFocus inputMode="numeric" defaultValue={has ? String(goal) : ""} placeholder={en ? "e.g. 5000" : sk("např. 5000")} />
      </label>
      <div className="dgoal-btns">
        <button className="btn small" type="submit">{en ? "Save" : sk("Uložit")}</button>
        <button className="btn secondary small" type="button" onClick={() => setEdit(false)}>{en ? "Cancel" : sk("Zrušit")}</button>
        {has && <button className="btn secondary small" type="button" onClick={() => { setGoal(null); setEdit(false); }}>{en ? "Remove goal" : sk("Smazat cíl")}</button>}
      </div>
    </form>
  );
  return (
    <div className="dgoal">
      <div className="dgoal-top">
        <span>🎯 {en ? "Dividend goal" : sk("Dividendový cíl")} <b>{m(goal)}</b> {en ? "per month" : sk("měsíčně")}</span>
        <button className="link-btn" onClick={() => setEdit(true)}>{en ? "Change" : sk("Změnit")}</button>
      </div>
      <div className="dgoal-bar"><span style={{ width: `${Math.max(1.5, pct)}%` }} /></div>
      <div className="dgoal-txt">
        {en ? "You already have" : sk("Už máte")} <b>{m(netMonth)}</b> {en ? "per month after tax" : sk("měsíčně po zdanění")} → <b>{fmtPct(pct, lang, 1, false)}</b> {en ? "of the goal" : sk("cíle")}
        {pct >= 100 && <b className="up"> · {en ? "goal reached 🎉" : sk("cíl splněn 🎉")}</b>}
      </div>
      {missingYear > 0 && (
        <div className="dgoal-txt muted small">
          {en
            ? <>Missing <b>{m(missingYear / 12)}</b> per month. At a dividend yield of {fmtPct(y, lang, 1, false)} you would need to invest roughly <b>{m(needInvest)}</b> more.</>
            : <>{sk("Chybí")} <b>{m(missingYear / 12)}</b> {sk("měsíčně.")} {sk`Při dividendovém výnosu ${fmtPct(y, lang, 1, false)} byste museli dokoupit akcie zhruba za`} <b>{m(needInvest)}</b>.</>}
        </div>
      )}
      <div className="muted tiny">{en ? "Estimate from the expected dividends of your stocks, after tax. Not investment advice." : sk("Odhad podle očekávaných dividend vašich akcií, po zdanění. Nejde o investiční doporučení.")}</div>
    </div>
  );
}
