import { useRef, useState } from "react";
import FaceAvatar, { PRESETS, BGS, SKINS, EYES, MOUTHS, ACCS, EYE_NAMES, MOUTH_NAMES, ACC_NAMES, randomFace } from "./FaceAvatar.jsx";
import { sk } from "../lib/tr.js";

const EMOJIS = ["😀", "😎", "🤓", "🧐", "🤠", "🥷", "🦊", "🐻", "🐼", "🦁", "🐯", "🐺", "🦅", "🐂", "🐻‍❄️", "🐳", "🚀", "💎", "📈", "💰", "🏆", "🔥", "⚡", "🎯", "🍀", "☕", "⚽", "🎸"];

// Avatar = { type: "emoji", value: "🦊" } | { type: "img", value: "data:image/jpeg;base64,…" } | null
export function Avatar({ avatar, fallback = "?", size = 22 }) {
  const st = { width: size, height: size, fontSize: Math.round(size * 0.7) };
  if (avatar?.type === "face") return <FaceAvatar face={avatar.value} size={size} />;
  if (avatar?.type === "img") return <img className="avatar" src={avatar.value} alt="" style={st} />;
  if (avatar?.type === "emoji") return <span className="avatar emoji" style={st} aria-hidden="true">{avatar.value}</span>;
  return <span className="avatar letter" style={{ ...st, fontSize: Math.round(size * 0.5) }} aria-hidden="true">{fallback}</span>;
}

// photo → small square JPEG (128 px, centre crop) so it is tiny to store and sync
function toThumb(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const S = 128, side = Math.min(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = S; c.height = S;
      c.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}

export default function AvatarPicker({ avatar, setAvatar, fallback, lang, onClose }) {
  const cz = lang !== "en";
  const file = useRef(null);
  const [err, setErr] = useState("");
  const [face, setFace] = useState(avatar?.type === "face" ? avatar.value : PRESETS[0].f);
  const [showEmoji, setShowEmoji] = useState(avatar?.type === "emoji");
  const step = (k, n, d) => setFace((f) => ({ ...f, [k]: ((f[k] ?? 0) + d + n) % n }));
  const parts = [
    ["bg", cz ? sk("Pozadí") : "Background", BGS.length, () => `${(face.bg % BGS.length) + 1}/${BGS.length}`],
    ["skin", cz ? sk("Barva") : "Colour", SKINS.length, () => `${(face.skin % SKINS.length) + 1}/${SKINS.length}`],
    ["eyes", cz ? sk("Oči") : "Eyes", EYES.length, () => EYE_NAMES[EYES[face.eyes % EYES.length]]],
    ["mouth", cz ? sk("Pusa") : "Mouth", MOUTHS.length, () => MOUTH_NAMES[MOUTHS[face.mouth % MOUTHS.length]]],
    ["acc", cz ? sk("Doplněk") : "Extra", ACCS.length, () => ACC_NAMES[ACCS[face.acc % ACCS.length]]],
  ];
  async function onFile(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/^image\//.test(f.type)) return setErr(cz ? sk("Vyberte prosím obrázek (JPG, PNG…).") : "Please choose an image (JPG, PNG…).");
    try { setAvatar({ type: "img", value: await toThumb(f) }); onClose(); } catch { setErr(cz ? sk("Obrázek se nepodařilo načíst.") : "Could not read the image."); }
  }
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card avatar-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2 style={{ fontSize: 18 }}>{cz ? sk("Vaše ikona") : "Your icon"}</h2>
          <button className="wl-x" onClick={onClose} aria-label="×">×</button>
        </div>
        <div className="avatar-now"><Avatar avatar={avatar} fallback={fallback} size={64} /></div>
        <input ref={file} type="file" accept="image/*" hidden onChange={onFile} />
        <button className="btn" style={{ width: "100%" }} onClick={() => file.current?.click()}>📷 {cz ? sk("Nahrát fotku") : "Upload a photo"}</button>
        <div className="av-sec">{cz ? sk("Hotové postavičky") : "Characters"}</div>
        <div className="face-grid">
          {PRESETS.map((p) => (
            <button key={p.name} onClick={() => setFace(p.f)} title={p.name}>
              <FaceAvatar face={p.f} size={46} /><span>{p.name}</span>
            </button>
          ))}
        </div>
        <div className="av-sec">{cz ? sk("Vlastní postavička") : "Build your own"}</div>
        <div className="face-builder">
          <FaceAvatar face={face} size={96} />
          <div className="fb-rows">
            {parts.map(([k, label, n, val]) => (
              <div key={k} className="fb-row">
                <span className="muted small">{label}</span>
                <button onClick={() => step(k, n, -1)} aria-label="◀">◀</button>
                <b>{val()}</b>
                <button onClick={() => step(k, n, 1)} aria-label="▶">▶</button>
              </div>
            ))}
          </div>
        </div>
        <div className="fb-acts">
          <button className="btn secondary" onClick={() => setFace(randomFace())}>🎲 {cz ? sk("Zamíchat") : "Shuffle"}</button>
          <button className="btn" onClick={() => { setAvatar({ type: "face", value: face }); onClose(); }}>✓ {cz ? sk("Použít postavičku") : "Use character"}</button>
        </div>
        <button className="link-btn" style={{ marginTop: 12, padding: 0 }} onClick={() => setShowEmoji((v) => !v)}>{showEmoji ? "▾" : "▸"} {cz ? sk("Nebo obyčejné emoji") : "Or a plain emoji"}</button>
        {showEmoji && <div className="emoji-grid">
          {EMOJIS.map((e) => (
            <button key={e} className={avatar?.type === "emoji" && avatar.value === e ? "on" : ""} onClick={() => { setAvatar({ type: "emoji", value: e }); onClose(); }} aria-label={e}>{e}</button>
          ))}
        </div>}
        {err && <div className="err-box" style={{ marginTop: 10 }}>{err}</div>}
        {avatar && <button className="link-btn danger" style={{ marginTop: 12 }} onClick={() => { setAvatar(null); onClose(); }}>{cz ? sk("Odebrat ikonu") : "Remove icon"}</button>}
        <div className="muted tiny" style={{ marginTop: 8 }}>{cz ? sk("Ikona se uloží do vašeho účtu a uvidí ji správce aplikace u zpráv, které mu pošlete přes 💬. Fotka se zmenší na malý čtverec.") : "The icon is saved to your account and the app admin sees it next to messages you send via 💬. Photos are shrunk to a small square."}</div>
      </div>
    </div>
  );
}
