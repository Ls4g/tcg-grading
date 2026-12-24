import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import Dog from "@/components/brand/Dog";
import { Headline, Label, Points } from "@/components/grading/Hero";
import SiteFooter from "@/components/legal/SiteFooter";

// Page frame for the sign-in, sign-up and beta-code screens: the home page's
// purple and headline, with the dog sitting on whichever box is shown.
export default function AuthShell({ intro, children }: { intro: string; children: React.ReactNode }) {
  return (
    <div className="band-page flex min-h-screen flex-col">
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
        <header className="mb-7 flex items-center gap-2.5 [--action:#8f79f2] sm:mb-10">
          <BrandMark size={38} />
          <p className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">Slabrador</p>
          <Link href="/how-it-works" className="ml-auto rounded-full border-2 border-[var(--ink)] bg-[var(--surface)] px-3 py-1 text-xs font-extrabold text-[var(--fg)] sm:text-sm">How it works</Link>
        </header>
        <div className="mx-auto grid max-w-md gap-x-12 lg:max-w-none lg:grid-cols-[1fr_400px]">
          <div className="lg:pt-24">
            <Headline className="text-[3.25rem] sm:text-7xl lg:text-8xl" />
            <p className="mt-3 max-w-md text-base font-medium text-white/90 sm:mt-6 sm:text-xl">{intro}</p>
            <Points className="mt-6 hidden lg:block" />
          </div>
          <div>
            <div className="flex items-end justify-between gap-3 lg:justify-center">
              <Points className="self-center py-3 lg:hidden" />
              <div className="relative mr-3 w-[118px] shrink-0 lg:mr-0 lg:w-[170px]">
                <div aria-hidden="true" className="hidden lg:block">
                  <Label text="PSA 10" className="-left-24 top-10 -rotate-6 whitespace-nowrap" />
                  <Label text="CGC 9.5" className="-right-24 top-4 rotate-6 whitespace-nowrap" />
                  <Label text="BGS 9" className="-right-20 top-24 rotate-3 whitespace-nowrap" />
                </div>
                <Dog pose="grade" className="relative -mb-[1.7%] block w-full" />
              </div>
            </div>
            <div className="relative">{children}</div>
          </div>
        </div>
      </main>
      <div className="mt-10 [--muted:#e3ddfa]"><SiteFooter /></div>
    </div>
  );
}

/** Holds the box's place while Clerk loads, so the dog has something to sit on. */
export function BoxLoading() {
  return <div className="chunky flex h-[420px] w-full items-center justify-center rounded-3xl bg-[var(--surface)] text-sm font-bold text-[var(--muted)]">Loading…</div>;
}
