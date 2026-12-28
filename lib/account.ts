// What an account may still check. One document per account holds its monthly
// plan, its packs and its recent checks, so counting is a single safe write.
//
// A check is one card version in one market that needs a new paid search.
// Cards already priced for anyone in the last few days cost nothing, and
// neither does an account's own repeat. Checks are taken from the monthly plan
// first, then this week's free ones (accounts without a plan), then packs,
// the one that runs out soonest first.
//
// Nothing here takes money: setPlan and addPack are called from /admin now,
// and from the payment webhook later.

import { dailyLimit, DailyLimitError, dailyUsed } from "./dailyLimit.ts";
import { freeShare, freeTierOn, giveBackShare, readShare, takeShare, weekStart } from "./freeTier.ts";
import { FREE_CHECKS, PACK, PLANS, shortDate, type Allowance, type PlanId } from "./plans.ts";
import { PRICE_DAYS } from "./priceAge.ts";
import { readJson, updateJson } from "./store.ts";

const DAY = 86_400_000;
/** New PSA population lookups in a week (cached ones are free). */
export const FREE_POPULATION = 10;
export const PAID_POPULATION = 200;
/** New PSA population lookups all free accounts share in a day. */
export const FREE_POPULATION_SHARE = 40;

export type Plan = { id: PlanId; /** Checks reset every month from here. */ start: string; paidUntil: string };
export type Pack = { id: string; checks: number; used: number; boughtAt: string; expiresAt: string };
type Check = { card: string; at: string; /** "plan", "free" or a pack's id. */ from: string };
export type Account = { plan: Plan | null; packs: Pack[]; checks: Check[]; population: string[] };

const accountKey = (userId: string) => `accounts/user-${userId.replace(/[^\w-]/g, "")}.json`;

/** The saved account, without checks too old to matter. A month can be 31 days. */
function tidy(saved: Account | null, now: Date): Account {
  const recent = (at: string) => Date.parse(at) > now.getTime() - 40 * DAY;
  return {
    plan: saved?.plan ?? null, packs: saved?.packs ?? [],
    checks: (saved?.checks ?? []).filter((c) => recent(c.at)), population: (saved?.population ?? []).filter(recent),
  };
}

export async function readAccount(userId: string, now = new Date()): Promise<Account> {
  return tidy(await readJson<Account>(accountKey(userId)), now);
}

/** The same day n months on; the last day of the month when there is no such day. */
export function addMonths(from: Date, n: number): Date {
  const date = new Date(from);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + n);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(from.getUTCDate(), last));
  return date;
}

/** The plan month that now falls in. Counted from the start each time, so a plan begun on the 31st keeps its day. */
export function planMonth(start: string, now: Date): { from: Date; to: Date } {
  const first = new Date(start);
  let n = Math.max(0, (now.getUTCFullYear() - first.getUTCFullYear()) * 12 + now.getUTCMonth() - first.getUTCMonth());
  if (n > 0 && addMonths(first, n) > now) n -= 1;
  return { from: addMonths(first, n), to: addMonths(first, n + 1) };
}

const activePlan = (account: Account, now: Date) => (account.plan && Date.parse(account.plan.paidUntil) > now.getTime() ? account.plan : null);
const packsLeft = (account: Account, now: Date) => account.packs
  .filter((p) => p.used < p.checks && Date.parse(p.expiresAt) > now.getTime())
  .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
const isRepeat = (account: Account, card: string, now: Date) => account.checks.some((c) => c.card === card && now.getTime() - Date.parse(c.at) < PRICE_DAYS * DAY);
const since = (account: Account, from: string, start: Date) => account.checks.filter((c) => c.from === from && Date.parse(c.at) >= start.getTime()).length;

/**
 * True while a plan is running or a pack has checks left, and for a few days
 * after a pack's last check, so a list that used it up can still be finished
 * with and looked at.
 */
export function isPaid(account: Account, now = new Date()): boolean {
  if (activePlan(account, now) || packsLeft(account, now).length) return true;
  const packs = new Set(account.packs.map((p) => p.id));
  return account.checks.some((c) => packs.has(c.from) && now.getTime() - Date.parse(c.at) < PRICE_DAYS * DAY);
}

