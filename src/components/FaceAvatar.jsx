// Own cartoon avatars ("postavičky") drawn as SVG – no external images.
// A face = { bg, skin, eyes, mouth, acc } indexes into the lists below (tiny to store & sync).

export const BGS = [
  ["#6b2bff", "#2aa8ff"], ["#ff5c6c", "#f5a524"], ["#00a888", "#3ddc84"], ["#e24d8b", "#9887ef"],
  ["#0f172a", "#334155"], ["#f2a600", "#ff7a45"], ["#2563eb", "#06b6d4"], ["#7c3aed", "#db2777"],
];
export const SKINS = ["#ffd7b5", "#f1c27d", "#c68642", "#8d5524", "#ffe066", "#a7f3d0", "#c4b5fd", "#fda4af"];
export const EYES = ["dots", "happy", "wink", "dollar", "star", "sleepy", "laser", "cool", "big", "crazy"];
export const MOUTHS = ["smile", "grin", "o", "tongue", "smirk", "flat", "money", "teeth"];
export const ACCS = ["none", "shades", "monocle", "tophat", "crown", "headphones", "bull", "bear", "cap", "party", "mustache", "rocket"];

export const EYE_NAMES = { dots: "Tečky", happy: "Šťastné", wink: "Mrk", dollar: "Dolary", star: "Hvězdy", sleepy: "Ospalé", laser: "Laser", cool: "V pohodě", big: "Velké", crazy: "Šílené" };
export const MOUTH_NAMES = { smile: "Úsměv", grin: "Široký úsměv", o: "Údiv", tongue: "Jazyk", smirk: "Úšklebek", flat: "Neutrál", money: "Měšec", teeth: "Zuby" };
export const ACC_NAMES = { none: "Nic", shades: "Brýle", monocle: "Monokl", tophat: "Cylindr", crown: "Koruna", headphones: "Sluchátka", bull: "Býčí rohy", bear: "Medvědí uši", cap: "Kšiltovka", party: "Párty", mustache: "Knír", rocket: "Raketa" };

// ready-made characters (investor theme)
export const PRESETS = [
  { name: "Býk", f: { bg: 2, skin: 2, eyes: 1, mouth: 1, acc: 6 } },
  { name: "Medvěd", f: { bg: 1, skin: 3, eyes: 5, mouth: 5, acc: 7 } },
  { name: "Wall Street", f: { bg: 4, skin: 0, eyes: 7, mouth: 4, acc: 3 } },
  { name: "Na Měsíc", f: { bg: 7, skin: 6, eyes: 4, mouth: 1, acc: 11 } },
  { name: "Dolarový", f: { bg: 5, skin: 4, eyes: 3, mouth: 6, acc: 0 } },
  { name: "Laser oči", f: { bg: 4, skin: 1, eyes: 6, mouth: 7, acc: 0 } },
  { name: "Král trhu", f: { bg: 0, skin: 0, eyes: 2, mouth: 0, acc: 4 } },
  { name: "Analytik", f: { bg: 6, skin: 1, eyes: 0, mouth: 4, acc: 2 } },
  { name: "Trader", f: { bg: 3, skin: 7, eyes: 8, mouth: 3, acc: 5 } },
  { name: "Hodlér", f: { bg: 2, skin: 5, eyes: 5, mouth: 0, acc: 8 } },
  { name: "Párty", f: { bg: 7, skin: 4, eyes: 9, mouth: 2, acc: 9 } },
  { name: "Gentleman", f: { bg: 1, skin: 2, eyes: 0, mouth: 0, acc: 10 } },
];

export const randomFace = () => ({
  bg: Math.floor(Math.random() * BGS.length), skin: Math.floor(Math.random() * SKINS.length),
  eyes: Math.floor(Math.random() * EYES.length), mouth: Math.floor(Math.random() * MOUTHS.length),
  acc: Math.floor(Math.random() * ACCS.length),
});

