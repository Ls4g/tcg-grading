import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import SiteFooter from "@/components/legal/SiteFooter";
import { SITE_NAME } from "@/lib/legal";

export const metadata = {
  title: `How we work it out · ${SITE_NAME}`,
  description: "Where Slab or Not's prices and odds come from, which sales we leave out, and the exact sum behind every answer.",
};

// Every rule on this page mirrors the code in lib/tcgGrading (listings.ts,
// price.ts, advice.ts). If those change, change this page too.

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border-2 border-[var(--ink)] bg-[var(--surface)] p-5 sm:p-6">
      <h2 className="flex items-center gap-2.5 text-xl font-extrabold">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-[var(--ink)] bg-[var(--sun)] text-sm text-[var(--sun-fg)]">{n}</span>
        {title}
      </h2>
      <div className="legal mt-3 space-y-3 text-[15px] leading-relaxed">{children}</div>
    </section>
  );
}

const EXAMPLE = [
  { grade: "PSA 10", odds: 30, sale: 400 },
  { grade: "PSA 9", odds: 45, sale: 150 },
  { grade: "PSA 8", odds: 20, sale: 90 },
  { grade: "PSA 7 or lower", odds: 5, sale: 70 },
];
const RAW = 100;
const FEES = 13;
const GRADING = 40;
const profit = (sale: number) => Math.round((sale * (1 - FEES / 100) - RAW - GRADING) * 100) / 100;
const gbp = (v: number) => `${v < 0 ? "−" : ""}£${Math.abs(v).toFixed(2)}`;

