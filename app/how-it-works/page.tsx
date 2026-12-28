import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import SiteFooter from "@/components/legal/SiteFooter";
import { SITE_NAME } from "@/lib/legal";

export const metadata = {
  title: `How we work it out · ${SITE_NAME}`,
  description: "Where Slabrador's prices and odds come from, which sales we leave out, and the exact sum behind every answer.",
};

// Every rule on this page mirrors the code in lib/tcgGrading (listings.ts,
// price.ts, advice.ts). If those change, change this page too.

function Step({ n, title, short, children, more }: {
  n: number; title: string; short: React.ReactNode; children: React.ReactNode; more?: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl border-2 border-[var(--ink)] bg-[var(--surface)] p-5 sm:p-6">
      <h2 className="flex items-center gap-2.5 text-xl font-extrabold">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-[var(--ink)] bg-[var(--sun)] text-sm text-[var(--sun-fg)]">{n}</span>
        {title}
      </h2>
      <p className="mt-3 rounded-2xl border-l-4 border-[var(--sun)] bg-[var(--bg)] px-4 py-2.5 text-base font-bold leading-snug">{short}</p>
      <div className="legal mt-3 space-y-3 text-[15px] leading-relaxed">{children}</div>
      {more && (
        <details className="group mt-3">
          <summary className="cursor-pointer text-sm font-bold text-[var(--muted)] underline">More detail</summary>
          <div className="legal mt-2 space-y-3 text-sm leading-relaxed text-[var(--muted)]">{more}</div>
        </details>
      )}
    </section>
  );
}

