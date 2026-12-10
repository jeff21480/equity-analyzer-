// "Je tu nová verze aplikace": shown when a newer release came out while the app stayed open on screen
// (when the app is reopened / comes back to the foreground, it updates by itself – see App.jsx).
export default function UpdateBanner({ lang, onLater }) {
  const cz = lang !== "en";
  return (
    <div className="card update-pop" role="status">
      <span style={{ fontSize: 24 }} aria-hidden="true">✨</span>
      <div style={{ flex: 1, minWidth: 170 }}>
        <b>{cz ? "Je tu nová verze aplikace" : "A new version is available"}</b>
        <div className="muted small">{cz ? "Aplikaci průběžně vylepšujeme. Klepněte na Obnovit – vaše data zůstanou uložená." : "Tap Reload – your data stays saved."}</div>
      </div>
      <button className="btn small" onClick={() => window.location.reload()}>🔄 {cz ? "Obnovit" : "Reload"}</button>
      <button className="btn small secondary" onClick={onLater}>{cz ? "Později" : "Later"}</button>
    </div>
  );
}
