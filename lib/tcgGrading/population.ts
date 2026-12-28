// PSA population (how many copies PSA has graded at each grade) through
// CompsAPI, turned into grade odds.
//
// Population counts only the copies people chose to send in, usually their
// cleanest, so it is a best case for a clean card, not the odds for any copy.
// The page says so and offers it as one choice next to the condition presets.
//
// Matching matters: CompsAPI's loose keyword match picked the Italian
// Umbreon VMAX and the Japanese Luffy alt art in live tests (29 Nov 2026), so
// candidates are listed with /v1/lookup and chosen here by number, name,
// language and version; anything uncertain returns no match rather than a guess.

import { keyFor, readJson, writeJson } from "../store.ts";
import { placingIn, POKEMON_PATTERNS, variantTagsIn } from "./listings.ts";
import type { CardResult, CardVersion } from "./cards.ts";
import type { OddsGrade } from "./advice.ts";

export const COMPSAPI = "https://api.compsapi.com/v1";
const CACHE_DAYS = 30;

export type PsaCandidate = { spec_id: number; subject?: string | null; year?: string | null; set?: string | null; number?: string | null; variety?: string | null; url?: string | null };

export type PopulationResult = {
  specId: number;
  card: { subject: string; set: string; number: string; variety: string | null; url: string | null };
  totalGraded: number;
  gemRate: number;
  /** Share (%) of numerically graded copies at 10, 9–9.5, 8–8.5 and 7.5 or lower; sums to 100. */
  odds: Record<OddsGrade, number>;
  fetchedAt: string;
};

