// Caps on NEW sold-price lookups per day (UTC), so one evening can't use up the
// month's data allowance: one cap for the whole site, and one per account so a
// single person can't use the site's whole day. Lookups served from the 12-hour
// cache don't count. Set DAILY_LOOKUP_LIMIT / USER_DAILY_LOOKUP_LIMIT to change them.

import { readJson, writeJson } from "./store.ts";

// Each new card counts as 2 searches (graded + ungraded), so 26 = 13 cards.
// Alt and 12-month history requests aren't counted here, and a card can cost up
// to 5 CompSniper requests in all: 13 x 5 x 30 days stays inside the 2,000 a
// month plan. A 10-card binder check needs 20.
export const DEFAULT_DAILY_LIMIT = 26;
// 10 = about 5 new cards per person per day.
export const DEFAULT_USER_DAILY_LIMIT = 10;

function limitFrom(value: string | undefined, fallback: number) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function dailyLimit(env: Record<string, string | undefined> = process.env) {
  return limitFrom(env.DAILY_LOOKUP_LIMIT, DEFAULT_DAILY_LIMIT);
}

export function userDailyLimit(env: Record<string, string | undefined> = process.env) {
  return limitFrom(env.USER_DAILY_LOOKUP_LIMIT, DEFAULT_USER_DAILY_LIMIT);
}

export class DailyLimitError extends Error {}

function day(now: Date) {
  return now.toISOString().slice(0, 10);
}

const RESET = "Cards looked up in the last 12 hours still work, and the limit resets at midnight UTC.";

/**
 * Reserves `count` lookups for today, or throws DailyLimitError when that
 * would go over the site's cap or (with userId) this person's cap. Not atomic
 * across simultaneous requests; at this scale an occasional one-over is
 * acceptable, and the provider's own monthly allowance is the hard stop.
 */
export async function claimDailyLookups(
  count: number, now = new Date(), limit = dailyLimit(), userId: string | null = null, userLimit = userDailyLimit(),
): Promise<{ used: number; limit: number; userUsed: number | null; userLimit: number | null }> {
  const siteKey = `usage/${day(now)}.json`;
  const userKey = userId ? `usage/${day(now)}/user-${userId.replace(/[^\w-]/g, "")}.json` : null;
  const used = (await readJson<{ count?: number }>(siteKey))?.count ?? 0;
  const userUsed = userKey ? (await readJson<{ count?: number }>(userKey))?.count ?? 0 : 0;
  if (userKey && userUsed + count > userLimit) {
    const left = Math.max(0, userLimit - userUsed);
    throw new DailyLimitError(
      `Your daily limit of ${userLimit} new searches is ${left ? `nearly used up (${left} left, this needs ${count}; each new card uses 2)` : "used up"}. ${RESET}`,
    );
  }
  if (used + count > limit) {
    const left = Math.max(0, limit - used);
    throw new DailyLimitError(
      `Today's limit of ${limit} new searches is ${left ? `nearly used up (${left} left, this needs ${count}; each new card uses 2)` : "used up"}. ${RESET}`,
    );
  }
  await writeJson(siteKey, { count: used + count });
  if (userKey) await writeJson(userKey, { count: userUsed + count });
  return { used: used + count, limit, userUsed: userKey ? userUsed + count : null, userLimit: userKey ? userLimit : null };
}