export default function HowItWorksPage() {
  const expected = Math.round(EXAMPLE.reduce((sum, row) => sum + (profit(row.sale) * row.odds) / 100, 0) * 100) / 100;
  return (
    <>
      <main className="mx-auto w-full max-w-2xl px-4 py-8">
        <div className="flex items-center gap-2.5">
          <BrandMark size={34} />
          <Link href="/" className="text-sm font-bold underline">← Back to the app</Link>
        </div>
        <h1 className="font-display mt-4 text-4xl font-extrabold tracking-tight">How we work it out</h1>
        <p className="mt-2 text-[var(--muted)]">
          Every answer comes from one sum: what each grade of your card really sells for, how likely each grade is, and what it costs to get there. Here is each part, with nothing hidden.
        </p>

        <div className="mt-6 space-y-4">
          <Step n={1} title="Real sold prices, per grade">
            <ul>
              <li>We search eBay sold listings for your exact card (through CompSniper, an eBay sold-data service), on eBay.com in US dollars or eBay.co.uk in pounds.</li>
              <li>Every sale is sorted by grading company and grade: PSA 10, CGC 9.5, BGS 9 and so on. Each grade is kept separate.</li>
              <li>We use sales from the <strong>last 90 days</strong>. If a grade has fewer than 3 recent sales, we add older sales from eBay&apos;s sold history (up to 12 months back) and mark them &ldquo;older sale&rdquo;. We don&apos;t go further back: prices from years ago would mislead you.</li>
              <li>On eBay.co.uk, the sold history comes to us in US dollars. We change it back to pounds at the exchange rate on the day of the sale and mark it &ldquo;converted&rdquo;. It can be about 1% out.</li>
              <li><strong>US prices also use Alt</strong> (alt.xyz), which keeps a record of every sale of a card version: eBay, Goldin, PWCC/Fanatics, Heritage and more, with the grade recorded as data. We only use an Alt card when we can confirm it&apos;s your version, usually because its sales are the same eBay sales our own checks matched. A sale seen on both eBay and Alt is counted once. Alt sales are marked &ldquo;via Alt&rdquo;, and sales Alt flags as relisted, unpaid or listing-price-only are left out.</li>
              <li>The price for each grade is the <strong>median</strong>, the middle sale. One silly sale can&apos;t drag it up or down the way an average can.</li>
              <li>Every sale has a link to the original listing, so you can check it.</li>
            </ul>
          </Step>

          <Step n={2} title="Sales we leave out, and why">
            <p>A wrong sale is worse than no sale, so we throw out anything we can&apos;t place with confidence. Each one is listed under &ldquo;excluded&rdquo; with the reason:</p>
            <ul>
              <li><strong>Wrong card or version:</strong> the title doesn&apos;t show the card&apos;s number, names a different set, rarity or variant, or is a different language.</li>
              <li><strong>Unclear grade:</strong> no readable company and grade, or more than one company named.</li>
              <li><strong>Accepted Best Offers:</strong> eBay hides the price actually paid, so we can&apos;t use the listed price. On eBay.com we check back for the real price for a few days, and count the sale once it&apos;s found. Older sales from the sold history already show the price paid. Recent eBay.co.uk Best Offers stay out until they reach the sold history.</li>
              <li><strong>The same slab sold twice:</strong> when the certificate number matches, only the latest sale counts.</li>
              <li><strong>Prices far from the rest:</strong> with 4 or more sales at a grade, anything over 3× or under a third of the middle price is left out. These are usually a different version hidden in the title, damage, or a lot.</li>
              <li>Listings with no link, no sold price, or several card options in one listing.</li>
            </ul>
          </Step>

          <Step n={3} title="What your card is worth ungraded">
            <ul>
              <li>We search eBay sold listings for ungraded copies too, and keep only near-mint ones. We drop anything that says played, damaged, creased, &ldquo;read description&rdquo;, or ships from China or Hong Kong (high fake risk).</li>
              <li>We only use that price when there are 3 or more sales and it looks believable: close to TCGplayer&apos;s market price and below a 10&apos;s price.</li>
              <li>If not, we use TCGplayer&apos;s price instead (converted to pounds for the UK). You can always type your own.</li>
            </ul>
          </Step>

          <Step n={4} title="Your chances of each grade">
            <p>We can&apos;t see your card, so we never pretend to grade it. You choose your chances of a 10, 9, 8 and 7-or-lower in one of three ways:</p>
            <ul>
              <li><strong>A condition preset:</strong> Pack fresh, Looks clean or Played.</li>
              <li><strong>PSA&apos;s gem rate:</strong> the share of every copy PSA has graded at each grade (PSA population data). Keep in mind people mostly send their best copies, so real odds for an average copy are often lower.</li>
              <li><strong>Your own numbers.</strong> They must add up to 100%.</li>
            </ul>
            <p>If you don&apos;t set any chances, we can&apos;t give an expected profit. Instead we tell you the lowest grade at which grading still makes money, e.g. &ldquo;Grade with PSA only if it can get a 10&rdquo;.</p>
          </Step>

          <Step n={5} title="The sum">
            <p>For each grade, profit is what the slab sells for after selling fees, minus what you&apos;d get selling it raw, minus the grading cost:</p>
            <p className="rounded-2xl bg-[var(--bg)] px-4 py-3 font-bold">
              profit at a grade = (sold price × (1 − selling fees)) − raw value − grading cost
            </p>
            <p>Then each grade&apos;s profit is weighted by your chance of getting it and added up. That gives the <strong>expected profit</strong>: what you&apos;d make on average per card if you graded many copies like yours.</p>
            <p>The selling fee starts at 13% (roughly eBay plus payment fees) and you can change it. Grading cost is what you enter, ideally including postage and insurance. For PSA you can fill it in with one tap from their current prices.</p>
          </Step>

          <Step n={6} title="Worked example">
            <p>Made-up numbers to show the sum, not real prices. Raw value {gbp(RAW)}, fees {FEES}%, PSA grading {gbp(GRADING)}:</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm tabular-nums">
                <thead>
                  <tr className="border-b-2 border-[var(--line)]">
                    <th className="py-2 pr-3">Grade</th>
                    <th className="py-2 pr-3">Chance</th>
                    <th className="py-2 pr-3">Sells for</th>
                    <th className="py-2">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {EXAMPLE.map((row) => (
                    <tr key={row.grade} className="border-b border-[var(--line)]">
                      <td className="py-2 pr-3">{row.grade}</td>
                      <td className="py-2 pr-3">{row.odds}%</td>
                      <td className="py-2 pr-3">{gbp(row.sale)}</td>
                      <td className="py-2 font-bold" style={{ color: profit(row.sale) >= 0 ? "var(--good)" : "var(--bad)" }}>{gbp(profit(row.sale))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Expected profit = 30% × {gbp(profit(400))} + 45% × {gbp(profit(150))} + 20% × {gbp(profit(90))} + 5% × {gbp(profit(70))} = <strong>{gbp(expected)}</strong> per card.
            </p>
            <p>So the call is &ldquo;Grade it with PSA&rdquo;. But notice only the 10 makes money: if you think a 10 is unlikely, lower your chance of a 10 and watch the answer change.</p>
          </Step>

          <Step n={7} title="Picking the company, and when we're less sure">
            <ul>
              <li>We do the sum for every grading company with sales (mostly PSA, CGC and BGS) and lead with the company that pays best <strong>and</strong> has enough of its own sales behind it.</li>
              <li>If a company has no sales at a grade you gave a chance to, we don&apos;t skip that grade (that would hide bad outcomes). We use the same grade from another company, or assume it sells for the raw value, and tell you we did.</li>
              <li>A grade with fewer than 3 sales is marked as thin. If most of the answer rests on thin grades or stand-ins, the call says &ldquo;Probably&rdquo; and shows in amber, not green.</li>
            </ul>
          </Step>

          <Step n={8} title="What we don't know">
            <ul>
              <li>Your card&apos;s actual condition. Only a grading company can decide the grade.</li>
              <li>Future prices. Sold prices tell you the recent past.</li>
              <li>The wait. Grading can take weeks or months, and prices can move while you wait.</li>
              <li>Other auction sites. Right now we only use eBay sales.</li>
            </ul>
            <p>That&apos;s why every answer shows its sales, its counts and its links: so you can check our working before you spend money.</p>
          </Step>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
