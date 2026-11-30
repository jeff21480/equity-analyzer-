import { useRef, useState } from "react";

const EMOJIS = ["😀", "😎", "🤓", "🧐", "🤠", "🥷", "🦊", "🐻", "🐼", "🦁", "🐯", "🐺", "🦅", "🐂", "🐻‍❄️", "🐳", "🚀", "💎", "📈", "💰", "🏆", "🔥", "⚡", "🎯", "🍀", "☕", "⚽", "🎸"];

// Avatar = { type: "emoji", value: "🦊" } | { type: "img", value: "data:image/jpeg;base64,…" } | null
export function Avatar({ avatar, fallback = "?", size = 22 }) {
  const st = { width: size, height: size, fontSize: Math.round(size * 0.7) };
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
  async function onFile(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/^image\//.test(f.type)) return setErr(cz ? "Vyberte prosím obrázek (JPG, PNG…)." : "Please choose an image (JPG, PNG…).");
    try { setAvatar({ type: "img", value: await toThumb(f) }); onClose(); } catch { setErr(cz ? "Obrázek se nepodařilo načíst." : "Could not read the image."); }
  }
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card avatar-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2 style={{ fontSize: 18 }}>{cz ? "Vaše ikona" : "Your icon"}</h2>
          <button className="wl-x" onClick={onClose} aria-label="×">×</button>
        </div>
        <div className="avatar-now"><Avatar avatar={avatar} fallback={fallback} size={64} /></div>
        <input ref={file} type="file" accept="image/*" hidden onChange={onFile} />
        <button className="btn" style={{ width: "100%" }} onClick={() => file.current?.click()}>📷 {cz ? "Nahrát fotku" : "Upload a photo"}</button>
        <div className="muted small" style={{ margin: "14px 0 6px" }}>{cz ? "…nebo vyberte emoji:" : "…or pick an emoji:"}</div>
        <div className="emoji-grid">
          {EMOJIS.map((e) => (
            <button key={e} className={avatar?.type === "emoji" && avatar.value === e ? "on" : ""} onClick={() => { setAvatar({ type: "emoji", value: e }); onClose(); }} aria-label={e}>{e}</button>
          ))}
        </div>
        {err && <div className="err-box" style={{ marginTop: 10 }}>{err}</div>}
        {avatar && <button className="link-btn danger" style={{ marginTop: 12 }} onClick={() => { setAvatar(null); onClose(); }}>{cz ? "Odebrat ikonu" : "Remove icon"}</button>}
        <div className="muted tiny" style={{ marginTop: 8 }}>{cz ? "Ikona se uloží do vašeho účtu a uvidí ji správce aplikace u zpráv, které mu pošlete přes 💬. Fotka se zmenší na malý čtverec." : "The icon is saved to your account and the app admin sees it next to messages you send via 💬. Photos are shrunk to a small square."}</div>
      </div>
    </div>
  );
}
