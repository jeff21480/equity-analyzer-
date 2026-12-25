// Generates src/light.css (the light "day" theme) from src/styles.css (the dark theme).
// Every colour in a rule is moved to the light side: dark surfaces become light, white overlays become
// faint dark ones, pastel text becomes deep text; saturated colours (buttons, gains/losses) stay.
// Run after bigger style changes:  node scripts/gen-light.mjs
import fs from "node:fs";
import postcss from "postcss";

const SRC = new URL("../src/styles.css", import.meta.url);
const OUT = new URL("../src/light.css", import.meta.url);

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b/g;
function parse(c) {
  c = c.trim().toLowerCase();
  if (c === "white") return [255, 255, 255, 1];
  if (c === "black") return [0, 0, 0, 1];
  if (c[0] === "#") {
    let h = c.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join("");
    const n = parseInt(h.slice(0, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
  }
  const m = c.match(/rgba?\(([^)]*)\)/);
  if (!m) return null;
  const p = m[1].split(/[,\s/]+/).filter(Boolean).map((x) => (x.endsWith("%") ? parseFloat(x) / 100 : parseFloat(x)));
  if (p.length < 3 || p.slice(0, 3).some((x) => !Number.isFinite(x))) return null;
  return [p[0], p[1], p[2], Number.isFinite(p[3]) ? p[3] : 1];
}
function hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function rgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
const out = (r, g, b, a) => (a >= 0.999 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${+a.toFixed(3)})`);
const INK = [15, 11, 38]; // deep text / overlay colour of the light theme

// is this colour a "real" colour (buttons, gains, accents) rather than a surface / text tone?
const vivid = (c) => { const [, s, l] = hsl(c); return s > 0.35 && l > 0.25 && l < 0.8; };

function mapColor(c, kind, ctx) {
  const [r, g, b, a] = c;
  const [h, s, l] = hsl(c);
  if (kind === "bg") {
    if (ctx.backdrop && l < 0.3) return out(20, 18, 40, Math.min(a, 0.45));
    if (l >= 0.88) return a < 0.999 ? out(...INK, Math.min(0.5, a * 0.9)) : null; // white overlay → faint ink; opaque white (logos) stays
    if (l <= 0.28) { const [R, G, B] = rgb(h, Math.min(s, 0.35), 0.975 - l * 0.12); return out(R, G, B, a); } // dark surface → light surface
    return null;
  }
  if (kind === "border") {
    if (l >= 0.85) return out(...INK, Math.min(0.35, a * 1.1 + 0.04));
    if (l <= 0.28) return out(...INK, 0.14);
    if (l > 0.6 && s > 0.3) { const [R, G, B] = rgb(h, s, 0.5); return out(R, G, B, Math.max(a, 0.45)); }
    return null;
  }
  if (kind === "shadow") {
    if (l <= 0.2) return out(20, 18, 40, +(a * 0.35).toFixed(3));
    if (l >= 0.85) return out(...INK, Math.min(0.2, a));
    return null;
  }
  // text (color / fill / stroke)
  if (l >= 0.85) return ctx.onVivid ? null : out(...INK, Math.max(0.8, a));
  if (l >= 0.45 && s > 0.25) { if (ctx.onVivid) return null; const [R, G, B] = rgb(h, Math.min(1, s), 0.32); return out(R, G, B, Math.max(0.9, a)); }
  if (l >= 0.5 && s <= 0.25) return ctx.onVivid ? null : out(...INK, Math.max(0.78, a));
  return null;
}

function kindOf(prop) {
  if (prop.startsWith("--")) return null;
  if (prop.startsWith("background")) return "bg";
  if (prop.startsWith("border") || prop.startsWith("outline")) return "border";
  if (prop === "box-shadow" || prop === "text-shadow") return "shadow";
  if (prop === "color" || prop === "fill" || prop === "stroke" || prop === "caret-color" || prop === "-webkit-text-fill-color") return "text";
  return null;
}

const prefix = (sel) => sel.split(",").map((x) => {
  x = x.trim();
  if (x === ":root" || x === "html") return "html.light";
  if (x.startsWith("html")) return "html.light" + x.slice(4);
  return `html.light ${x}`;
}).join(", ");

const root = postcss.parse(fs.readFileSync(SRC, "utf8"));
const res = postcss.root();
function walk(container, target) {
  container.each((node) => {
    if (node.type === "atrule") {
      if (/keyframes/.test(node.name)) return;
      if (node.name === "media" || node.name === "supports") {
        const a = postcss.atRule({ name: node.name, params: node.params });
        walk(node, a);
        if (a.nodes && a.nodes.length) target.append(a);
      }
      return;
    }
    if (node.type !== "rule") return;
    if (/^(from|to|\d+%)/.test(node.selector)) return;
    if (/\.heat-/.test(node.selector)) return; // market heat map stays dark
    // does this rule paint text on a vivid background (a coloured button)?
    let onVivid = false;
    node.walkDecls((d) => { if (kindOf(d.prop) === "bg") for (const m of d.value.match(COLOR_RE) || []) { const c = parse(m); if (c && c[3] > 0.6 && vivid(c)) onVivid = true; } });
    const ctx = { onVivid, backdrop: /modal-backdrop|backdrop/.test(node.selector) };
    const decls = [];
    node.walkDecls((d) => {
      const kind = kindOf(d.prop);
      if (!kind) return;
      let changed = false;
      const v = d.value.replace(COLOR_RE, (m) => {
        const c = parse(m);
        if (!c) return m;
        const n = mapColor(c, kind, ctx);
        if (n && n !== m) { changed = true; return n; }
        return m;
      });
      if (changed) decls.push(postcss.decl({ prop: d.prop, value: v, important: d.important }));
    });
    if (decls.length) { const r = postcss.rule({ selector: prefix(node.selector) }); decls.forEach((d) => r.append(d)); target.append(r); }
  });
}
walk(root, res);

const head = `/* Light "day" theme – generated by scripts/gen-light.mjs from styles.css, then the hand-made part at the end. */
html.light {
  color-scheme: light;
  --bg0: #f6f7fc; --bg1: #eef0f8; --surface: #ffffff; --surface2: #f3f3fa;
  --line: rgba(24, 20, 52, 0.12); --line2: rgba(107, 43, 255, 0.28);
  --text: #0f0b26; --muted: rgba(15, 11, 38, 0.86); --muted2: rgba(15, 11, 38, 0.78);
  --up: #15913f; --down: #d92d4b; --warn: #b77800;
  --shadow: 0 10px 30px rgba(24, 20, 52, 0.12); --focus: 0 0 0 3px rgba(42, 120, 255, 0.3);
}
html.light body {
  background: radial-gradient(1200px 600px at 20% -10%, rgba(110, 70, 255, 0.12), transparent 60%),
    radial-gradient(900px 700px at 80% 10%, rgba(50, 150, 255, 0.10), transparent 55%), linear-gradient(180deg, var(--bg0), var(--bg1));
  background-attachment: fixed;
}
`;
const manualPath = new URL("../src/light-extra.css", import.meta.url);
fs.writeFileSync(OUT, head + res.toString() + "\n");
console.log("light.css rules:", res.nodes.length, fs.existsSync(manualPath) ? "(+ light-extra.css)" : "");
