// 🎤 Dictate instead of typing: the browser's own speech recognition (Chrome, Edge, Safari, Android).
// Tap → speak → the words appear in the text field; tap again (or pause) to stop. Hidden where unsupported.
import { useEffect, useRef, useState } from "react";
import { sk } from "../lib/tr.js";

const Rec = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

export default function MicButton({ lang, value, onChange, disabled }) {
  const [on, setOn] = useState(false);
  const rec = useRef(null);
  const base = useRef("");
  useEffect(() => () => { try { rec.current?.abort(); } catch { /* already stopped */ } }, []);
  if (!Rec) return null;
  const en = lang === "en";

  const start = () => {
    const r = new Rec();
    r.lang = lang === "en" ? "en-US" : lang === "sk" ? "sk-SK" : "cs-CZ";
    r.continuous = true;
    r.interimResults = true;
    base.current = value ? value.replace(/\s*$/, " ") : "";
    let done = "";
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) done += t; else interim += t;
      }
      const txt = (base.current + done + interim).replace(/\s+/g, " ").trimStart();
      onChange(txt.charAt(0).toUpperCase() + txt.slice(1));
    };
    r.onerror = () => setOn(false);
    r.onend = () => setOn(false);
    rec.current = r;
    try { r.start(); setOn(true); } catch { setOn(false); }
  };
  const stop = () => { try { rec.current?.stop(); } catch { /* ignore */ } setOn(false); };

  return (
    <button type="button" className={`mic-btn${on ? " on" : ""}`} disabled={disabled} onClick={on ? stop : start}
      title={on ? (en ? "Stop dictation" : sk("Zastavit diktování")) : (en ? "Dictate the message" : sk("Nadiktovat zprávu"))}
      aria-label={on ? (en ? "Stop dictation" : sk("Zastavit diktování")) : (en ? "Dictate the message" : sk("Nadiktovat zprávu"))}>
      {on ? "⏹" : "🎤"}
    </button>
  );
}
