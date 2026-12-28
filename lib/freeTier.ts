// The free tier: any account without a beta code gets a few card checks a
// week, once an admin switches it on at /admin (lib/account.ts counts them).
//
// Free accounts share a fixed part of the site's day, so they can never use up
// the searches beta testers rely on.

import { dailyLimit } from "./dailyLimit.ts";
import { readJson, updateJson } from "./store.ts";

const SETTING = "settings/free-tier.json";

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

const shareKey = (now: Date) => `usage/${now.toISOString().slice(0, 10)}/free.json`;

export async function readShare(now = new Date()): Promise<Share> {
  return (await readJson<Share>(shareKey(now))) ?? { checks: 0, population: 0 };
}

export async function takeShare(kind: keyof Share, count: number, limit: number, now: Date): Promise<boolean> {
  let ok = false;
  await updateJson<Share>(shareKey(now), (saved) => {
    const share = saved ?? { checks: 0, population: 0 };
    ok = share[kind] + count <= limit;
    return ok ? { ...share, [kind]: share[kind] + count } : null;
  });
  return ok;
}

export async function giveBackShare(kind: keyof Share, count: number, now: Date): Promise<void> {
  await updateJson<Share>(shareKey(now), (saved) => (saved ? { ...saved, [kind]: Math.max(0, saved[kind] - count) } : null));
}