export function allowanceOf(account: Account, freeOn: boolean, now = new Date()): Allowance {
  const plan = activePlan(account, now), packs = packsLeft(account, now), paid = isPaid(account, now);
  const month = plan && planMonth(plan.start, now);
  const ends = plan && month && Date.parse(plan.paidUntil) <= month.to.getTime();
  return {
    paid,
    free: freeOn && !plan ? Math.max(0, FREE_CHECKS - since(account, "free", weekStart(now))) : null,
    plan: plan && month ? { id: plan.id, left: Math.max(0, PLANS[plan.id].checks - since(account, "plan", month.from)), resets: ends ? plan.paidUntil : month.to.toISOString(), endsBefore: Boolean(ends) } : null,
    pack: packs.length ? { left: packs.reduce((n, p) => n + p.checks - p.used, 0), expires: packs[0].expiresAt } : null,
  };
}

export async function readAllowance(userId: string, now = new Date()): Promise<Allowance> {
  const [account, on] = await Promise.all([readAccount(userId, now), freeTierOn()]);
  return allowanceOf(account, on, now);
}

/** What a paid search asks before it spends anything, and what it hands back if it fails. */
export type Charge = {
  /** keywords: the searches about to be paid for. capped: the site's daily limit applies. */
  take(keywords: string[]): Promise<{ capped: boolean }>;
  giveBack(): Promise<void>;
};

export const SITE_FULL = "Today's free searches are all used up across the site. This didn't use one of your checks. Try again tomorrow.";

function noneLeft(a: Allowance, need: number): string {
  const left = (a.free ?? 0) + (a.plan?.left ?? 0) + (a.pack?.left ?? 0);
  const more = a.plan ? (a.plan.endsBefore ? "" : ` You get ${PLANS[a.plan.id].checks} more on ${shortDate(a.plan.resets)}.`) : a.free != null ? ` You get ${FREE_CHECKS} more free checks on Monday.` : "";
  if (left > 0) return `This needs ${need} checks and you have ${left} left.${more} Nothing was used.`;
  const what = a.plan ? `all ${PLANS[a.plan.id].checks} ${PLANS[a.plan.id].name} checks this month` : a.paid ? "all your pack checks" : a.free != null ? `your ${FREE_CHECKS} free checks this week` : "all your checks";
  return `You've used ${what}.${more} Cards under Your checks are still free to open.`;
}

/** Charges an account for the cards whose searches have to be paid for. cards maps each search keyword to its card. */
export function chargeAccount(userId: string, cards: Record<string, string>, now = new Date(), siteLimit = dailyLimit()): Charge {
  const at = now.toISOString();
  let taken: Check[] = [], shared = 0;

  async function undo() {
    const back = taken, share = shared;
    taken = []; shared = 0;
    if (back.length) {
      await updateJson<Account>(accountKey(userId), (saved) => {
        const account = tidy(saved, now);
        const mine = (c: Check) => back.some((b) => b.card === c.card && b.at === c.at);
        return {
          ...account, checks: account.checks.filter((c) => !mine(c)),
          packs: account.packs.map((p) => ({ ...p, used: Math.max(0, p.used - back.filter((b) => b.from === p.id).length) })),
        };
      });
    }
    if (share) await giveBackShare("checks", share, now);
  }

  return {
    async take(keywords) {
      const wanted = [...new Set(keywords.map((k) => cards[k]).filter(Boolean))];
      const freeOn = await freeTierOn();
      // Room for free checks today: what free accounts share, and what the site has left (2 searches a card).
      const room = freeOn ? Math.max(0, Math.min(freeShare(siteLimit) - (await readShare(now)).checks, Math.floor((siteLimit - (await dailyUsed(now))) / 2))) : 0;

      for (const allowFree of [true, false]) {
        let refused: string | null = null, paid = false, repeats = 0;
        await updateJson<Account>(accountKey(userId), (saved) => {
          const account = tidy(saved, now);
          const allowance = allowanceOf(account, freeOn, now);
          paid = allowance.paid; refused = null;
          const need = wanted.filter((card) => !isRepeat(account, card, now));
          repeats = wanted.length - need.length;
          const freeLeft = allowance.free ?? 0, freeNow = allowFree ? Math.min(freeLeft, room) : 0;
          const packs = packsLeft(account, now);
          const sources = [
            ...Array<string>(allowance.plan?.left ?? 0).fill("plan"),
            ...Array<string>(freeNow).fill("free"),
            ...packs.flatMap((p) => Array<string>(p.checks - p.used).fill(p.id)),
          ];
          if (need.length > sources.length) {
            // Enough free checks of their own, but the site has none to give today.
            refused = need.length <= sources.length - freeNow + freeLeft ? SITE_FULL : noneLeft(allowance, need.length);
            taken = [];
            return null;
          }
          taken = need.map((card, i) => ({ card, at, from: sources[i] }));
          if (!taken.length) return null;
          return {
            ...account, checks: [...account.checks, ...taken],
            packs: account.packs.map((p) => ({ ...p, used: p.used + taken.filter((t) => t.from === p.id).length })),
          };
        });
        if (refused) throw new DailyLimitError(refused);
        const free = taken.filter((t) => t.from === "free").length + (paid ? 0 : repeats);
        if (!free) return { capped: false };
        if (await takeShare("checks", free, freeShare(siteLimit), now)) {
          shared = free;
          // With a paid check in the mix the site's limit doesn't apply; room was made for the free ones above.
          return { capped: free === wanted.length };
        }
        // Someone else took the last free places a moment ago: use a pack instead, if there is one.
        await undo();
        if (!paid) break;
      }
      throw new DailyLimitError(SITE_FULL);
    },
    giveBack: undo,
  };
}

