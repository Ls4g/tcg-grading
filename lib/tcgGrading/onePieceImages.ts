// What TCGplayer's own product list knows that the card sources don't: the right
// picture for One Piece versions, and Pokémon's Poké Ball / Master Ball foils.
//
// optcgapi stores several versions under one image id and then serves the same
// file for all of them (24 Dec 2026: 60 of 74 such groups, e.g. the $1,051
// "Nico Robin (Manga)" showed the $1.51 base card). Its names come from
// TCGplayer, so TCGplayer's own product list, mirrored daily at tcgcsv.com,
// has the same version under the same name with its own picture.

import { readJson, writeJson } from "../store.ts";

const TCGCSV = "https://tcgcsv.com/tcgplayer/68";
const TCGCSV_POKEMON = "https://tcgcsv.com/tcgplayer/3";
// tcgcsv updates once a day, so asking more often is pointless.
const KEEP_MS = 24 * 3_600_000;
const TIMEOUT_MS = 6_000;

type Group = { groupId: number; name: string };
/** One product, trimmed to what a match needs: [card number, name, product id]. */
type Product = [number: string, name: string, id: number];

/** Marks a version whose picture is unknown, so the base card's isn't shown in its place. */
export const NO_PICTURE = "";

const memory = new Map<string, { at: number; value: unknown }>();
/** Downloads under way, so cards searched together share one. */
const inFlight = new Map<string, Promise<unknown>>();

/** Memory, then the store, then tcgcsv. An old copy beats none when tcgcsv is down. */
function daily<T>(name: string, url: string, trim: (results: unknown[]) => T): Promise<T | null> {
  const running = (inFlight.get(name) as Promise<T | null> | undefined) ?? readDaily(name, url, trim).finally(() => inFlight.delete(name));
  inFlight.set(name, running);
  return running;
}

async function readDaily<T>(name: string, url: string, trim: (results: unknown[]) => T): Promise<T | null> {
  const fresh = (entry: { at: number } | null | undefined) => Boolean(entry && Date.now() - entry.at < KEEP_MS);
  const held = memory.get(name);
  if (fresh(held)) return held!.value as T;
  const key = `tcgplayer-products/${name}.json`;
  const saved = await readJson<{ at: number; value: T }>(key).catch(() => null);
  if (saved && fresh(saved)) {
    memory.set(name, saved);
    return saved.value;
  }
  try {
    const response = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "card-picture-lookup/1.0" }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    const data = response.ok ? ((await response.json()) as { results?: unknown[] }) : null;
    if (!Array.isArray(data?.results)) throw new Error("no list");
    const entry = { at: Date.now(), value: trim(data.results) };
    memory.set(name, entry);
    await writeJson(key, entry).catch(() => undefined);
    return entry.value;
  } catch {
    return saved?.value ?? null;
  }
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** "OP15-EB04: Adventure on Kami's Island" is the source's "Adventure on Kamis Island". */
export function sameSet(groupName: string, setName: string) {
  return plain(groupName.replace(/^[^:]*:\s*/, "")) === plain(setName);
}

type ProductRow = { productId: number; name: string; imageCount?: number; extendedData?: Array<{ name: string; value: string }> };

/** TCGplayer's picture for exactly this version, or null. Name, number and set must all agree on one product. */
export async function versionPicture(cardId: string, cardName: string, setName: string): Promise<string | null> {
  const groups = await daily("groups", `${TCGCSV}/groups`, (rows) => (rows as Group[]).map(({ groupId, name }) => ({ groupId, name })));
  const group = (groups ?? []).filter((g) => sameSet(g.name, setName));
  if (group.length !== 1) return null;
  const products = await daily(String(group[0].groupId), `${TCGCSV}/${group[0].groupId}/products`, (rows) => (rows as ProductRow[]).flatMap((row): Product[] => {
    const number = row.extendedData?.find((field) => field.name === "Number")?.value;
    return number && row.imageCount ? [[number, row.name, row.productId]] : [];
  }));
  const hits = (products ?? []).filter(([number, name]) => number === cardId && plain(name) === plain(cardName));
  return hits.length === 1 ? tcgplayerPicture(hits[0][2]) : null;
}

export const tcgplayerPicture = (productId: number) => `https://tcgplayer-cdn.tcgplayer.com/product/${productId}_400w.jpg`;

export type PatternPrint = { pattern: string; productId: number; marketUsd: number | null };

/** A set's parallel foils: { "59": [{ pattern: "Master Ball Pattern", ... }] }. */
type Patterns = Record<string, PatternPrint[]>;
const PATTERN = /\(((?:(?:Master|Poke|Friend|Love|Quick|Dusk) Ball|Energy Symbol|Team Rocket)(?: Pattern)?)\)/;

/**
 * Poké Ball, Master Ball and similar foils of one Pokémon card. TCGdex doesn't
 * list them, TCGplayer sells each as its own product ("Umbreon (Master Ball
 * Pattern)", 059/131). Empty when the set has none or the list can't be read.
 */
export async function patternPrints(setName: string, number: string): Promise<PatternPrint[]> {
  const groups = await daily("pokemon-groups", `${TCGCSV_POKEMON}/groups`, (rows) => (rows as Group[]).map(({ groupId, name }) => ({ groupId, name })));
  const group = (groups ?? []).filter((g) => sameSet(g.name, setName));
  if (group.length !== 1) return [];
  const id = group[0].groupId;
  const patterns = await daily(`pokemon-patterns-${id}`, `${TCGCSV_POKEMON}/${id}/products`, (rows) => {
    const found: Patterns = {};
    for (const row of rows as ProductRow[]) {
      const printed = row.extendedData?.find((field) => field.name === "Number")?.value;
      const pattern = PATTERN.exec(row.name)?.[1];
      if (!printed || !pattern) continue;
      const key = String(Number(printed.split("/")[0]));
      (found[key] ??= []).push({ pattern: pattern.replace(/ Pattern$/, ""), productId: row.productId, marketUsd: null });
    }
    return found;
  });
  const mine = patterns?.[number] ?? [];
  if (!mine.length) return [];
  const prices = await daily(`pokemon-prices-${id}`, `${TCGCSV_POKEMON}/${id}/prices`, (rows) =>
    Object.fromEntries((rows as Array<{ productId: number; marketPrice?: number | null }>).filter((row) => row.marketPrice).map((row) => [row.productId, row.marketPrice as number])));
  return mine.map((print) => ({ ...print, marketUsd: prices?.[print.productId] ?? null }));
}
