// Each account's recent checks: an index of short entries, plus the full
// result of each check so reopening one shows the same sales without a new
// paid lookup. Kept per account, never shared.

import { del } from "@vercel/blob";
import type { PriceResult } from "./tcgGrading/price.ts";
import { FAVOURITE_MAX } from "./plans.ts";
import { readJson, storeKind, updateJson, writeJson } from "./store.ts";

/** Checks kept, not counting favourites: those never drop off. */
export const HISTORY_MAX = 50;

export type HistoryEntry = {
  id: string;
  at: string;
  game: PriceResult["card"]["game"];
  versionKey: string;
  language: PriceResult["language"];
  market: PriceResult["market"];
  name: string;
  number: string;
  setName: string;
  versionLabel: string;
  image: string | null;
  currency: string;
  /** Up to three headline grades (10s first), for the list. */
  top: Array<{ label: string; median: number; count: number }>;
  rawMedian: number | null;
  /** A favourite. */
  star?: boolean;
};

function folder(userId: string) {
  return `history/user-${userId.replace(/[^\w-]/g, "")}`;
}

/** The short entry for one result; exported for tests. */
export function historyEntry(result: PriceResult, id: string, at: string): HistoryEntry {
  const top = [...result.buckets]
    .filter((b) => b.label === `${b.company} ${b.grade}`)
    .sort((a, b) => b.grade - a.grade || b.count - a.count)
    .slice(0, 3)
    .map((b) => ({ label: b.label, median: b.median, count: b.count }));
  return {
    id, at,
    game: result.card.game, versionKey: result.version.key, language: result.language, market: result.market,
    name: result.card.name, number: result.card.number, setName: result.card.setName,
    versionLabel: result.version.label, image: result.version.image ?? result.card.image,
    currency: result.currency, top,
    rawMedian: result.raw?.check.ok ? result.raw.median : null,
  };
}

export async function readHistory(userId: string): Promise<HistoryEntry[]> {
  const list = await readJson<HistoryEntry[]>(`${folder(userId)}/index.json`);
  return Array.isArray(list) ? list : [];
}

export async function readHistoryResult(userId: string, id: string): Promise<PriceResult | null> {
  if (!/^[\w-]{1,40}$/.test(id)) return null;
  return readJson<PriceResult>(`${folder(userId)}/${id}.json`);
}

async function remove(keys: string[]) {
  if (!keys.length || storeKind() !== "blob") return;
  await del(keys).catch(() => {});
}

const indexKey = (userId: string) => `${folder(userId)}/index.json`;

/** Changes the list safely (a star and a new check can land together), then deletes the results it no longer lists. */
async function changeList(userId: string, change: (old: HistoryEntry[]) => HistoryEntry[] | null): Promise<void> {
  let dropped: HistoryEntry[] = [];
  await updateJson<HistoryEntry[]>(indexKey(userId), (saved) => {
    const old = Array.isArray(saved) ? saved : [], next = change(old);
    dropped = next ? old.filter((e) => !next.some((n) => n.id === e.id)) : [];
    return next;
  });
  await remove(dropped.map((e) => `${folder(userId)}/${e.id}.json`));
}

/** The newest `max` checks, plus every favourite, in their saved order. */
export function latest(entries: HistoryEntry[], max: number): HistoryEntry[] {
  let n = 0;
  return entries.filter((e) => e.star || ++n <= max);
}

/**
 * Adds a check to the top of the account's list. Checking the same version
 * in the same market again replaces its old entry rather than adding a copy,
 * and a favourite stays one.
 */
export async function recordHistory(userId: string, result: PriceResult, now = new Date()): Promise<void> {
  const id = `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const entry = historyEntry(result, id, now.toISOString());
  const same = (e: HistoryEntry) => e.versionKey === entry.versionKey && e.language === entry.language && e.market === entry.market;
  await writeJson(`${folder(userId)}/${id}.json`, result);
  await changeList(userId, (old) => latest([old.some((e) => same(e) && e.star) ? { ...entry, star: true } : entry, ...old.filter((e) => !same(e))], HISTORY_MAX));
}

/** Stars or unstars one saved check. */
export async function setFavourite(userId: string, id: string, star: boolean): Promise<"ok" | "gone" | "full"> {
  let outcome: "ok" | "gone" | "full" = "ok";
  await changeList(userId, (old) => {
    const entry = old.find((e) => e.id === id);
    outcome = !entry ? "gone" : star && !entry.star && old.filter((e) => e.star).length >= FAVOURITE_MAX ? "full" : "ok";
    if (outcome !== "ok") return null;
    return latest(old.map((e) => (e.id === id ? { ...e, star: star || undefined } : e)), HISTORY_MAX);
  });
  return outcome;
}

/** Deletes every saved check except the favourites. */
export async function clearHistory(userId: string): Promise<void> {
  await changeList(userId, (old) => old.filter((e) => e.star));
}
