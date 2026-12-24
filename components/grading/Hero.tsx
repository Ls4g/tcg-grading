import Dog from "@/components/brand/Dog";

const POINTS = ["Every sale linked", "PSA, CGC and BGS", "Pokémon and One Piece"];

/** A grade written like a slab's label, stuck on behind the dog. */
function Label({ text, className }: { text: string; className: string }) {
  return <span className={`font-display absolute rounded-lg border-2 border-[#1d1b3a] bg-white px-2.5 py-1 text-sm font-extrabold text-[#1d1b3a] shadow-[3px_3px_0_#1d1b3a] ${className}`}>{text}</span>;
}

// Home-page hero, shown before a card is picked. It sits on the coloured band
// (.hero-band) and the dog sits on the search box below, so no bottom margin.
export default function Hero() {
  return (
    <section className="grid grid-cols-[1fr_auto] items-end gap-x-3 sm:grid-cols-[1fr_300px] lg:grid-cols-[1fr_380px] sm:gap-x-8">
      <div className="col-span-2 sm:col-span-1 sm:pb-12">
        <h1 className="font-display text-[3.25rem] font-extrabold leading-[1.02] tracking-tight sm:text-7xl lg:text-8xl">
          <span className="inline-block -rotate-2 whitespace-nowrap rounded-2xl border-[3px] border-[#1d1b3a] bg-[var(--sun)] px-3 pb-1 text-[var(--sun-fg)] shadow-[5px_5px_0_#1d1b3a]">Slab it</span>
          <span className="mt-1 block sm:mt-2">or sell it?</span>
        </h1>
        <p className="mt-3 max-w-md text-base font-medium text-white/90 sm:mt-6 sm:text-xl">
          No photo guessing. Just what your card actually sells for at every grade, and whether grading pays after fees.
        </p>
        <Points className="mt-6 hidden sm:block" />
      </div>
      <Points className="self-center py-3 sm:hidden" />
      <div className="relative w-[124px] sm:w-full">
        <div aria-hidden="true" className="hidden sm:block">
          <span className="absolute left-0 top-6 h-56 w-40 lg:h-72 lg:w-52 -rotate-12 rounded-2xl bg-white/10" />
          <span className="absolute right-4 top-2 h-56 w-40 lg:h-72 lg:w-52 rotate-12 rounded-2xl bg-white/10" />
          <Label text="PSA 10" className="-left-4 top-20 -rotate-6" />
          <Label text="CGC 9.5" className="right-0 top-4 rotate-6" />
          <Label text="BGS 9" className="right-0 top-40 rotate-3 lg:top-48" />
        </div>
        <Dog pose="grade" className="relative mx-auto -mb-[1.7%] block w-full sm:w-[270px] lg:w-[330px]" />
      </div>
    </section>
  );
}

function Points({ className }: { className: string }) {
  return (
    <ul className={`space-y-1.5 text-sm font-bold sm:text-base ${className}`}>
      {POINTS.map((point) => (
        <li key={point} className="flex items-start gap-2">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className="mt-px shrink-0 sm:mt-1"><path d="M3 9.5l4 4 8-9" fill="none" stroke="var(--sun)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {point}
        </li>
      ))}
    </ul>
  );
}
