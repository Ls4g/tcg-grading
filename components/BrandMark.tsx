// The app logo: a graded slab with a tick and a small "10" price-tag burst.
// Colours follow the theme tokens, so it works in light and dark mode.
const BURST =
  "0.00,-13.00 2.94,-9.04 7.64,-10.52 7.69,-5.58 12.36,-4.02 9.50,0.00 12.36,4.02 7.69,5.58 7.64,10.52 2.94,9.04 0.00,13.00 -2.94,9.04 -7.64,10.52 -7.69,5.58 -12.36,4.02 -9.50,0.00 -12.36,-4.02 -7.69,-5.58 -7.64,-10.52 -2.94,-9.04";

export default function BrandMark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <rect x="14" y="9" width="36" height="52" rx="7" fill="var(--ink)" />
      <rect x="10" y="6" width="36" height="52" rx="7" fill="var(--action)" stroke="var(--fg)" strokeWidth="3" />
      <rect x="15" y="11" width="26" height="9" rx="2.5" fill="#ffd23f" stroke="var(--fg)" strokeWidth="2.5" />
      <path d="M19 38l6.5 6.5L38 31" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <g transform="translate(45 13) rotate(14) scale(0.8)">
        <polygon points={BURST} fill="#ffd23f" stroke="var(--fg)" strokeWidth="2.5" strokeLinejoin="round" />
        <text x="0" y="3.6" textAnchor="middle" fontWeight="800" fontSize="10" fill="#5b3fd9" style={{ fontFamily: "var(--font-display)" }}>
          10
        </text>
      </g>
    </svg>
  );
}