const OTHER_LANGUAGE = /\b(?:japanese|chinese|korean|italian|portuguese|spanish|french|german|int'?l|international|indonesian|thai|dutch|polish|russian)\b/i;
// Special printings PSA lists separately from the normal card (blister packs, theme decks...).
const NOT_THE_CARD = /\b(?:jumbo|oversize|signature|signed|autograph|error|misprint|stamp(?:ed)?|prerelease|staff|test\s+print|pre-release|errata|blister|theme\s+deck|deck|tin|collection\s+box|league)\b/i;
const PROMO = /\bpromos?\b/i;

function digits(value: string) {
  const match = /(\d+)\s*$/.exec(value.split("/")[0]);
  return match ? String(Number(match[1])) : null;
}

/** The keyword we send to /v1/lookup: set, name and card number. */
export function psaLookupQuery(card: CardResult, version?: CardVersion): string {
  const name = card.name.replace(/[()"]/g, " ").replace(/\./g, " ").replace(/\s+/g, " ").trim();
  // A promo version sits in PSA under its own set ("English Version 1st
  // Anniversary Set"), which the card's own set name doesn't find (live check,
  // ST10-006): search by the version's words and the 3-digit number instead.
  if (version?.identityWords?.length) {
    const number = /-(\d+)$/.exec(card.number)?.[1] ?? card.number;
    return `${name} ${version.identityWords.join(" ")} ${number}`.slice(0, 300);
  }
  // PSA calls the 1999 Base Set "Pokemon Game"; "Base Set" finds Base Set 2 and other products.
  if (card.setName === "Base Set") return `Pokemon Game ${name}${/holo/i.test(version?.label ?? "") || /holo/i.test(card.rarity ?? "") ? "-Holo" : ""}`.slice(0, 300);
  const pattern = version?.variantTags.some((tag) => POKEMON_PATTERNS.includes(tag)) ? ` ${version.label}` : "";
  return `${card.setName} ${name} ${digits(card.number) ?? card.number}${pattern}`.slice(0, 300);
}

/**
 * The PSA card that is exactly this version, or null when no candidate is a
 * confident match. Pokémon: 1st Edition / Shadowless / Reverse are separate
 * PSA varieties. One Piece: Alternate Art / Manga / SP / Wanted are; the
 * English set has no language word, other prints say Japanese, Chinese...
 */
export function choosePsaCard(candidates: PsaCandidate[], card: CardResult, version: CardVersion, language: "english" | "japanese"): PsaCandidate | null {
  const number = digits(card.number);
  const nameWords = card.name.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/)
    .map((word) => (word === "e4" ? "4" : word))
    .filter((word) => word.length > 1 && !["ex", "gx", "v", "vmax", "vstar", "the", "of", "d", "with"].includes(word));
  const tags = version.variantTags;
  const setCode = card.game === "onepiece" ? /^([A-Z]+\d+)-/i.exec(card.number)?.[1]?.toUpperCase() ?? null : null;

  const fits = candidates.filter((c) => {
    const text = `${c.set ?? ""} ${c.variety ?? ""} ${c.subject ?? ""}`;
    const subject = (c.subject ?? "").toLowerCase();
    if (!c.number || digits(c.number) !== number) return false;
    if (card.game === "pokemon") {
      // Aquapolis and Skyridge number their holos separately: H2 is not card 2.
      const holoNumber = (value: string) => /^0*H\d/i.test(value);
      if (holoNumber(c.number) !== holoNumber(card.number)) return false;
      // Other printings of Base Set (Base II, 1999-2000 Copyright, CD-ROM starter) have their own records.
      if (card.setName === "Base Set" && !(/^Pokemon Game$/i.test((c.set ?? "").trim()) && /^(?:|1st Edition|Shadowless)$/i.test((c.variety ?? "").trim()))) return false;
    }
    if (nameWords.length && !nameWords.every((word) => subject.includes(word))) return false;
    // One Piece starter cards live in PSA sets named "...Ultra Deck ST10-...", so "deck" only rules out Pokémon theme decks.
    if (NOT_THE_CARD.test(card.game === "onepiece" ? text.replace(/\b(?:ultra|ultimate|starter)\s+deck\b/gi, " ") : text)) return false;
    // One Piece promo version: PSA lists it under its own set or variety
    // ("One Piece English Version 1st Anniversary Set", "Promos · Treasure
    // Boosters Set"). Every word that names the version must be there.
    const promoVersion = card.game === "onepiece" && tags.includes("promo");
    if (promoVersion) {
      const identity = version.identityWords ?? [];
      const where = `${c.set ?? ""} ${c.variety ?? ""}`;
      if (version.placing && placingIn(where) !== version.placing) return false;
      if (!identity.length || !identity.every((word) => new RegExp(`\\b${word}`, "i").test(where))) return false;
    }
    // Other versions named by words (Dash Pack, Pandaman Art): PSA must name this one, and not another.
    if (card.game === "onepiece" && !promoVersion) {
      const names = (words: string[]) => words.length > 0 && words.every((word) => new RegExp(`\\b${word}`, "i").test(text));
      if (version.identityWords?.length && !names(version.identityWords)) return false;
      if ((version.otherVersions ?? []).some((other) => names(other.words))) return false;
    }
    // A promo printing is a different card, unless the card itself is from a promo set.
    if (!promoVersion && PROMO.test(text) && !PROMO.test(card.setName)) return false;
    const otherLanguage = OTHER_LANGUAGE.test(text);
    if (language === "english" && otherLanguage) return false;
    if (language === "japanese" && !/\bjapanese\b/i.test(text)) return false;
    // One Piece: the card's own set code must be in PSA's set name ("OP05-Awakening of the New
    // Era"), or a reprint in another set (OP09 for OP05-119) would also match.
    if (setCode && !promoVersion) {
      const set = (c.set ?? "").toUpperCase();
      const short = setCode.replace(/^([A-Z]+)0(\d)$/, "$1$2");
      if (!set.includes(`${setCode}-`) && !set.includes(`${short}-`) && !new RegExp(`\\b${setCode}\\b`).test(set)) return false;
    }
    // Print variations can sit in the variety, the set or the subject ("Dragonite-Reverse Foil").
    const where = `${c.variety ?? ""} ${c.set ?? ""} ${c.subject ?? ""}`.toLowerCase();
    const has = (pattern: RegExp) => pattern.test(where);
    if (card.game === "onepiece") {
      const isManga = has(/manga/), isAlt = has(/alternate|parallel/), isSp = has(/\bsp\b|special/), isWanted = has(/wanted/), isPrb = has(/premium booster|the best|prb/);
      const isSuper = has(/\bsuper[\s-]*(?:leader[\s-]*)?(?:alt|parallel)/);
      if (tags.includes("manga") !== isManga) return false;
      if (tags.includes("wanted") !== isWanted) return false;
      if (tags.includes("sp") !== isSp) return false;
      if (tags.includes("prb") !== isPrb) return false;
      if (!tags.includes("manga") && tags.includes("super-alt") !== isSuper) return false;
      if (!tags.includes("manga") && (tags.includes("alt-art") || tags.includes("super-alt")) !== isAlt) return false;
      return true;
    }
    const is1st = has(/1st\s+edition/), isShadowless = has(/shadowless/), isReverse = has(/reverse/);
    if (tags.includes("1st-edition") !== is1st) return false;
    if (tags.includes("shadowless") !== isShadowless) return false;
    const patterns = variantTagsIn("pokemon", where).filter((tag) => POKEMON_PATTERNS.includes(tag));
    if (POKEMON_PATTERNS.some((tag) => tags.includes(tag) !== patterns.includes(tag))) return false;
    if (!patterns.length && tags.includes("reverse-holo") !== isReverse) return false;
    // Reprint sets have their own PSA set names ("Pokemon XY Evolutions").
    if (tags.includes("reprint") && !(c.set ?? "").toLowerCase().includes(card.setName.toLowerCase())) return false;
    if (tags.includes("reprint") && c.variety) return false; // Prerelease, Staff...
    return true;
  });
  if (fits.length < 2 || card.game !== "pokemon") return fits.length === 1 ? fits[0] : null;
  // The holo and non-holo print of one number are separate records ("Dark Blastoise-Holo").
  const holo = /holo/i.test(version.label) && !tags.includes("reverse-holo");
  const inSet = fits.filter((c) => (c.set ?? "").toLowerCase().includes(card.setName.toLowerCase()));
  const plain = (inSet.length ? inSet : fits).filter((c) => !c.variety);
  const print = plain.filter((c) => /-holo\b/i.test(c.subject ?? "") === holo);
  return print.length === 1 ? print[0] : null;
}

/** PSA grade counts -> odds of 10 / 9 / 8 / 7-or-lower, as whole percentages summing to 100. */
export function populationOdds(grades: Record<string, { total?: number }>): Record<OddsGrade, number> | null {
  let ten = 0, nine = 0, eight = 0, low = 0;
  for (const [label, value] of Object.entries(grades)) {
    const grade = Number(label);
    const count = value?.total ?? 0;
    if (!Number.isFinite(grade) || count <= 0) continue; // "authentic" has no grade
    if (grade >= 10) ten += count;
    else if (grade >= 9) nine += count;
    else if (grade >= 8) eight += count;
    else low += count;
  }
  const total = ten + nine + eight + low;
  if (!total) return null;
  const shares = [ten, nine, eight, low].map((n) => (n / total) * 100);
  const rounded = shares.map(Math.floor);
  // Hand the leftover points to the largest remainders so the four add up to 100.
  const order = shares.map((share, i) => [share - Math.floor(share), i] as const).sort((a, b) => b[0] - a[0]);
  const leftover = 100 - rounded.reduce((a, b) => a + b, 0);
  for (let k = 0; k < leftover; k += 1) rounded[order[k][1]] += 1;
  return { 10: rounded[0], 9: rounded[1], 8: rounded[2], 7: rounded[3] };
}

async function compsapi<T>(path: string, params: Record<string, string>, key: string): Promise<T> {
  const url = new URL(`${COMPSAPI}${path}`);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const response = await fetch(url, {
    headers: { "X-API-Key": key, "User-Agent": "tcg-grading-check/1.0" },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  const data = (await response.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
  if (response.status === 401 || response.status === 403) throw new Error("CompsAPI refused the key. Check COMPSAPI_KEY.");
  if (response.status === 429) throw new Error("CompsAPI's monthly or per-minute limit is reached. Try again later.");
  if (!response.ok || !data || data.ok === false) throw new Error(`PSA population isn't available right now (${data?.error ?? `HTTP ${response.status}`}).`);
  return data;
}

/** Population for one card version, cached for 30 days. Null when no confident PSA match. beforePaid can refuse a new lookup by throwing. */
export async function psaPopulation(key: string, card: CardResult, version: CardVersion, language: "english" | "japanese", beforePaid?: () => Promise<void>): Promise<{ result: PopulationResult | null; cached: boolean; query: string }> {
  const query = psaLookupQuery(card, version);
  // "v2": matcher changed 10 Dec 2026 (promos, starter decks); older cached "no match" results are retried.
  // Pokémon "v4": 28 Dec 2026, Base Set was matched to Base II and other printings.
  // One Piece "v3": versions sharing an image id got their own keys on 24 Dec 2026.
  const cacheKey = await keyFor("pop", `${card.game === "onepiece" ? "v3" : "v4"}|${version.key}|${language}`);
  const cached = await readJson<{ result: PopulationResult | null; fetchedAt: string }>(cacheKey);
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < CACHE_DAYS * 86_400_000) return { result: cached.result, cached: true, query };

  await beforePaid?.();
  const lookup = await compsapi<{ results?: PsaCandidate[] }>("/lookup", { q: query, limit: "50" }, key);
  const match = choosePsaCard(lookup.results ?? [], card, version, language);
  let result: PopulationResult | null = null;
  if (match) {
    const pop = await compsapi<{ gem_rate?: number; total_graded?: number; grades?: Record<string, { total?: number }>; psa_spec_url?: string }>(
      "/population", { spec: String(match.spec_id) }, key);
    const odds = populationOdds(pop.grades ?? {});
    if (odds) {
      result = {
        specId: match.spec_id,
        card: { subject: match.subject ?? card.name, set: match.set ?? "", number: match.number ?? "", variety: match.variety ?? null, url: pop.psa_spec_url ?? match.url ?? null },
        totalGraded: pop.total_graded ?? 0,
        gemRate: pop.gem_rate ?? 0,
        odds,
        fetchedAt: new Date().toISOString(),
      };
    }
  }
  await writeJson(cacheKey, { result, fetchedAt: new Date().toISOString() });
  return { result, cached: false, query };
}
