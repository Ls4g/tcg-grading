import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/legal";

// Shown under the app: the disclaimer in one line, plus the legal links.
export default function SiteFooter() {
  const mail = CONTACT_EMAIL.includes("@") ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Slab or Not: problem report")}` : null;
  return (
    <footer className="mx-auto w-full max-w-4xl px-4 pb-10 text-xs text-[var(--muted)]">
      <p>
        Not financial advice. Prices come from past eBay sales and can be wrong or out of date; you decide what to do with your cards.
        Not affiliated with PSA, CGC, Beckett, eBay, The Pokémon Company, Nintendo or Bandai.
      </p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-bold">
        <Link href="/how-it-works" className="underline">How it works</Link>
        <Link href="/terms" className="underline">Terms</Link>
        <Link href="/privacy" className="underline">Privacy</Link>
        {mail && <a href={mail} className="underline">Report a problem</a>}
      </p>
    </footer>
  );
}
