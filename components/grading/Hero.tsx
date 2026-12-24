import Dog from "@/components/brand/Dog";

// Home-page hero, shown before a card is picked.
export default function Hero() {
  return (
    <section className="mb-5 grid items-center gap-6 sm:grid-cols-[1.25fr_1fr]">
      <div>
        <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl sm:leading-[1.05]">
          Should you{" "}
          <span className="mt-1 inline-block whitespace-nowrap rounded-2xl border-2 border-[var(--ink)] bg-[var(--sun)] px-2 text-[var(--sun-fg)] shadow-[4px_4px_0_var(--ink)]">slab it?</span>
        </h1>
        <Dog pose="grade" className="float-right ml-3 mt-3 w-[104px] sm:hidden" />
        <p className="mt-3 max-w-md text-sm text-[var(--muted)] sm:mt-4 sm:text-lg">
          No guessing from a photo. We show what your exact card has sold for at every PSA, CGC and BGS grade, your chances of each, and the sums after fees.
        </p>
        <ul className="clear-both flex pt-3 flex-wrap gap-1.5 text-xs font-bold sm:mt-4 sm:gap-2 sm:text-sm">
          {["eBay sold prices", "PSA · CGC · BGS", "Prices in £ or $", "Pokémon & One Piece"].map((item) => (
            <li key={item} className="rounded-full border-2 border-[var(--ink)] bg-[var(--surface)] px-2.5 py-0.5 sm:px-3 sm:py-1">{item}</li>
          ))}
        </ul>
      </div>
      <Dog pose="grade" className="mx-auto hidden w-full max-w-[280px] sm:block" />
    </section>
  );
}
