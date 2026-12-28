// What each plan gives, and how an account's remaining checks are worded. No
// server imports: the browser uses these too.

export const FREE_CHECKS = 5;
/** Saved checks a free account sees. The rest stay saved, for when it upgrades. */
export const FREE_HISTORY = 10;
/** Cards an account can star. Paid plans, packs and testers only. */
export const FAVOURITE_MAX = 50;

export type PlanId = "pro" | "grader";
export const PLANS: Record<PlanId, { name: string; checks: number }> = {
  pro: { name: "Pro", checks: 150 },
  grader: { name: "Grader", checks: 500 },
};
export const PACK = { name: "Submission pack", checks: 50, months: 12 };

/** What an account has left. Testers have no allowance at all (null wherever this is used). */
export type Allowance = {
  /** Can use the paid tools: binder check and list import. */
  paid: boolean;
  /** Free checks left this week; null when the free tier is off or a plan replaces it. */
  free: number | null;
  plan: { id: PlanId; left: number; resets: string; endsBefore: boolean } | null;
  /** Checks left across every pack still in date, and the first of those dates. */
  pack: { left: number; expires: string } | null;
};

export const checksLeft = (a: Allowance) => (a.free ?? 0) + (a.plan?.left ?? 0) + (a.pack?.left ?? 0);

const count = (n: number, what: string) => `${n} ${what}check${n === 1 ? "" : "s"}`;
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });

/** "3 free checks left this week", "120 Pro checks + 40 pack checks left". */
export function leftText(a: Allowance): string {
  if (!a.plan && !a.pack) return a.free == null ? "No checks left" : `${count(a.free ?? 0, "free ")} left this week`;
  const parts = [
    a.plan && count(a.plan.left, `${PLANS[a.plan.id].name} `),
    a.free != null && count(a.free, "free "),
    a.pack && count(a.pack.left, "pack "),
  ].filter(Boolean);
  return `${parts.join(" + ")} left`;
}

/** When more checks arrive, or the ones here run out. */
export function resetText(a: Allowance): string {
  return [
    a.plan && (a.plan.endsBefore ? `${PLANS[a.plan.id].name} ends on ${shortDate(a.plan.resets)}.` : `${PLANS[a.plan.id].name} resets to ${PLANS[a.plan.id].checks} on ${shortDate(a.plan.resets)}.`),
    a.free != null && `Free checks reset to ${FREE_CHECKS} on Monday.`,
    a.pack && a.pack.left > 0 && `Use pack checks by ${shortDate(a.pack.expires)}.`,
  ].filter(Boolean).join(" ");
}
