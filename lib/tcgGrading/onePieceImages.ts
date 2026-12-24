// The right picture for One Piece versions the card source mixes up.
//
// optcgapi stores several versions under one image id and then serves the same
// file for all of them (24 Dec 2026: 60 of 74 such groups, e.g. the $1,051
// "Nico Robin (Manga)" showed the $1.51 base card). Its names come from
// TCGplayer, so TCGplayer's own product list, mirrored daily at tcgcsv.com,
// has the same version under the same name with its own picture.

import { readJson, writeJson } from "../store.ts";

const TCGCSV = "https://tcgcsv.com/tcgplayer/68";
// tcgcsv updates once a day, so asking more often is pointless.
const KEEP_MS = 24 * 3_600_000;
const TIMEOUT_MS = 6_000;

type Group = { groupId: number; name: string };
/** One product, trimmed to what a match needs: [card number, name, product id]. */
type Product = [number: string, name: string, id: number];

/** Marks a version whose picture is unknown, so the base card's isn't shown in its place. */
export const NO_PICTURE = "";

const memory = new Map<string, { at: number; value: unknown }>();

/** Memory, then the store, then tcgcsv. An old copy beats none when tcgcsv is down. */
async function daily<T>(name: string, url: string, trim: (results: unknown[]) => T): Promise<T | null> {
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
  return hits.length === 1 ? `https://tcgplayer-cdn.tcgplayer.com/product/${hits[0][2]}_400w.jpg` : null;
}
