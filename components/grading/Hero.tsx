// Home-page hero, shown before a card is picked. The drawing is our own
// (a raw card turning into a slab), so no card artwork is needed.
export default function Hero() {
  return (
    <section className="mb-5 grid items-center gap-6 sm:grid-cols-[1.25fr_1fr]">
      <div>
        <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl sm:leading-[1.05]">
          Is your pull worth{" "}
          <span className="mt-1 inline-block whitespace-nowrap rounded-2xl border-2 border-[var(--ink)] bg-[var(--sun)] px-2 text-[var(--sun-fg)] shadow-[4px_4px_0_var(--ink)]">a slab?</span>
        </h1>
        <p className="mt-3 max-w-md text-sm text-[var(--muted)] sm:mt-4 sm:text-lg">
          No guessing from a photo. We show what your exact card has sold for at every PSA, CGC and BGS grade, your chances of each, and the sums after fees.
        </p>
        <ul className="mt-3 flex flex-wrap gap-1.5 text-xs font-bold sm:mt-4 sm:gap-2 sm:text-sm">
          {["eBay sold prices", "PSA · CGC · BGS", "Prices in £ or $", "Pokémon & One Piece"].map((item) => (
            <li key={item} className="rounded-full border-2 border-[var(--ink)] bg-[var(--surface)] px-2.5 py-0.5 sm:px-3 sm:py-1">{item}</li>
          ))}
        </ul>
      </div>
      <HeroArt />
    </section>
  );
}

function HeroArt() {
  return (
    <svg viewBox="0 0 340 250" className="mx-auto hidden w-full max-w-[340px] sm:block" aria-hidden="true">
      {/* Raw card, tilted left */}
      <g transform="translate(70 130) rotate(-10)">
        <rect x="-52" y="-74" width="104" height="148" rx="10" fill="var(--ink)" transform="translate(6 6)" />
        <rect x="-52" y="-74" width="104" height="148" rx="10" fill="var(--surface)" stroke="var(--fg)" strokeWidth="3" />
        <rect x="-42" y="-62" width="84" height="62" rx="6" fill="var(--action)" opacity="0.18" />
        <rect x="-42" y="10" width="60" height="7" rx="3.5" fill="var(--fg)" opacity="0.25" />
        <rect x="-42" y="24" width="76" height="7" rx="3.5" fill="var(--fg)" opacity="0.18" />
        <rect x="-42" y="38" width="48" height="7" rx="3.5" fill="var(--fg)" opacity="0.18" />
        <text x="0" y="-18" textAnchor="middle" fontSize="44" fontWeight="800" fill="var(--action)" style={{ fontFamily: "var(--font-display)" }}>?</text>
      </g>

      {/* Arrow */}
      <path d="M132 130 h40" stroke="var(--fg)" strokeWidth="5" strokeLinecap="round" />
      <path d="M164 116 l14 14 -14 14" fill="none" stroke="var(--fg)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />

      {/* Slab, tilted right, with the price-tag burst */}
      <g transform="translate(245 132) rotate(7)">
        <rect x="-56" y="-92" width="112" height="184" rx="14" fill="var(--ink)" transform="translate(7 7)" />
        <rect x="-56" y="-92" width="112" height="184" rx="14" fill="var(--action)" stroke="var(--fg)" strokeWidth="3" />
        <rect x="-44" y="-80" width="88" height="26" rx="6" fill="#ffd23f" stroke="var(--fg)" strokeWidth="2.5" />
        <text x="0" y="-62" textAnchor="middle" fontSize="13" fontWeight="800" fill="#1d1b3a" style={{ fontFamily: "var(--font-display)" }}>GEM MINT</text>
        <rect x="-42" y="-44" width="84" height="124" rx="7" fill="#fff" opacity="0.16" />
        <path d="M-20 16 l14 14 l28 -30" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        <g transform="translate(44 -86) rotate(14)">
          <polygon
            points="0,-21 4.7,-14.6 12.4,-17 12.4,-9 20,-6.5 15.4,0 20,6.5 12.4,9 12.4,17 4.7,14.6 0,21 -4.7,14.6 -12.4,17 -12.4,9 -20,6.5 -15.4,0 -20,-6.5 -12.4,-9 -12.4,-17 -4.7,-14.6"
            fill="#ffd23f" stroke="var(--fg)" strokeWidth="2.5" strokeLinejoin="round"
          />
          <text x="0" y="5" textAnchor="middle" fontSize="13" fontWeight="800" fill="#5b3fd9" style={{ fontFamily: "var(--font-display)" }}>10</text>
        </g>
      </g>
    </svg>
  );
}
