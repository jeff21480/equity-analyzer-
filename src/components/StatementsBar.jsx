import { periodOf } from "../lib/brokerUi.js";
import { sk } from "../lib/tr.js";

// List of uploaded statements for a broker + a clear "Add statement" button.
export default function StatementsBar({ b, acc, lang, onAdd }) {
  if (!b || !(b.parse || b.parseFile)) return null;
  const names = Object.keys(acc?.statements || {});
  const list = names.length ? names : [acc?.fileName || "—"];
  return (
    <div className="stmts">
      <div className="stmts-list">
        <span className="stmts-title">📄 {lang === "en" ? "Uploaded statements" : sk("Nahrané výpisy")} ({list.length}):</span>
        {list.map((n) => <span key={n} className="stmt-chip" title={n}>{periodOf(n) || n}</span>)}
      </div>
      <button className="btn stmts-add" onClick={onAdd}>＋ {lang === "en" ? "Add statement" : sk("Přidat výpis")}</button>
      <div className="muted tiny stmts-note">{lang === "en" ? "Add statements for other periods – trades are combined, duplicates are skipped, positions follow the newest statement." : sk("Přidejte výpisy za další období – obchody se sečtou, duplicity se přeskočí a pozice se vezmou z nejnovějšího výpisu.")} {b.formats && `(${b.formats})`}</div>
    </div>
  );
}
