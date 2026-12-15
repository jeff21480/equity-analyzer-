// "🏁 Cílová cena": the price at which the user wants to sell a stock.
// TargetDialog – enter / remove it; TargetLine – "🏁 Cíl 250 USD · zbývá +12,3 %" (or "cíl dosažen").
import { createPortal } from "react-dom";
import { fmtMoney, fmtPct, parseNum } from "../lib/format.js";
import { sk } from "../lib/tr.js";

export const targetGap = (price, target) => (Number.isFinite(price) && price > 0 && Number.isFinite(target) && target > 0 ? (target / price - 1) * 100 : NaN);

export function TargetLine({ price, target, ccy = "", lang, className = "" }) {
  if (!(Number.isFinite(target) && target > 0)) return null;
  const en = lang === "en";
  const gap = targetGap(price, target);
  const hit = Number.isFinite(gap) && gap <= 0;
  return (
    <div className={`tgt-line ${hit ? "hit" : ""} ${className}`} title={en ? "Your target (sell) price" : sk("Vaše cílová cena pro prodej")}>
      🏁 {en ? "Target" : sk("Cíl")} {fmtMoney(target, ccy, lang)}
      {Number.isFinite(gap) && (hit
        ? <b> · {en ? "target reached" : sk("cíl dosažen")}</b>
        : <span> · {en ? "to go" : sk("zbývá")} <b>+{fmtPct(gap, lang, 1, false)}</b></span>)}
    </div>
  );
}

export function TargetDialog({ ticker, price, ccy = "", value, onSave, onClose, lang }) {
  const en = lang === "en";
  return createPortal(
    <div className="modal-backdrop" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="modal card" role="dialog" aria-modal="true" aria-label={en ? "Target price" : sk("Cílová cena")} onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2 style={{ fontSize: 17 }}>🏁 {en ? "Target price" : sk("Cílová cena")} – {ticker}</h2>
          <button className="wl-x" onClick={onClose} aria-label="×">×</button>
        </div>
        <form className="auth-form" onSubmit={(e) => {
          e.preventDefault();
          const v = parseNum(e.currentTarget.elements.tgt.value);
          onSave(Number.isFinite(v) && v > 0 ? v : null);
          onClose();
        }}>
          <label>{en ? "At what price do you want to sell?" : sk("Za kolik chcete akcii prodat?")}
            <input name="tgt" autoFocus inputMode="decimal" defaultValue={Number.isFinite(value) ? String(value).replace(".", en ? "." : ",") : ""} placeholder={Number.isFinite(price) ? (en ? `now ${fmtMoney(price, ccy, lang)}` : sk`teď ${fmtMoney(price, ccy, lang)}`) : ""} />
          </label>
          <div className="muted tiny">{en
            ? "When the price reaches it, you get a notification. The list shows how far the price still is from the target. Leave empty to remove."
            : sk("Když cena dosáhne cíle, přijde vám upozornění. V seznamu uvidíte, kolik procent zbývá do cíle. Pro smazání nechte prázdné.")}</div>
          <button className="btn" type="submit">{en ? "Save" : sk("Uložit")}</button>
          {Number.isFinite(value) && <button type="button" className="btn secondary" onClick={() => { onSave(null); onClose(); }}>{en ? "Remove target" : sk("Smazat cíl")}</button>}
        </form>
      </div>
    </div>,
    document.body,
  );
}
