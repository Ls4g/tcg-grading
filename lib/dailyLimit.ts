// Caps on NEW sold-price lookups per day (UTC), so one evening can't use up the
// month's data allowance. Lookups served from the 3-day cache don't count. Set
// DAILY_LOOKUP_LIMIT to change it. Each account's own allowance is in account.ts.

import { readJson, writeJson } from "./store.ts";

// Each new card counts as 2 searches (graded + ungraded), so 26 = 13 cards.
// Alt and 12-month history requests aren't counted here, and a card can cost up
// to 5 CompSniper requests in all: 13 x 5 x 30 days stays inside the 2,000 a
// month plan. A 10-card binder check needs 20.
export const DEFAULT_DAILY_LIMIT = 26;

function limitFrom(value: string | undefined, fallback: number) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function dailyLimit(env: Record<string, string | undefined> = process.env) {
  return limitFrom(env.DAILY_LOOKUP_LIMIT, DEFAULT_DAILY_LIMIT);
}

export class DailyLimitError extends Error {}

function day(now: Date) {
  return now.toISOString().slice(0, 10);
}

const RESET = "Cards looked up in the last 3 days still work, and the limit resets at midnight UTC.";

const siteKeyFor = (now: Date) => `usage/${day(now)}.json`;

/** New lookups made today, by everyone. */
export async function dailyUsed(now = new Date()): Promise<number> {
  return (await readJson<{ count?: number }>(siteKeyFor(now)))?.count ?? 0;
}

/**
 * Reserves `count` lookups for today, or throws DailyLimitError when that
 * would go over the site's cap. Not atomic across simultaneous requests; at
 * this scale an occasional one-over is acceptable, and the provider's own
 * monthly allowance is the hard stop.
 */
export async function claimDailyLookups(count: number, now = new Date(), limit = dailyLimit()): Promise<{ used: number; limit: number }> {
  const used = await dailyUsed(now);
  if (used + count > limit) {
    const left = Math.max(0, limit - used);
    throw new DailyLimitError(
      `Today's limit of ${limit} new searches is ${left ? `nearly used up (${left} left, this needs ${count}; each new card uses 2)` : "used up"}. ${RESET}`,
    );
  }
  await writeJson(siteKeyFor(now), { count: used + count });
  return { used: used + count, limit };
}
