import { sectorLabel } from "../lib/sectors.js";
import Donut from "./Donut.jsx";

export default function SectorDonut({ data, currency, lang, title }) {
  if (!data.length) return null;
  return (
    <div className="donut">
      {title && <h3 className="card-title">{title}</h3>}
      <Donut
        items={data.map((d) => ({ key: d.key, label: sectorLabel(d.key, lang), value: d.value }))}
        currency={currency} lang={lang}
        totalLabel={lang === "en" ? "Total" : "Celkem"}
        otherLabel={lang === "en" ? "Other" : "Ostatní"}
      />
    </div>
  );
}