function Good({ children }: { children: React.ReactNode }) {
  return <strong style={{ color: "var(--good)" }}>{children}</strong>;
}
function Bad({ children }: { children: React.ReactNode }) {
  return <strong style={{ color: "var(--bad)" }}>{children}</strong>;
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
        <p className="mt-2 text-lg">
          Every answer is one sum: <strong>what each grade really sells for</strong>, <strong>how likely each grade is</strong>, and <strong>what grading costs</strong>.
        </p>

        <div className="mt-6 space-y-4">
          <Step n={1} title="Real sold prices, per grade" short={<>We use <Good>real sold prices</Good> for your exact card, one price per grade.</>}
            more={<ul>
              <li>Sales come from eBay sold listings through CompSniper (an eBay sold-data service): eBay.com in US dollars or eBay.co.uk in pounds.</li>
              <li>If a grade has fewer than 3 sales in 90 days, we add older ones from eBay&apos;s sold history and mark them &ldquo;older sale&rdquo;.</li>
              <li>eBay.co.uk&apos;s sold history arrives in US dollars. We convert it back at that day&apos;s rate and mark it &ldquo;converted&rdquo; (can be about 1% out).</li>
              <li>Alt (alt.xyz) records sales from eBay, Goldin, PWCC/Fanatics, Heritage and more. We only use an Alt card when its sales match the eBay sales our own checks accepted. A sale on both is counted once. Sales Alt flags as relisted, unpaid or listing-price-only are left out.</li>
              <li>The <strong>median</strong> (middle sale) is used, so one silly sale can&apos;t drag the price.</li>
            </ul>}>
            <ul>
              <li><strong>Last 90 days</strong>, up to 12 months if sales are thin.</li>
              <li><strong>Up to 3 days old:</strong> we look up a card&apos;s sales again after 3 days. Each result says when its prices are from.</li>
              <li>Each grade on its own: PSA 10, CGC 9.5, BGS 9 and so on.</li>
              <li><strong>US prices also use Alt</strong>, which adds auction houses. Marked &ldquo;via Alt&rdquo;.</li>
              <li><strong>Every sale has a link</strong>, so you can check it.</li>
            </ul>
          </Step>

          <Step n={2} title="Sales we leave out" short={<>A wrong sale is worse than no sale. <Bad>Anything doubtful is left out</Bad>, and we show you why.</>}
            more={<ul>
              <li><strong>Wrong version</strong> means the title lacks the card number, or names another set, rarity, variant or language.</li>
              <li><strong>Best Offers:</strong> eBay hides the price paid. On eBay.com we check back for a few days and count the sale once the real price shows. Recent eBay.co.uk Best Offers stay out until they reach the sold history.</li>
              <li><strong>Same slab sold twice:</strong> when the certificate number matches, only the latest sale counts.</li>
              <li><strong>Far-off prices:</strong> with 4+ sales at a grade, anything over 3× or under a third of the middle price is left out.</li>
              <li><strong>Pricier version, unnamed (One Piece):</strong> a sale at 50× the ungraded price or more, which fits a rarer version of the same card, is left out even if it&rsquo;s the only one.</li>
              <li>Also left out: no link, no sold price, or several cards in one listing.</li>
            </ul>}>
            <ul>
              <li><strong>Wrong card or version</strong>, or a different language.</li>
              <li><strong>Unclear grade</strong> or company.</li>
              <li><strong>Hidden Best Offer prices</strong>, until we find the real price.</li>
              <li><strong>Prices far from the rest</strong> (often fakes, damage or lots).</li>
            </ul>
            <p>Every left-out sale is listed under &ldquo;excluded&rdquo; with its reason.</p>
          </Step>

          <Step n={3} title="What it's worth ungraded" short={<>Your <strong>raw value</strong> comes from near-mint ungraded sales, or TCGplayer if those look wrong.</>}
            more={<ul>
              <li>We drop anything that says played, damaged, creased or &ldquo;read description&rdquo;, or ships from China or Hong Kong (high fake risk).</li>
              <li>We only use eBay&apos;s raw price with 3+ sales that look believable: close to TCGplayer&apos;s market price and below a 10&apos;s price. Otherwise TCGplayer&apos;s price is used (in pounds for the UK).</li>
            </ul>}>
            <ul>
              <li>You can always <strong>type your own</strong> raw value.</li>
            </ul>
          </Step>

          <Step n={4} title="Your chances of each grade" short={<>We <Bad>can&apos;t see your card</Bad>, so <strong>you</strong> set the chances of a 10, 9, 8 or lower.</>}
            more={<p>PSA&apos;s gem rate is the share of every graded copy at each grade. People mostly send their best copies, so an average copy usually does worse. With no chances set, we tell you the lowest grade that still makes money instead, e.g. &ldquo;Grade with PSA only if it can get a 10&rdquo;.</p>}>
            <ul>
              <li><strong>A preset:</strong> Pack fresh, Looks clean or Played.</li>
              <li><strong>PSA&apos;s gem rate</strong> for that card.</li>
              <li><strong>Your own numbers</strong> (must add up to 100%).</li>
            </ul>
          </Step>

          <Step n={5} title="The sum" short={<>Profit at each grade, weighted by your chances, gives the <Good>expected profit</Good>.</>}
            more={<p>The selling fee starts at 13% (roughly eBay plus payment fees) and you can change it. Grading cost is what you enter, ideally with postage and insurance. For PSA you can fill it in with one tap.</p>}>
            <p className="rounded-2xl bg-[var(--bg)] px-4 py-3 font-bold">
              profit = sold price after fees − raw value − grading cost
            </p>
            <p>Expected profit is what you&apos;d make <strong>on average per card</strong> if you graded many copies like yours.</p>
          </Step>

          <Step n={6} title="Worked example" short={<>Made-up numbers, just to show the sum.</>}>
            <p>Raw value {gbp(RAW)}, fees {FEES}%, PSA grading {gbp(GRADING)}:</p>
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
            <p>So the call is <Good>&ldquo;Grade it with PSA&rdquo;</Good>. But <Bad>only the 10 makes money</Bad>: if a 10 is unlikely, lower its chance and watch the answer change.</p>
          </Step>

          <Step n={7} title="Which company, and how sure we are" short={<>We lead with the company that <Good>pays best</Good> and has enough sales behind it.</>}
            more={<p>If a company has no sales at a grade you gave a chance to, we don&apos;t skip it (that would hide bad outcomes). We use the same grade from another company, or the raw value, and say so.</p>}>
            <ul>
              <li>A grade with <strong>fewer than 3 sales</strong> is marked thin.</li>
              <li>If the answer rests on thin grades, it says <strong style={{ color: "var(--thin)" }}>&ldquo;Probably&rdquo;</strong> in amber, not green.</li>
            </ul>
          </Step>

          <Step n={8} title="What we don't know" short={<>Sold prices show the <strong>recent past</strong>. <Bad>Only a grading company can decide the grade.</Bad></>}>
            <ul>
              <li>Your card&apos;s real condition.</li>
              <li>Future prices. Grading takes weeks or months, and prices can move.</li>
              <li>Sales outside eBay, except the auction houses Alt records (US prices only).</li>
            </ul>
            <p>That&apos;s why every answer shows its sales and links: <strong>check our working before you spend money</strong>.</p>
          </Step>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
