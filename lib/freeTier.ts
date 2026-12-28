// The free tier: any account without a beta code gets a few card checks a
// week, once an admin switches it on at /admin. A check is one card version in
// one market that needs a new paid search. Cards already priced for anyone in
// the last few days, and the person's own repeats, cost nothing.
//
// Free accounts share a fixed part of the site's day, so they can never use up
// the searches beta testers rely on.

import { dailyLimit, DailyLimitError } from "./dailyLimit.ts";
import { FREE_CHECKS } from "./freeLimits.ts";
import { PRICE_DAYS } from "./priceAge.ts";
import { readJson, updateJson } from "./store.ts";

/** New PSA population lookups a free account can make in a week (cached ones are free). */
export const FREE_POPULATION = 10;
/** New PSA population lookups all free accounts share in a day. */
export const FREE_POPULATION_SHARE = 40;

const DAY = 86_400_000;
const SETTING = "settings/free-tier.json";

type Usage = { checks: Array<{ card: string; at: string }>; population: string[] };
type Share = { checks: number; population: number };

export async function freeTierOn(): Promise<boolean> {
  // Off unless we know it's on.
  return (await readJson<{ on?: boolean }>(SETTING).catch(() => null))?.on === true;
}

export async function setFreeTier(on: boolean): Promise<void> {
  await updateJson<{ on: boolean; at: string }>(SETTING, () => ({ on, at: new Date().toISOString() }));
}

/** Cards a day all free accounts can price between them: half the site's day (each card is 2 searches). */
export function freeShare(siteLimit = dailyLimit()): number {
  return Math.max(1, Math.floor(siteLimit / 4));
}

/** The latest Monday 00:00 UK time, summer time included. */
export function weekStart(now = new Date()): Date {
  const part = (date: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", ...options }).format(date);
  const [d, m, y] = part(now, { day: "2-digit", month: "2-digit", year: "numeric" }).split("/").map(Number);
  const sinceMonday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  const monday = new Date(Date.UTC(y, m - 1, d - sinceMonday));
  // Midnight UTC reads as 01:00 in London during summer time.
  const ahead = Number(part(monday, { hour: "2-digit", hourCycle: "h23" }));
  return new Date(monday.getTime() - ahead * 3_600_000);
}

const usageKey = (userId: string) => `usage/free/user-${userId.replace(/[^\w-]/g, "")}.json`;
const shareKey = (now: Date) => `usage/${now.toISOString().slice(0, 10)}/free.json`;

function recent(saved: Usage | null, now: Date): Usage {
  const keep = now.getTime() - 8 * DAY;
  return {
    checks: (saved?.checks ?? []).filter((c) => Date.parse(c.at) > keep),
    population: (saved?.population ?? []).filter((at) => Date.parse(at) > keep),
  };
}

const usedIn = (usage: Usage, since: Date) => usage.checks.filter((c) => Date.parse(c.at) >= since.getTime()).length;

export async function freeChecksLeft(userId: string, now = new Date()): Promise<number> {
  return Math.max(0, FREE_CHECKS - usedIn(recent(await readJson<Usage>(usageKey(userId)), now), weekStart(now)));
}

export async function readShare(now = new Date()): Promise<Share> {
  return (await readJson<Share>(shareKey(now))) ?? { checks: 0, population: 0 };
}

async function takeShare(kind: keyof Share, limit: number, now: Date): Promise<boolean> {
  let ok = false;
  await updateJson<Share>(shareKey(now), (saved) => {
    const share = saved ?? { checks: 0, population: 0 };
    ok = share[kind] < limit;
    return ok ? { ...share, [kind]: share[kind] + 1 } : null;
  });
  return ok;
}

/** What a paid search asks before it spends anything, and what it hands back if it fails. */
export type Charge = { take(): Promise<void>; giveBack(): Promise<void> };

export const SITE_FULL = "Today's free searches are all used up across the site. This didn't use one of your checks. Try again tomorrow.";

/** One check for one card. A card this account already paid a check for in the last few days is free. */
export function freeCheck(userId: string, card: string, now = new Date(), share = freeShare()): Charge {
  const at = now.toISOString();
  let taken = false;
  const undo = async () => {
    taken = false;
    await updateJson<Usage>(usageKey(userId), (saved) => {
      const usage = recent(saved, now);
      return { ...usage, checks: usage.checks.filter((c) => !(c.card === card && c.at === at)) };
    });
  };
  return {
    async take() {
      let outcome: "repeat" | "none left" | "taken" = "taken";
      await updateJson<Usage>(usageKey(userId), (saved) => {
        const usage = recent(saved, now);
        const repeat = usage.checks.some((c) => c.card === card && now.getTime() - Date.parse(c.at) < PRICE_DAYS * DAY);
        outcome = repeat ? "repeat" : usedIn(usage, weekStart(now)) >= FREE_CHECKS ? "none left" : "taken";
        return outcome === "taken" ? { ...usage, checks: [...usage.checks, { card, at }] } : null;
      });
      if ((outcome as string) === "none left") {
        throw new DailyLimitError(`You've used your ${FREE_CHECKS} free checks this week. You get ${FREE_CHECKS} more on Monday. Cards under Your checks are still free to open.`);
      }
      taken = (outcome as string) === "taken";
      if (!(await takeShare("checks", share, now))) {
        if (taken) await undo();
        throw new DailyLimitError(SITE_FULL);
      }
    },
    async giveBack() {
      if (taken) await undo();
      await updateJson<Share>(shareKey(now), (saved) => (saved && saved.checks > 0 ? { ...saved, checks: saved.checks - 1 } : null));
    },
  };
}

/** Called before a new PSA population lookup for a free account; throws when there are none left. */
export async function takeFreePopulation(userId: string, now = new Date()): Promise<void> {
  let ok = false;
  await updateJson<Usage>(usageKey(userId), (saved) => {
    const usage = recent(saved, now);
    ok = usage.population.filter((at) => Date.parse(at) >= weekStart(now).getTime()).length < FREE_POPULATION;
    return ok ? { ...usage, population: [...usage.population, now.toISOString()] } : null;
  });
  if (!ok) throw new DailyLimitError(`Free accounts can look up PSA's gem rate for ${FREE_POPULATION} new cards a week. You get more on Monday. You can still set the chances yourself.`);
  if (!(await takeShare("population", FREE_POPULATION_SHARE, now))) {
    throw new DailyLimitError("Today's free PSA gem rate lookups are all used up across the site. Try again tomorrow, or set the chances yourself.");
  }
}
