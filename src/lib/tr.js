// Slovak layer on top of the Czech texts.
// The app is written in Czech + English. Every Czech text is passed through sk():
//   sk("Text")            → plain string
//   sk`Text ${x} více`    → template (dictionary key "Text {} více")
//   sk(obj | array)       → deep copy with all strings translated (cached)
// When the current language is not Slovak, sk() returns the Czech text unchanged.
// Missing translations fall back to Czech.
// The dictionary is loaded only when Slovak is selected (keeps the app small for others).
let SK = {};
let ready = false;
let loading = null;
export function loadSk() {
  if (!loading) loading = import("./sk.json").then((m) => { SK = m.default || m; ready = true; }).catch(() => { loading = null; });
  return loading;
}

let cur = "cz";
export function setTrLang(lang) { cur = lang; }
export function trLang() { return cur; }

const cache = new WeakMap();

function deep(v) {
  if (typeof v === "string") return SK[v] ?? v;
  if (!v || typeof v !== "object" || v.$$typeof) return v;
  if (!ready) return v; // until the dictionary arrives, show Czech (and don't cache it)
  const hit = cache.get(v);
  if (hit) return hit;
  let out;
  if (Array.isArray(v)) out = v.map(deep);
  else {
    out = {};
    for (const k of Object.keys(v)) out[k] = deep(v[k]);
  }
  cache.set(v, out);
  return out;
}

export function sk(s, ...vals) {
  // Tagged template
  if (Array.isArray(s) && Array.isArray(s.raw)) {
    let parts = s;
    if (cur === "sk") {
      const t = SK[s.join("{}")];
      if (t) parts = t.split("{}");
      if (parts.length !== s.length) parts = s;
    }
    let r = parts[0];
    for (let i = 0; i < vals.length; i++) r += String(vals[i]) + parts[i + 1];
    return r;
  }
  if (cur !== "sk") return s;
  return deep(s);
}
