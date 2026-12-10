// Dividends from abroad in the Czech tax return (příloha č. 3): which country a dividend comes from,
// and how much of the foreign tax can be credited. Informational only – not tax advice.

const SUFFIX = { US: "US", DE: "DE", UK: "GB", FR: "FR", NL: "NL", ES: "ES", IT: "IT", CH: "CH", PL: "PL", DK: "DK", BE: "BE", PT: "PT", FI: "FI", NO: "NO", SE: "SE", CZ: "CZ", IE: "IE", AT: "AT", CA: "CA" };
export const COUNTRY_NAMES = {
  US: "USA", DE: "Německo", GB: "Velká Británie", FR: "Francie", NL: "Nizozemsko", ES: "Španělsko", IT: "Itálie", CH: "Švýcarsko",
  PL: "Polsko", DK: "Dánsko", BE: "Belgie", PT: "Portugalsko", FI: "Finsko", NO: "Norsko", SE: "Švédsko", CZ: "Česko", IE: "Irsko",
  AT: "Rakousko", CA: "Kanada", LU: "Lucembursko", JE: "Jersey", BM: "Bermudy", KY: "Kajmanské ostrovy", TW: "Tchaj-wan", CN: "Čína", JP: "Japonsko", AU: "Austrálie",
};
// most Czech tax treaties: at most 15 % of a portfolio dividend can be credited
export const CREDIT_RATE = 0.15;
// the Czech tax on foreign dividends (separate tax base, § 16a) – 15 %
export const CZ_RATE = 0.15;

/** country code of a dividend: ISIN prefix, else the listing suffix (AAPL.US), else the holding's data, else USA */
export function divCountry(d, lookup = {}) {
  const fromIsin = (x) => (/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(String(x || "").trim()) ? String(x).trim().slice(0, 2) : null);
  const fromSym = (x) => { const m = String(x || "").toUpperCase().match(/\.([A-Z]{2})$/); return m ? SUFFIX[m[1]] || null : null; };
  const h = lookup[String(d.ticker || "").toUpperCase()] || {};
  return fromIsin(d.isin) || fromIsin(h.isin) || fromSym(d.symbol) || fromSym(h.symbol) || "US";
}
