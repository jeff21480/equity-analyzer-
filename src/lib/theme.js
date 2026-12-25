// Day (light) / night (dark) look of the app. The choice is kept in this browser.
const KEY = "ea_theme_v1";
export const getTheme = () => { try { return localStorage.getItem(KEY) === "light" ? "light" : "dark"; } catch { return "dark"; } };
export function applyTheme(t) {
  const light = t === "light";
  document.documentElement.classList.toggle("light", light);
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", light ? "#f6f7fc" : "#5b2bff");
}
export function setTheme(t) {
  try { localStorage.setItem(KEY, t); } catch { /* private mode */ }
  applyTheme(t);
}
