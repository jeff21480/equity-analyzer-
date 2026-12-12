import { BROKERS } from "../brokers/index.js";
import { sk } from "../lib/tr.js";

export default function About({ lang, t }) {
  const a = t.about;
  const list = BROKERS.filter((b) => b.id !== "manual");
  const ready = list.filter((b) => b.status === "ready");
  const soon = list.filter((b) => b.status !== "ready");
  const item = (b) => (
    <li key={b.id} className={`ab-broker ${b.status}`}>
      <span className="ab-bname">{b.name}</span>
      {b.formats && <span className="muted small">{b.formats}</span>}
      <span className={`badge ${b.status}`}>{b.status === "ready" ? t.ready : t.soon}</span>
    </li>
  );
  return (
    <section className="card about">
      <h2>{a.title}</h2>
      <p className="about-lead">{a.body}</p>

      <h3 className="card-title">{a.whatTitle}</h3>
      <div className="about-features">
        {a.features.map(([ic, name, desc]) => (
          <div key={name} className="about-feature">
            <span className="af-ic" aria-hidden="true">{ic}</span>
            <div><b>{name}</b><p className="muted small">{desc}</p></div>
          </div>
        ))}
      </div>

      <h3 className="card-title">{a.brokersTitle}</h3>
      <ul className="about-brokers2">{ready.map(item)}{soon.map(item)}</ul>
      <p className="muted small">{a.brokersNote}</p>

      <p className="muted">{a.dataNote}</p>
      <p className="warn-box">{a.notAdvice}</p>
      <p className="small">
        <button className="link-btn inline" onClick={() => window.dispatchEvent(new CustomEvent("ea-legal", { detail: "terms" }))}>{lang === "en" ? "Terms of use" : sk("Podmínky použití")}</button>
        {" · "}
        <button className="link-btn inline" onClick={() => window.dispatchEvent(new CustomEvent("ea-legal", { detail: "privacy" }))}>{lang === "en" ? "Privacy policy" : sk("Zásady ochrany osobních údajů")}</button>
      </p>
    </section>
  );
}