let uid = 0;
function Eyes({ kind }) {
  const L = 24, R = 40, Y = 30;
  switch (kind) {
    case "happy": return <g stroke="#1b1230" strokeWidth="2.4" fill="none" strokeLinecap="round"><path d={`M${L - 4} ${Y + 1} q4 -5 8 0`} /><path d={`M${R - 4} ${Y + 1} q4 -5 8 0`} /></g>;
    case "wink": return <g><circle cx={L} cy={Y} r="2.8" fill="#1b1230" /><path d={`M${R - 4} ${Y} h8`} stroke="#1b1230" strokeWidth="2.4" strokeLinecap="round" /></g>;
    case "dollar": return <g fill="#0a7d3b" fontWeight="900" fontSize="12" textAnchor="middle" fontFamily="Arial"><text x={L} y={Y + 4}>$</text><text x={R} y={Y + 4}>$</text></g>;
    case "star": return <g fill="#f5a524">{[L, R].map((x) => <path key={x} d={`M${x} ${Y - 5} l1.6 3.4 3.7 .4 -2.8 2.5 .8 3.7 -3.3 -1.9 -3.3 1.9 .8 -3.7 -2.8 -2.5 3.7 -.4z`} />)}</g>;
    case "sleepy": return <g stroke="#1b1230" strokeWidth="2.4" fill="none" strokeLinecap="round"><path d={`M${L - 4} ${Y} q4 4 8 0`} /><path d={`M${R - 4} ${Y} q4 4 8 0`} /></g>;
    case "laser": return <g><circle cx={L} cy={Y} r="3.4" fill="#ff2d3d" /><circle cx={R} cy={Y} r="3.4" fill="#ff2d3d" /><path d={`M${L} ${Y} L2 ${Y + 14} M${R} ${Y} L62 ${Y + 14}`} stroke="#ff2d3d" strokeWidth="2" opacity=".8" /></g>;
    case "cool": return <g fill="#1b1230"><rect x={L - 5} y={Y - 2} width="10" height="3" rx="1.5" /><rect x={R - 5} y={Y - 2} width="10" height="3" rx="1.5" /></g>;
    case "big": return <g>{[L, R].map((x) => <g key={x}><circle cx={x} cy={Y} r="5" fill="#fff" stroke="#1b1230" strokeWidth="1.2" /><circle cx={x + 1} cy={Y + 1} r="2.6" fill="#1b1230" /></g>)}</g>;
    case "crazy": return <g><circle cx={L} cy={Y} r="5" fill="#fff" stroke="#1b1230" strokeWidth="1.2" /><circle cx={L - 1.5} cy={Y - 1.5} r="2" fill="#1b1230" /><circle cx={R} cy={Y} r="3.4" fill="#fff" stroke="#1b1230" strokeWidth="1.2" /><circle cx={R + 1} cy={Y + 1} r="1.6" fill="#1b1230" /></g>;
    default: return <g fill="#1b1230"><circle cx={L} cy={Y} r="2.8" /><circle cx={R} cy={Y} r="2.8" /></g>;
  }
}
function Mouth({ kind }) {
  const s = { stroke: "#1b1230", strokeWidth: 2.4, fill: "none", strokeLinecap: "round" };
  switch (kind) {
    case "grin": return <path d="M22 40 q10 10 20 0 z" fill="#1b1230" />;
    case "o": return <ellipse cx="32" cy="43" rx="3.6" ry="4.4" fill="#1b1230" />;
    case "tongue": return <g><path d="M24 40 q8 7 16 0" {...s} /><path d="M30 43 q2 6 5 0" fill="#ff5c8a" /></g>;
    case "smirk": return <path d="M25 42 q8 3 14 -3" {...s} />;
    case "flat": return <path d="M25 42 h14" {...s} />;
    case "money": return <g><path d="M24 40 q8 6 16 0" {...s} /><circle cx="46" cy="45" r="5" fill="#f2a600" /><text x="46" y="48.5" fontSize="8" fontWeight="900" textAnchor="middle" fill="#5a3b00" fontFamily="Arial">$</text></g>;
    case "teeth": return <g><rect x="23" y="38" width="18" height="8" rx="3" fill="#fff" stroke="#1b1230" strokeWidth="1.6" /><path d="M29 38 v8 M35 38 v8" stroke="#1b1230" strokeWidth="1.2" /></g>;
    default: return <path d="M24 40 q8 7 16 0" {...s} />;
  }
}
function Acc({ kind, skin }) {
  switch (kind) {
    case "shades": return <g><rect x="16" y="25" width="14" height="9" rx="3" fill="#111" /><rect x="34" y="25" width="14" height="9" rx="3" fill="#111" /><path d="M30 28 h4" stroke="#111" strokeWidth="2" /><path d="M18 27 l4 0" stroke="#fff" strokeWidth="1.2" opacity=".6" /></g>;
    case "monocle": return <g><circle cx="40" cy="30" r="6.5" fill="none" stroke="#d4a017" strokeWidth="2" /><path d="M46 32 q4 8 0 16" stroke="#d4a017" strokeWidth="1.2" fill="none" /></g>;
    case "tophat": return <g><rect x="18" y="13" width="28" height="3" rx="1.5" fill="#111" /><rect x="22" y="0" width="20" height="14" rx="2" fill="#111" /><rect x="22" y="10" width="20" height="3" fill="#c0392b" /></g>;
    case "crown": return <path d="M18 16 l4 -12 6 8 4 -10 4 10 6 -8 4 12 z" fill="#f5c542" stroke="#b8860b" strokeWidth="1" />;
    case "headphones": return <g fill="none" stroke="#222" strokeWidth="3.5"><path d="M12 34 q0 -24 20 -24 q20 0 20 24" /><rect x="7" y="30" width="8" height="12" rx="3" fill="#ff5c6c" stroke="none" /><rect x="49" y="30" width="8" height="12" rx="3" fill="#ff5c6c" stroke="none" /></g>;
    case "bull": return <g fill="#f3e6c8" stroke="#8d6e3f" strokeWidth="1"><path d="M14 18 q-10 -6 -8 -16 q4 10 14 10 z" /><path d="M50 18 q10 -6 8 -16 q-4 10 -14 10 z" /></g>;
    case "bear": return <g><circle cx="15" cy="14" r="7" fill={skin} stroke="#1b1230" strokeWidth="1" /><circle cx="15" cy="14" r="3.5" fill="#8d5524" /><circle cx="49" cy="14" r="7" fill={skin} stroke="#1b1230" strokeWidth="1" /><circle cx="49" cy="14" r="3.5" fill="#8d5524" /></g>;
    case "cap": return <g><path d="M14 20 q18 -18 36 0 z" fill="#2563eb" /><path d="M32 18 h22 q0 4 -6 4 h-16 z" fill="#1d4ed8" /><circle cx="32" cy="8" r="2" fill="#1d4ed8" /></g>;
    case "party": return <g><path d="M24 18 l8 -18 8 18 z" fill="#e24d8b" /><path d="M27 12 l10 -2 M26 16 l12 -2" stroke="#ffe066" strokeWidth="2" /><circle cx="32" cy="0.5" r="3" fill="#ffe066" /></g>;
    case "mustache": return <path d="M20 38 q6 -6 12 -1 q6 -5 12 1 q-6 3 -12 0 q-6 3 -12 0 z" fill="#4a2c16" />;
    case "rocket": return <g transform="translate(46 2) rotate(35)"><path d="M0 0 q5 6 5 16 h-10 q0 -10 5 -16z" fill="#e5e7eb" stroke="#64748b" strokeWidth="1" /><circle cx="0" cy="8" r="2" fill="#38bdf8" /><path d="M-5 16 l-3 5 3 -1z M5 16 l3 5 -3 -1z" fill="#ef4444" /><path d="M-2 16 q2 7 4 0z" fill="#f59e0b" /></g>;
    default: return null;
  }
}

export default function FaceAvatar({ face, size = 40 }) {
  const f = { bg: 0, skin: 0, eyes: 0, mouth: 0, acc: 0, ...(face || {}) };
  const [c1, c2] = BGS[f.bg % BGS.length];
  const skin = SKINS[f.skin % SKINS.length];
  const id = `fg${++uid}`;
  const acc = ACCS[f.acc % ACCS.length];
  return (
    <svg className="avatar face" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c1} /><stop offset="1" stopColor={c2} /></linearGradient></defs>
      <circle cx="32" cy="32" r="32" fill={`url(#${id})`} />
      {(acc === "bear") && <Acc kind={acc} skin={skin} />}
      <circle cx="32" cy="35" r="20" fill={skin} stroke="rgba(0,0,0,.25)" strokeWidth="1" />
      <circle cx="19" cy="40" r="3" fill="#ff7a90" opacity=".35" /><circle cx="45" cy="40" r="3" fill="#ff7a90" opacity=".35" />
      <Eyes kind={EYES[f.eyes % EYES.length]} />
      <Mouth kind={MOUTHS[f.mouth % MOUTHS.length]} />
      {acc !== "bear" && <Acc kind={acc} skin={skin} />}
    </svg>
  );
}
