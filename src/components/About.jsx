import { BROKERS } from "../brokers/index.js";

export default function About({ lang, t }) {
  const a = t.about;
  return (
    <section className="card">
      <h2>{a.title}</h2>
      <p>{a.body}</p>
      <h3 className="card-title">{t.supported}</h3>
      <ul className="about-brokers">
        {BROKERS.filter((b) => b.id !== "manual").map((b) => (
          <li key={b.id}>
            {b.name} <span className={`badge ${b.status}`}>{b.status === "ready" ? t.ready : t.soon}</span>
          </li>
        ))}
      </ul>
      <p className="muted">{a.dataNote}</p>
      <p className="warn-box">{a.notAdvice}</p>
    </section>
  );
}
