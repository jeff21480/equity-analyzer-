// Logo proposal A – "E" built from rising bars with a green growth dot.
export default function Logo({ size = 46 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo-svg">
      <defs>
        <linearGradient id="ea-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6b2bff" />
          <stop offset="1" stopColor="#2aa8ff" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#ea-g)" />
      <rect x="16" y="15" width="6" height="34" rx="3" fill="#fff" />
      <rect x="16" y="15" width="22" height="6" rx="3" fill="#fff" />
      <rect x="16" y="29" width="30" height="6" rx="3" fill="#fff" />
      <rect x="16" y="43" width="36" height="6" rx="3" fill="#fff" />
      <circle cx="49" cy="18" r="3.5" fill="#4dffb4" />
    </svg>
  );
}
