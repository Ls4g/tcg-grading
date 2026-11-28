// A cap on NEW sold-price lookups per day (UTC), shared by everyone using the
// app, so one evening can't use up the month's data allowance. Lookups served
// from the 12-hour cache don't count. Set DAILY_LOOKUP_LIMIT to change it.

import { readJson, writeJson } from "./store.ts";

// Each new card uses 2 searches (graded + ungraded), so 30 = about 15 cards.
export const DEFAULT_DAILY_LIMIT = 30;

export function dailyLimit(env: Record<string, string | undefined> = process.env) {
  const value = Number(env.DAILY_LOOKUP_LIMIT);
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_DAILY_LIMIT;
}

export class DailyLimitError extends Error {}

function todayKey(now: Date) {
  return `usage/${now.toISOString().slice(0, 10)}.json`;
}

/**
 * Reserves `count` lookups for today, or throws DailyLimitError when that
 * would go over the cap. Not atomic across simultaneous requests; at this
 * scale an occasional one-over is acceptable, and the provider's own monthly
 * allowance is the hard stop.
 */
export async function claimDailyLookups(count: number, now = new Date(), limit = dailyLimit()): Promise<{ used: number; limit: number }> {
  const key = todayKey(now);
  const used = (await readJson<{ count?: number }>(key))?.count ?? 0;
  if (used + count > limit) {
    const left = Math.max(0, limit - used);
    throw new DailyLimitError(
      `Today's limit of ${limit} new searches is ${left ? `nearly used up (${left} left, this needs ${count}; each new card uses 2)` : "used up"}. Cards looked up in the last 12 hours still work, and the limit resets at midnight UTC.`,
    );
  }
  await writeJson(key, { count: used + count });
  return { used: used + count, limit };
}