/** Called before a new PSA population lookup; throws when there are none left. */
export async function takePopulation(userId: string, now = new Date()): Promise<void> {
  let ok = false, paid = false;
  await updateJson<Account>(accountKey(userId), (saved) => {
    const account = tidy(saved, now);
    paid = isPaid(account, now);
    ok = account.population.filter((at) => Date.parse(at) >= weekStart(now).getTime()).length < (paid ? PAID_POPULATION : FREE_POPULATION);
    return ok ? { ...account, population: [...account.population, now.toISOString()] } : null;
  });
  if (!ok) throw new DailyLimitError(`You can look up PSA's gem rate for ${paid ? PAID_POPULATION : FREE_POPULATION} new cards a week. You get more on Monday. You can still set the chances yourself.`);
  if (!paid && !(await takeShare("population", 1, FREE_POPULATION_SHARE, now))) {
    throw new DailyLimitError("Today's free PSA gem rate lookups are all used up across the site. Try again tomorrow, or set the chances yourself.");
  }
}

/** Starts a plan, or changes or extends a running one (its month, and what's been used, carry on). */
export async function setPlan(userId: string, id: PlanId, paidUntil: Date, now = new Date()): Promise<void> {
  await updateJson<Account>(accountKey(userId), (saved) => {
    const account = tidy(saved, now);
    return { ...account, plan: { id, start: activePlan(account, now)?.start ?? now.toISOString(), paidUntil: paidUntil.toISOString() } };
  });
}

export async function endPlan(userId: string, now = new Date()): Promise<void> {
  await updateJson<Account>(accountKey(userId), (saved) => ({ ...tidy(saved, now), plan: null }));
}

/** Adds a pack. The same id twice adds one pack, so a repeated payment message is harmless. */
export async function addPack(userId: string, id: string, now = new Date()): Promise<void> {
  await updateJson<Account>(accountKey(userId), (saved) => {
    const account = tidy(saved, now);
    if (account.packs.some((p) => p.id === id)) return null;
    return { ...account, packs: [...account.packs, { id, checks: PACK.checks, used: 0, boughtAt: now.toISOString(), expiresAt: addMonths(now, PACK.months).toISOString() }] };
  });
}

/** Takes a pack away, e.g. after a refund. */
export async function removePack(userId: string, id: string, now = new Date()): Promise<void> {
  await updateJson<Account>(accountKey(userId), (saved) => {
    const account = tidy(saved, now);
    return { ...account, packs: account.packs.filter((p) => p.id !== id) };
  });
}
