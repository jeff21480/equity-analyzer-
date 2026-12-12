// First-run guide for a signed-in user without any statement: 1. pick broker → 2. how to download
// the statement → 3. upload it here. "Teď ne" hides it for 3 days (per user, in this browser).
import { useRef, useState } from "react";
import { BROKERS, STATEMENT_ACCEPT } from "../brokers/index.js";
import { importStatement } from "../lib/importStatement.js";
import { sk } from "../lib/tr.js";

const KEY = (uid) => `ea_onboard_v1_${uid}`;
const SNOOZE = 3 * 86400000;
export function onboardingSnoozed(uid) {
  try { return Date.now() - Number(localStorage.getItem(KEY(uid)) || 0) < SNOOZE; } catch { return false; }
}
export function snoozeOnboarding(uid) { try { localStorage.setItem(KEY(uid), String(Date.now())); } catch { /* private mode */ } }

export default function Onboarding({ user, setPortfolio, onClose, onDone, onDemo, lang, t }) {
  const cz = lang !== "en";
  const [step, setStep] = useState(1);
  const [b, setB] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [count, setCount] = useState(0);
  const fileRef = useRef(null);
  const brokers = BROKERS.filter((x) => x.status === "ready" && x.id !== "manual");
  const later = () => { snoozeOnboarding(user.id); onClose(); };
  // the broker's own last step ("click Upload statement here") is step 3 of this guide
  const steps = b ? (b.steps?.[cz ? sk("cz") : "en"] || []).filter((s) => !/Nahrát výpis|Upload statement/i.test(s)) : [];

  async function onFile(e) {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    if (!files.length) return;
    setBusy(true); setErr("");
    try {
      const res = await importStatement(b, files.length > 1 ? files : files[0], setPortfolio);
      setCount(res.positions.length);
      snoozeOnboarding(user.id);
      setStep(4);
    } catch (x) {
      setErr(`${t.importFail}${x?.message && x.message !== "0" ? ": " + x.message : ""}`);
    } finally { setBusy(false); }
  }

  const Dots = () => (
    <div className="ob-dots">{[1, 2, 3].map((n) => <span key={n} className={n === step ? "on" : n < step ? "done" : ""}>{n < step ? "✓" : n}</span>)}</div>
  );

  return (
    <div className="modal-backdrop" onClick={later}>
      <div className="modal card ob" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2>{step === 4 ? (cz ? sk("Hotovo 🎉") : "Done 🎉") : cz ? sk("Nahrajte svůj výpis") : "Upload your statement"}</h2>
          <button className="wl-x" onClick={later} aria-label={cz ? sk("Zavřít") : "Close"}>×</button>
        </div>
        {step < 4 && <Dots />}

        {step === 1 && (<>
          <p className="ob-lead">{cz ? sk("Za pár minut uvidíte svoje portfolio, skutečný zisk, daně i dividendy. Stačí 3 kroky.") : "In a few minutes you'll see your portfolio, real profit, taxes and dividends. Just 3 steps."}</p>
          <div className="ob-q">{cz ? sk("1. U jakého brokera máte akcie?") : "1. Which broker do you use?"}</div>
          <div className="ob-brokers">
            {brokers.map((x) => (
              <button key={x.id} className={`ob-broker ${b?.id === x.id ? "on" : ""}`} onClick={() => { setB(x); setErr(""); setStep(2); }}>{x.name}</button>
            ))}
          </div>
          {onDemo && <button className="ob-demo" onClick={() => { snoozeOnboarding(user.id); onDemo(); }}>👀 {cz ? sk("Nejdřív se podívat na ukázkové portfolio") : "First look at a sample portfolio"}</button>}
          <p className="muted small">{cz ? sk("Máte víc brokerů? Začněte jedním, další přidáte v „Moje portfolio“. Váš broker tu není nebo výpis nemáte? Akcie můžete zadat i ručně v „Moje portfolio“.") : "More brokers? Start with one and add the rest in “My portfolio”. Not listed? You can enter holdings by hand there."}</p>
        </>)}

        {step === 2 && b && (<>
          <div className="ob-q">{cz ? sk`2. Stáhněte si výpis z ${b.name}` : `2. Download your ${b.name} statement`}</div>
          <ol className="ob-steps">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <p className="muted small">{cz ? sk`Soubor: ${b.formats}. Výpis obsahuje jen vaše akcie a obchody – nikdo jiný ho neuvidí.` : `File: ${b.formats}. Only you can see it.`}</p>
          <div className="ob-nav">
            <button className="btn secondary small" onClick={() => setStep(1)}>← {cz ? sk("Zpět") : "Back"}</button>
            <button className="btn" onClick={() => setStep(3)}>{cz ? sk("Mám stažený soubor →") : "I have the file →"}</button>
          </div>
        </>)}

        {step === 3 && b && (<>
          <div className="ob-q">{cz ? sk`3. Nahrajte výpis z ${b.name} sem` : `3. Upload your ${b.name} statement`}</div>
          <p className="ob-lead">{cz ? sk("Klikněte na tlačítko a vyberte stažený soubor (najdete ho ve složce Stažené soubory).") : "Tap the button and pick the downloaded file (usually in Downloads)."}{b.multiFile || b.id === "trading212" ? (cz ? sk(" Můžete vybrat i víc souborů najednou.") : " You can pick several files at once.") : ""}</p>
          <input ref={fileRef} type="file" accept={STATEMENT_ACCEPT} multiple hidden onChange={onFile} />
          <button className="btn ob-upload" disabled={busy} onClick={() => fileRef.current?.click()}>📄 {busy ? (cz ? sk("Načítám výpis…") : "Reading…") : cz ? sk("Vybrat soubor a nahrát") : "Choose file and upload"}</button>
          {err && <p className="ob-err">{err}</p>}
          <div className="ob-nav">
            <button className="btn secondary small" onClick={() => setStep(2)}>← {cz ? sk("Zpět na návod") : "Back to guide"}</button>
          </div>
        </>)}

        {step === 4 && (<>
          <p className="ob-lead">{cz ? sk`Výpis z ${b?.name} je nahraný – načteno ${count} ${count === 1 ? sk("pozice") : count >= 2 && count <= 4 ? sk("pozice") : sk("pozic")}.` : `Your ${b?.name} statement is in – ${count} positions.`}</p>
          <p className="muted small">{cz ? sk("Nový výpis nahrajte vždy, když chcete mít čísla aktuální (třeba jednou za měsíc).") : "Upload a new statement whenever you want fresh numbers."}</p>
          <div className="ob-nav"><span /><button className="btn" onClick={onDone}>{cz ? sk("Zobrazit moje portfolio →") : "Show my portfolio →"}</button></div>
        </>)}

        {step < 4 && <button className="ob-later" onClick={later}>{cz ? sk("Teď ne, připomenout později") : "Not now"}</button>}
      </div>
    </div>
  );
}
