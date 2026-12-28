// Grade it or sell it raw, for one card in an imported list. PSA only, because the
// list shows PSA prices. Same maths as a single check (adviseOn).

import { adviseOn, type GradeOdds } from "./tcgGrading/advice.ts";
import { suggestPsaTier } from "./tcgGrading/gradingFees.ts";
import type { GradeBucket } from "./tcgGrading/listings.ts";

export type ImportVerdict = { label: "Grade" | "Maybe grade" | "Break even" | "Sell raw" | "Not enough data"; amount: number | null };

/** Within this much either way (in the list's currency) it isn't worth calling. */
const EVEN = 10;
/** PSA's dearest tier we know the price of, for cards likely to sell above every cap. */
const TOP_FEE_USD = 79.99;

export function importVerdict(buckets: GradeBucket[], raw: number | null, odds: GradeOdds, sellFeePct: number, psaCost: number | null, perUsd: number): ImportVerdict {
  const at = (grade: number) => buckets.find((b) => b.company === "PSA" && b.grade === grade)?.median ?? raw ?? 0;
  if (!raw || !buckets.some((b) => b.company === "PSA")) return { label: "Not enough data", amount: null };
  const expected = ([10, 9, 8, 7] as const).reduce((sum, grade) => sum + (odds[grade] / 100) * at(grade), 0);
  const fee = psaCost ?? (suggestPsaTier(expected / perUsd)?.feeUsd ?? TOP_FEE_USD) * perUsd;
  const { amount, tone } = adviseOn(buckets.filter((b) => b.company === "PSA"), { rawCost: raw, sellFeePct, gradingCost: { PSA: fee }, gradeOdds: odds }).headline;
  if (amount == null) return { label: "Not enough data", amount: null };
  if (Math.abs(amount) < EVEN) return { label: "Break even", amount };
  return { label: amount < 0 ? "Sell raw" : tone === "thin" ? "Maybe grade" : "Grade", amount };
}
