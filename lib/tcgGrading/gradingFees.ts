// What grading costs and how long it takes, per company.
//
// Grading prices and queues change often, and third-party guides disagree, so
// every figure carries where it came from and when. Only PSA's figures come
// from PSA's own announcements and are offered as a one-tap fill; CGC and BGS
// are shown as reported ranges with a link to their official price pages.
//
// Update this file when prices move. Last checked: 28 Nov 2026.

import type { Company } from "./listings.ts";

export const FEES_CHECKED = "28 Nov 2026";

export type PsaTier = {
  name: string;
  feeUsd: number;
  /** Highest declared (post-grading) value this tier accepts. */
  maxDeclaredUsd: number;
  /** Estimated turnaround, business days. */
  turnaround: [number, number];
};

// PSA US service levels open on 28 Nov 2026. Sources:
// - Value $39.99, $500 cap, 90–100 business days, reopened 29 Oct 2026; Value
//   Bulk and other Value variants still paused:
//   https://www.psacard.com/articles/articleview/15779/psa-reopens-value-service-level
// - Standard $59.99 ($1,000 cap) and Priority $79.99 ($1,500 cap), turnaround
//   cut to 70–80 and 50–60 business days on 28 Oct 2026 (same PSA article;
//   prices as reported by several 2026 guides).
// Tiers above $1,500 declared value are left out: their current caps could
// not be confirmed, so the tool sends people to PSA's page instead of guessing.
export const PSA_TIERS: PsaTier[] = [
  { name: "Value", feeUsd: 39.99, maxDeclaredUsd: 500, turnaround: [90, 100] },
  { name: "Standard", feeUsd: 59.99, maxDeclaredUsd: 1000, turnaround: [70, 80] },
  { name: "Priority", feeUsd: 79.99, maxDeclaredUsd: 1500, turnaround: [50, 60] },
];

export const PSA_PRICES_URL = "https://www.psacard.com/services/tradingcardgrading";

/** The cheapest PSA tier whose declared-value cap covers the expected sale price, or null above $1,500. */
export function suggestPsaTier(expectedSaleUsd: number): PsaTier | null {
  if (!Number.isFinite(expectedSaleUsd) || expectedSaleUsd <= 0) return null;
  return PSA_TIERS.find((tier) => expectedSaleUsd <= tier.maxDeclaredUsd) ?? null;
}

export type GraderGuide = {
  /** Entry-level fee range per card as reported, USD. */
  entryFeeUsd: [number, number];
  /** Entry-level turnaround range as reported, business/working days. */
  turnaround: [number, number];
  pricesUrl: string;
  note: string;
};

// Reported ranges for the cheapest tiers, Nov 2026 third-party guides. They
// disagree with each other, which is why these are ranges and never pre-filled:
// https://pregradecards.com/blog/cgc-grading-cost-2026
// https://pregradecards.com/blog/card-grading-turnaround-times-2026-data
// https://hoodcar.com/card-grading-prices
export const GRADER_GUIDES: Partial<Record<Company, GraderGuide>> = {
  CGC: { entryFeeUsd: [15, 25], turnaround: [65, 150], pricesUrl: "https://www.cgccards.com/submit/", note: "bulk tiers need a minimum number of cards" },
  BGS: { entryFeeUsd: [20, 35], turnaround: [30, 100], pricesUrl: "https://www.beckett.com/grading", note: "subgrades cost extra" },
};

/** Typical wait for the cheapest sensible tier, e.g. "70–80 business days". */
export function waitText(company: Company, expectedSaleUsd: number | null): string | null {
  if (company === "PSA") {
    const tier = expectedSaleUsd ? suggestPsaTier(expectedSaleUsd) : PSA_TIERS[0];
    return tier ? `${tier.turnaround[0]}–${tier.turnaround[1]} business days at PSA ${tier.name}` : null;
  }
  const guide = GRADER_GUIDES[company];
  return guide ? `roughly ${guide.turnaround[0]}–${guide.turnaround[1]} working days at ${company}'s cheapest tiers` : null;
}
