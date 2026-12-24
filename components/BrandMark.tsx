// The app logo: a graded slab holding a Labrador, with a small "10" price-tag burst.
// Colours follow the theme tokens, so it works in light and dark mode.
const BURST =
  "0.00,-13.00 2.94,-9.04 7.64,-10.52 7.69,-5.58 12.36,-4.02 9.50,0.00 12.36,4.02 7.69,5.58 7.64,10.52 2.94,9.04 0.00,13.00 -2.94,9.04 -7.64,10.52 -7.69,5.58 -12.36,4.02 -9.50,0.00 -12.36,-4.02 -7.69,-5.58 -7.64,-10.52 -2.94,-9.04";

export default function BrandMark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <rect x="14" y="9" width="36" height="52" rx="7" fill="var(--ink)" />
      <rect x="10" y="6" width="36" height="52" rx="7" fill="var(--action)" stroke="var(--fg)" strokeWidth="3" />
      <rect x="15" y="11" width="26" height="9" rx="2.5" fill="#ffd23f" stroke="var(--fg)" strokeWidth="2.5" />
      <path d="M18.5 30 C14.5 29.5 13.5 35 14.5 42 C15 45.5 18.5 45.5 19.5 42 Z" fill="#c98a2b" stroke="var(--fg)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M37.5 30 C41.5 29.5 42.5 35 41.5 42 C41 45.5 37.5 45.5 36.5 42 Z" fill="#c98a2b" stroke="var(--fg)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M28 25.5 C34.5 25.5 38 29 38 35 C38 38 37 40 36.5 43 C36 49.5 33 52.5 28 52.5 C23 52.5 20 49.5 19.5 43 C19 40 18 38 18 35 C18 29 21.5 25.5 28 25.5 Z" fill="#ffd98a" stroke="var(--fg)" strokeWidth="2" />
      <ellipse cx="28" cy="45.5" rx="6" ry="5" fill="#fff4e6" />
      <circle cx="23.5" cy="36.5" r="1.7" fill="#1d1b3a" />
      <circle cx="32.5" cy="36.5" r="1.7" fill="#1d1b3a" />
      <path d="M24.8 41.5 h6.4 c0 2.6 -2 4 -3.2 4 s-3.2 -1.4 -3.2 -4 Z" fill="#1d1b3a" />
      <path d="M28 45 v2 M25 47.5 c1 1.3 2.4 1.3 3 -0.2 c0.6 1.5 2 1.5 3 0.2" fill="none" stroke="#1d1b3a" strokeWidth="1.5" strokeLinecap="round" />
      <g transform="translate(45 13) rotate(14) scale(0.8)">
        <polygon points={BURST} fill="#ffd23f" stroke="var(--fg)" strokeWidth="2.5" strokeLinejoin="round" />
        <text x="0" y="3.6" textAnchor="middle" fontWeight="800" fontSize="10" fill="#5b3fd9" style={{ fontFamily: "var(--font-display)" }}>
          10
        </text>
      </g>
    </svg>
  );
}
