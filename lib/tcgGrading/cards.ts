// Card lookup for the grading tool.
//
// Pokémon: api.tcgdex.net (English cards, TCGplayer market prices per print).
//   Replaced api.pokemontcg.io on 25 Nov 2026: that API is deprecated, goes
//   offline on 1 Mar 2027, and was failing ~75% of requests.
// One Piece: optcgapi.com (English cards, TCGplayer market price per version).
//
// Every version the user can choose (1st Edition, Reverse Holo, Manga alt art,
// ...) becomes a `CardVersion` with its own raw price and its own variant tags,
// so graded sales are only ever compared against the same version.

import { placingIn, POKEMON_PATTERNS, variantTagsIn, type CardTarget, type Game, type Placing, type PricierVersion } from "./listings.ts";
import { NO_PICTURE, patternPrints, tcgplayerPicture, versionPicture } from "./onePieceImages.ts";

export type CardVersion = {
  /** Stable key the client sends back: "<cardId>|<variantKey>". */
  key: string;
  label: string;
  /** TCGplayer market price for a raw copy, USD. Null when not listed. */
  rawMarketUsd: number | null;
  variantTags: string[];
  /** Words a listing must contain (user-typed "other version"). */
  mustMention?: string[];
  /** This version's own artwork, when the source has one (One Piece). "" means none is known: don't show the base card's. */
  image?: string | null;
  /** Promo versions: a sale must say at least one of these ("dallas", "day"). */
  identityWords?: string[];
  /** Other promo versions of the same number; a sale naming one (all its words) is that version. */
  otherVersions?: Array<{ label: string; words: string[] }>;
  /** Versions of this card worth far more ungraded, to spot their sales here (see pricierVersionSold). */
  pricier?: PricierVersion[];
  /** Tournament prize level, when the version is one of several. */
  placing?: Placing;
  /** Tags sellers add to this version that don't make it another one (see looseTagsFor). */
  looseTags?: string[];
};

export const CUSTOM_VERSION_PREFIX = "custom:";
const CUSTOM_MAX = 40;

/** "Magazine Promo" -> ["magazine", "promo"]; words that must appear in a title. */
export function customVersionWords(text: string): string[] {
  return [...new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1))].slice(0, 6);
}

/** A version the card source doesn't list (e.g. a Japanese-only magazine promo). */
export function customVersion(cardId: string, text: string, game: Game): CardVersion | null {
  const label = text.trim().slice(0, CUSTOM_MAX);
  const words = customVersionWords(label);
  if (!words.length) return null;
  return {
    key: `${cardId}|${CUSTOM_VERSION_PREFIX}${label}`,
    label: `${label} (typed)`,
    rawMarketUsd: null,
    variantTags: variantTagsIn(game, label),
    mustMention: words,
  };
}

export type CardResult = {
  game: Game;
  id: string;
  name: string;
  number: string;
  setName: string;
  rarity: string | null;
  image: string | null;
  versions: CardVersion[];
};

export const TCGDEX_API = "https://api.tcgdex.net/v2/en";
const OPTCG_API = "https://optcgapi.com/api";

// Card data barely changes; remembering it briefly means "search, then price"
// hits the flaky card API once, not twice.
const CARD_CACHE_MS = 10 * 60_000;
const cardCache = new Map<string, { at: number; value: unknown }>();

export async function getJson<T>(url: string): Promise<T> {
  const hit = cardCache.get(url);
  if (hit && Date.now() - hit.at < CARD_CACHE_MS) return hit.value as T;
  const value = await fetchJson<T>(url);
  if (cardCache.size > 500) cardCache.clear();
  cardCache.set(url, { at: Date.now(), value });
  return value;
}

async function fetchJson<T>(url: string): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  let lastStatus = 0;
  // Card sources occasionally return a 5xx under load; retry a few times
  // with a short, growing pause before giving up.
  for (let attempt = 0; attempt < 7; attempt += 1) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
    const response = await fetch(url, { headers, cache: "no-store" }).catch(() => null);
    if (response?.ok) return (await response.json()) as T;
    lastStatus = response?.status ?? 0;
    if (response && response.status < 500) break;
  }
  throw new Error(`Card lookup failed (HTTP ${lastStatus}). The card database is having trouble; try again in a minute.`);
}

// ---------- Pokémon ----------

type PokemonPrice = { market?: number | null; mid?: number | null };
type PokemonCard = {
  id: string;
  name: string;
  number: string;
  rarity?: string;
  set: { id: string; name: string; printedTotal?: number };
  images?: { small?: string; large?: string };
  tcgplayer?: { prices?: Record<string, PokemonPrice> };
  /** Which prints exist, even when TCGplayer doesn't price them separately. */
  prints?: { firstEdition?: boolean; holo?: boolean; normal?: boolean; reverse?: boolean };
};

const POKEMON_PRINT_LABELS: Record<string, string> = {
  normal: "Normal",
  holofoil: "Holo",
  reverseHolofoil: "Reverse Holo",
  "1stEditionHolofoil": "1st Edition Holo",
  "1stEditionNormal": "1st Edition",
  unlimitedHolofoil: "Unlimited Holo",
  unlimited: "Unlimited",
  "1stEdition": "1st Edition",
};

function pokemonPrintTags(printKey: string) {
  if (printKey === "shadowless") return ["shadowless"];
  if (/^1stEdition/.test(printKey)) return ["1st-edition"];
  if (printKey === "reverseHolofoil") return ["reverse-holo"];
  return [];
}

function pokemonVersions(card: PokemonCard): CardVersion[] {
  const prices = card.tcgplayer?.prices ?? {};
  const setTags = variantTagsIn("pokemon", card.set.name).filter((tag) => tag === "reprint");
  const keys = Object.keys(prices);
  const versions = keys.map((printKey): CardVersion => ({
    key: `${card.id}|${printKey}`,
    label: POKEMON_PRINT_LABELS[printKey] ?? printKey,
    rawMarketUsd: prices[printKey]?.market ?? prices[printKey]?.mid ?? null,
    variantTags: [...pokemonPrintTags(printKey), ...setTags],
  }));
  const add = (printKey: string, label: string) => {
    if (keys.includes(printKey) || versions.some((v) => v.key === `${card.id}|${printKey}`)) return;
    versions.push({ key: `${card.id}|${printKey}`, label, rawMarketUsd: null, variantTags: [...pokemonPrintTags(printKey), ...setTags] });
  };
  // Base Set's Shadowless print isn't priced separately on TCGplayer but is a
  // very different market, so it has to be choosable.
  if (card.set.id === "base1") add("shadowless", "Shadowless");
  // A 1st Edition print TCGplayer doesn't price is usually the most valuable
  // to grade: offer it, and call the priced one Unlimited.
  if (card.prints?.firstEdition && !keys.some((key) => key.startsWith("1stEdition"))) {
    for (const version of versions) {
      if (!version.variantTags.length) version.label = `Unlimited ${version.label}`.replace("Unlimited Unlimited", "Unlimited");
    }
    add("1stEdition", "1st Edition");
  }
  // Prints that exist but have no price at all.
  if (!versions.length) {
    if (card.prints?.normal) add("normal", "Normal");
    if (card.prints?.holo) add("holofoil", "Holo");
  }
  if (card.prints?.reverse && !keys.includes("reverseHolofoil")) add("reverseHolofoil", "Reverse Holo");
  if (!versions.length) versions.push({ key: `${card.id}|standard`, label: "Standard", rawMarketUsd: null, variantTags: setTags });
  return versions;
}

const NUMBERED_PROMOS = /black star promos/i;
const PROMO_SET_PREFIX: Record<string, string> = { svp: "SVP", mep: "MEP" };

/**
 * The number as it's printed on the card, because that is what sellers copy:
 * "059/131" since Sword & Shield, "4/102" before, "SVP 056" for promos.
 */
function printedNumber(card: PokemonCard) {
  if (!/^\d+$/.test(card.number)) return card.number;
  const padded = /^(?:swsh|sv|me)/.test(card.set.id) ? card.number.padStart(3, "0") : card.number;
  if (PROMO_SET_PREFIX[card.set.id]) return `${PROMO_SET_PREFIX[card.set.id]} ${padded}`;
  if (NUMBERED_PROMOS.test(card.set.name)) return card.number;
  return card.set.printedTotal ? `${padded}/${card.set.printedTotal}` : padded;
}

function toPokemonResult(card: PokemonCard): CardResult {
  return {
    game: "pokemon",
    id: card.id,
    name: card.name,
    number: printedNumber(card),
    setName: card.set.name,
    rarity: card.rarity ?? null,
    image: card.images?.small ?? null,
    versions: pokemonVersions(card),
  };
}

// ---------- Pokémon via TCGdex ----------

type TcgdexBrief = { id: string; localId: string; name: string; image?: string };
type TcgdexSet = { id: string; name: string; cardCount?: { official?: number; total?: number } };
type TcgdexCard = TcgdexBrief & {
  rarity?: string;
  set: TcgdexSet;
  variants?: PokemonCard["prints"];
  pricing?: { tcgplayer?: Record<string, unknown> | null } | null;
};

/** "reverse-holofoil" -> "reverseHolofoil", "1st-edition-holofoil" -> "1stEditionHolofoil" */
function camelPrintKey(key: string) {
  return key.replace(/-([a-z0-9])/gi, (_, c: string) => c.toUpperCase());
}

/** "052" -> "52"; promo ids like "SWSH050" stay as they are. */
function displayNumber(localId: string) {
  return /^\d+$/.test(localId) ? String(Number(localId)) : localId;
}

export function tcgdexToPokemonCard(card: TcgdexCard): PokemonCard {
  const prices: Record<string, PokemonPrice> = {};
  let productId: number | null = null;
  for (const [key, value] of Object.entries(card.pricing?.tcgplayer ?? {})) {
    if (key === "unit" || key === "updated" || !value || typeof value !== "object") continue;
    const row = value as { marketPrice?: number | null; midPrice?: number | null };
    productId ??= (value as { productId?: number }).productId ?? null;
    prices[camelPrintKey(key)] = { market: row.marketPrice || null, mid: row.midPrice || null };
  }
  return {
    id: card.id,
    name: card.name,
    number: displayNumber(card.localId),
    rarity: card.rarity,
    set: { id: card.set.id, name: card.set.name, printedTotal: card.set.cardCount?.official },
    images: !card.image && productId ? { small: tcgplayerPicture(productId) } : card.image ? { small: `${card.image}/low.webp`, large: `${card.image}/high.webp` } : undefined,
    tcgplayer: { prices },
    prints: card.variants,
  };
}

/** "charizard 4/102" -> { name: "charizard", number: "4", printedTotal: 102 } */
export function parsePokemonSearch(input: string): { name: string; number: string | null; printedTotal: number | null } {
  let rest = input.trim();
  let number: string | null = null;
  let printedTotal: number | null = null;
  const slash = /(\S+)\s*\/\s*(\d+)/.exec(rest);
  if (slash) {
    number = slash[1].replace(/^#/, "");
    printedTotal = Number(slash[2]);
    rest = rest.replace(slash[0], " ");
  } else {
    const lone = /(?:^|\s)#?([A-Za-z]{0,4}\d{1,3})(?=\s|$)/.exec(rest);
    if (lone && /\d/.test(lone[1])) {
      number = lone[1];
      rest = rest.replace(lone[0], " ");
    }
  }
  return { name: rest.replace(/["*:()]/g, " ").replace(/\s+/g, " ").trim(), number, printedTotal };
}

export const sameNumber = (a: string, b: string) => displayNumber(a).toLowerCase() === displayNumber(b).toLowerCase();
const setOfCard = (brief: TcgdexBrief) => brief.id.slice(0, brief.id.length - brief.localId.length - 1);
const SEARCH_LIMIT = 30;

/** "Charizard SVP 056", "svp056", "085/SVP" -> the promo set, its number, and the rest of the text. */
export function parsePromoSearch(input: string): { setId: string; number: string; rest: string } | null {
  const match = /\b(svp|mep)\s*(?:en)?\s*#?\s*(\d{1,3})\b/i.exec(input) ?? /\b(\d{1,3})\s*\/?\s*(svp|mep)\b/i.exec(input);
  if (!match) return null;
  const [setId, number] = /^\d/.test(match[1]) ? [match[2], match[1]] : [match[1], match[2]];
  return { setId: setId.toLowerCase(), number, rest: input.replace(match[0], " ").trim() };
}

export async function searchPokemon(input: string): Promise<CardResult[]> {
  const promo = parsePromoSearch(input);
  if (promo) {
    const set = await getJson<{ cards?: TcgdexBrief[] }>(`${TCGDEX_API}/sets/${promo.setId}`);
    const hits = (set.cards ?? []).filter((b) => sameNumber(b.localId, promo.number));
    return (await Promise.all(hits.map((b) => getPokemonCard(b.id)))).filter((c): c is CardResult => c !== null);
  }
  const plain = await findPokemon(input);
  if (plain.length) return plain;
  // Nothing by that exact name: it may also say which set or version is wanted
  // ("Umbreon Prismatic Evolutions", "Charizard ex promo", "Gengar 1st edition").
  const sets = await getJson<TcgdexSet[]>(`${TCGDEX_API}/sets`);
  const lower = input.toLowerCase();
  const named = sets.filter((s) => s.name.length > 2 && new RegExp(`(?:^|\\s)${s.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`).test(lower))
    .sort((a, b) => b.name.length - a.name.length)[0];
  const wantsPromo = /\bpromos?\b/i.test(input);
  const tags = variantTagsIn("pokemon", input);
  const rest = (named ? lower.replace(named.name.toLowerCase(), " ") : lower).replace(POKEMON_VERSION_WORDS, " ").replace(/\s+/g, " ").trim();
  if (rest.length < 2 || rest === lower) return [];
  const cards = await findPokemon(rest, (setId, setName) => (!named || setId === named.id) && (!wantsPromo || /promo/i.test(setName)));
  return wantedFirst(cards, (v) => tags.length > 0 && tags.every((tag) => v.variantTags.includes(tag)));
}

const POKEMON_VERSION_WORDS = /\b(?:promos?|reverse(?:\s+holo)?|holo|1st\s+ed(?:ition)?|first\s+edition|shadowless|(?:master|pok[eé]|friend|love|quick|dusk)\s*ball|pattern)\b/gi;

/** Cards that have the wanted version, with it first. Every card when none does. */
function wantedFirst(cards: CardResult[], wanted: (version: CardVersion) => boolean): CardResult[] {
  const hits = cards.filter((card) => card.versions.some(wanted));
  return hits.length ? hits.map((card) => ({ ...card, versions: [...card.versions.filter(wanted), ...card.versions.filter((v) => !wanted(v))] })) : cards;
}

async function findPokemon(input: string, inSet: (setId: string, setName: string) => boolean = () => true): Promise<CardResult[]> {
  const { name, number, printedTotal } = parsePokemonSearch(input);
  if (!name && !number) return [];
  const sets = await getJson<TcgdexSet[]>(`${TCGDEX_API}/sets`);
  const order = new Map(sets.map((set, index) => [set.id, index]));
  const fitsTotal = (setId: string) => printedTotal === null || sets.find((s) => s.id === setId)?.cardCount?.official === printedTotal;

  let briefs: TcgdexBrief[];
  if (name) {
    briefs = await getJson<TcgdexBrief[]>(`${TCGDEX_API}/cards?name=${encodeURIComponent(name)}`);
    if (number) briefs = briefs.filter((b) => sameNumber(b.localId, number));
    briefs = briefs.filter((b) => fitsTotal(setOfCard(b)));
  } else {
    // Number only ("4/102"): the sets of that size, then that number in each.
    const candidates = sets.filter((s) => printedTotal === null || s.cardCount?.official === printedTotal).slice(-12);
    const lists = await Promise.all(candidates.map((s) =>
      getJson<{ cards?: TcgdexBrief[] }>(`${TCGDEX_API}/sets/${encodeURIComponent(s.id)}`).then((d) => d.cards ?? []).catch(() => [])));
    briefs = lists.flat().filter((b) => sameNumber(b.localId, number as string));
  }
  briefs = briefs.filter((b) => inSet(setOfCard(b), sets.find((s) => s.id === setOfCard(b))?.name ?? ""));
  // Newest sets first; the sets list is in release order.
  briefs.sort((a, b) => (order.get(setOfCard(b)) ?? -1) - (order.get(setOfCard(a)) ?? -1));
  const cards = await Promise.all(briefs.slice(0, SEARCH_LIMIT).map((b) => getPokemonCard(b.id).catch(() => null)));
  return cards.filter((c): c is CardResult => c !== null);
}

export async function getPokemonCard(id: string): Promise<CardResult | null> {
  if (!/^[a-z0-9.-]+-[A-Za-z0-9]+$/i.test(id)) return null;
  const card = await getJson<TcgdexCard>(`${TCGDEX_API}/cards/${encodeURIComponent(id)}`).catch((error: Error) => {
    if (/HTTP 404/.test(error.message)) return null;
    throw error;
  });
  return card?.set ? withPatterns(toPokemonResult(tcgdexToPokemonCard(card)), card) : null;
}

// Ball and energy foils began with Prismatic Evolutions; earlier sets aren't looked up.
const PATTERN_SETS = /^(?:sv08\.5|sv09|sv1\d|me\d)/;

async function withPatterns(result: CardResult, card: TcgdexCard): Promise<CardResult> {
  if (!PATTERN_SETS.test(card.set.id) || !/^\d+$/.test(card.localId)) return result;
  const prints = await patternPrints(card.set.name, displayNumber(card.localId)).catch(() => []);
  return { ...result, versions: [...result.versions, ...prints.map((print): CardVersion => ({
    key: `${card.id}|pattern:${print.pattern}`,
    label: print.pattern.replace("Poke", "Poké"),
    rawMarketUsd: print.marketUsd,
    variantTags: variantTagsIn("pokemon", `${print.pattern} Pattern`).filter((tag) => POKEMON_PATTERNS.includes(tag)),
    image: tcgplayerPicture(print.productId),
  }))] };
}

// ---------- One Piece ----------

type OnePieceRow = {
  endpoint?: OpEndpoint;
  card_name: string;
  card_set_id: string;
  card_image_id: string;
  set_name: string;
  rarity: string | null;
  market_price: number | null;
  card_image: string | null;
};

const OP_ID = /^(?:OP|ST|EB|PRB)\d{1,2}-\d{3}$|^P-\d{3}$/i;

const OP_ENDPOINTS = ["sets", "decks", "promos"] as const;
type OpEndpoint = (typeof OP_ENDPOINTS)[number];

/** Every list that can hold this ID. A deck card can also be a promo reprint. */
async function opRowsFor(id: string): Promise<Array<OnePieceRow & { endpoint: OpEndpoint }>> {
  const lists = await Promise.all(
    OP_ENDPOINTS.map(async (endpoint) => {
      const rows = await getJson<OnePieceRow[] | { error?: string }>(`${OPTCG_API}/${endpoint}/card/${id}/`).catch(() => []);
      return Array.isArray(rows) ? rows.map((row) => ({ ...row, endpoint })) : [];
    }),
  );
  return lists.flat();
}

/** The version words in a card name: "Kaido (062) (Super Alternate Art)" -> ["Super Alternate Art"]. */
function opVersionBits(row: OnePieceRow) {
  return [...row.card_name.matchAll(/\(([^)]+)\)/g)]
    .map((m) => m[1])
    .filter((bit) => !/^\d{3}$/.test(bit) && !OP_ID.test(bit));
}

/** "Shanks (Parallel) (Manga) (Alternate Art)" -> "Manga Alternate Art" */
function opVersionLabel(row: OnePieceRow) {
  const bits = opVersionBits(row);
  const placing = opPlacing(row);
  const label = [bits.length ? bits.join(" · ") : "Base", ...(placing ? [placing] : [])].join(" · ");
  if (/premium booster/i.test(row.set_name)) return `${label} (${row.set_name})`;
  return row.endpoint === "promos" && !/promo/i.test(label) ? `${label} (Promo)` : label;
}

/** "[Finalist]" in a promo's name: the prize level, which our labels used to drop. */
function opPlacing(row: OnePieceRow): string | null {
  return /\[(Winner|Finalist|Participant|2nd Place|3rd Place|Serial Number)\]/i.exec(row.card_name)?.[1] ?? null;
}

function opBaseName(name: string) {
  return name.replace(/\s+-\s+.*$/, "").replace(/\(.*?\)|\[.*?\]/g, "").replace(/\s+/g, " ").trim();
}

// Labels an image id of its own ("OP18-031_p1") usually stands for.
const PLAIN_BITS = /^(?:alternate art|parallel|reprint)$/i;

/**
 * Promo rows reuse the base image id, so they get their own key space.
 *
 * The image id alone doesn't name a version: the source gives several versions
 * one id (24 Dec 2026: "Nico Robin" $1.51 and "Nico Robin (Manga)" $1,051 are
 * both OP18-031; 70+ versions were hidden this way). So the version words are
 * added unless they are what the id already implies. This reads the row alone,
 * never its siblings, because a name search can return only some of them.
 */
function opVersionKey(row: OnePieceRow) {
  const bits = opVersionBits(row);
  const implied = !bits.length || (row.card_image_id.includes("_") && bits.length === 1 && PLAIN_BITS.test(bits[0]));
  const base = `${row.card_set_id}|${row.endpoint === "promos" ? "promo:" : ""}${row.card_image_id}`;
  return implied || row.endpoint === "promos" ? base : `${base}~${bits.join(" ")}`;
}

const IDENTITY_STOP = new Set(["promo", "promos", "pack", "card", "cards", "set", "the", "and", "of", "vol", "version", "edition", "base", "typed", "one", "piece", "english", "japanese", "alternate", "alternative", "art", "parallel", "for", "with"]);

/**
 * The words that name a promo version, from its label:
 * "One Piece Day Dallas 2025 (Promo)" -> ["day", "dallas"];
 * "English Version 1st Anniversary Set (Promo)" -> ["1st", "anniversary"].
 * Years and bare numbers are left out (sellers add the grading year).
 */
export function identityWordsFor(label: string, cardName: string): string[] {
  const nameWords = new Set(cardName.toLowerCase().split(/[^\p{L}\p{N}]+/u));
  const words = label.toLowerCase().split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 3 && !/^\d+$/.test(word) && !IDENTITY_STOP.has(word) && !nameWords.has(word));
  return [...new Set(words)];
}

/**
 * One card number often has several promo prints worth very different
 * amounts (ST10-006: Ultra Deck ~$2, 1st Anniversary Set ~$960, One Piece
 * Day Dallas ~$570), and all of them only carry the "promo" tag. Live check,
 * 10 Dec 2026: the Dallas version counted 1st Anniversary and Ultra Deck
 * sales. So each promo version must be named in the title, and a title that
 * names another promo version of the number is left out.
 */
const PLACING_IN_LABEL = / · (?:Winner|Finalist|Participant|2nd Place|3rd Place|Serial Number)(?= \(|$)/;

/**
 * The same kind of version printed in two sets gets one label from the source:
 * Nami OP01-016 has an "SP" from Awakening of the New Era ($492) and one from
 * Heroines Vol. 2 ($236). Each is labelled with its set. Sellers of the first
 * print rarely name the set, so only the later ones must be named in a title.
 */
function nameTwins(rows: OnePieceRow[], wordsByKey: Map<string, string[]>): Map<string, string> {
  const labels = new Map<string, string>();
  const regular = rows.filter((row) => row.endpoint !== "promos" && !wordsByKey.has(opVersionKey(row)));
  for (const row of regular) {
    const twins = regular.filter((other) => opVersionLabel(other) === opVersionLabel(row));
    if (twins.length < 2 || new Set(twins.map((t) => t.set_name)).size !== twins.length) continue;
    labels.set(opVersionKey(row), `${opVersionLabel(row)} (${row.set_name})`);
    const words = identityWordsFor(row.set_name, opBaseName(row.card_name)).filter((word) => !SET_STOP.has(word));
    if (words.length && row !== twins[0]) wordsByKey.set(opVersionKey(row), words);
  }
  return labels;
}
const SET_STOP = new Set(["extra", "booster", "starter", "deck", "collection", "new"]);

/**
 * "Gold Manga", "SP Textured Foil": how sellers describe the top versions, not
 * other ones (26 Dec 2026: every real Roger Manga sale, $15,500, was refused for
 * saying "Gold"). Unless the card does have such a version as well.
 */
function looseTagsFor(tags: string[], all: string[][]): string[] {
  if (!tags.some((tag) => ["manga", "sp", "super-alt"].includes(tag)) || tags.includes("foil-variant")) return [];
  const foilTwin = all.some((other) => other.includes("foil-variant") && tags.every((tag) => other.includes(tag)));
  return foilTwin ? [] : ["foil-variant"];
}

function addVersionIdentity(versions: CardVersion[], promoKeys: Set<string>, cardName: string, wordsByKey: Map<string, string[]>): CardVersion[] {
  const named = versions.map((v) => ({ key: v.key, label: v.label.replace(/\s*\(Promo\)$/, ""), words: promoKeys.has(v.key) ? identityWordsFor(v.label.replace(PLACING_IN_LABEL, ""), cardName) : wordsByKey.get(v.key) ?? [] }));
  return versions.map((version) => {
    const own = named.find((n) => n.key === version.key)!;
    const others = named.filter((n) => n.key !== version.key && n.words.length && n.words.join(" ") !== own.words.join(" "))
      .map((n) => ({ label: n.label, words: n.words }));
    return { ...version, ...(own.words.length ? { identityWords: own.words } : {}), ...(others.length ? { otherVersions: others } : {}) };
  });
}

function opTags(row: OnePieceRow) {
  return variantTagsIn("onepiece", `${row.card_name} ${row.set_name}`);
}

/**
 * Versions sharing an image id often differ only by words our tags don't know
 * ("Dash Pack", "Pandaman Art", "Kentaro Yabuki"). Those words must then be in
 * the title, or the version would be priced from the base card's sales. One
 * with nothing to tell it apart (St. Shepherd Ju Peter: "Parallel" $298 beside
 * "Alternate Art" $12) is left out rather than given the wrong prices.
 */
function separateSharedImageIds(rows: OnePieceRow[]): { list: OnePieceRow[]; wordsByKey: Map<string, string[]> } {
  const wordsByKey = new Map<string, string[]>();
  const regular = rows.filter((row) => row.endpoint !== "promos");
  const dropped = new Set<OnePieceRow>();
  for (const row of regular) {
    const bits = opVersionBits(row);
    if (!bits.length || !regular.some((other) => other !== row && other.card_image_id === row.card_image_id)) continue;
    const tags = opTags(row).join();
    const twins = regular.filter((other) => other !== row && !dropped.has(other) && opTags(other).join() === tags);
    if (!twins.length) continue;
    const words = identityWordsFor(bits.join(" "), opBaseName(row.card_name));
    if (words.length) wordsByKey.set(opVersionKey(row), words);
    else if (opVersionKey(row).includes("~")) dropped.add(row);
  }
  return { list: rows.filter((row) => !dropped.has(row)), wordsByKey };
}

/**
 * Versions sharing an image id get the same picture from the source, so each
 * is looked up on its own. Without a match the plain card keeps the source's
 * picture and any other version gets none, rather than the wrong card.
 */
export async function withOwnPictures(rows: OnePieceRow[], find = versionPicture): Promise<OnePieceRow[]> {
  return Promise.all(rows.map(async (row) => {
    if (row.endpoint === "promos" || !row.card_image_id) return row;
    const named = opVersionBits(row).length > 0;
    const shared = rows.some((other) => other.endpoint !== "promos" && other.card_image_id === row.card_image_id && other.card_name !== row.card_name);
    // A name search can return the Manga without its base card, so a named version on the plain id is looked up
    // too. That also covers aliases ("Mr.3 (Galdino)"), whose picture is fine, so those are never blanked.
    if (!shared && (!named || row.card_image_id.includes("_"))) return row;
    const picture = await find(row.card_set_id, row.card_name, row.set_name).catch(() => null);
    return { ...row, card_image: picture ?? (named && shared ? NO_PICTURE : row.card_image) };
  }));
}

const PRICIER_FACTOR = 4;

/** Reads every row, so a version we can't offer (separateSharedImageIds) still protects the others. */
function pricierThan(row: OnePieceRow, rows: OnePieceRow[]): PricierVersion[] {
  const own = row.market_price;
  if (!own) return [];
  return rows.filter((other) => (other.market_price ?? 0) >= own * PRICIER_FACTOR)
    .map((other) => ({ label: opVersionLabel(other), rawUsd: other.market_price as number }));
}

export function groupOnePiece(rows: OnePieceRow[]): CardResult[] {
  const byCard = new Map<string, OnePieceRow[]>();
  // Before duplicates are dropped below, for the same reason.
  const everyRow = (cardId: string) => rows.filter((row) => row.card_set_id === cardId);
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row.card_set_id || !row.card_image_id) continue;
    const key = opVersionKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    const list = byCard.get(row.card_set_id) ?? [];
    list.push(row);
    byCard.set(row.card_set_id, list);
  }
  return [...byCard.entries()].map(([cardId, all]) => {
    const { list, wordsByKey } = separateSharedImageIds(all);
    const twinLabels = nameTwins(list, wordsByKey);
    const allTags = list.map(opTags);
    const known = everyRow(cardId);
    const own = list.filter((row) => row.card_image_id === cardId && row.endpoint !== "promos");
    const original = own.find((row) => !opVersionBits(row).length) ?? own[0] ?? list[0];
    return {
      game: "onepiece" as const,
      id: cardId,
      name: opBaseName(original.card_name),
      number: cardId,
      setName: original.set_name,
      rarity: original.rarity,
      image: original.card_image,
      versions: addVersionIdentity([original, ...list.filter((row) => row !== original)].map((row): CardVersion => ({
        key: opVersionKey(row),
        label: twinLabels.get(opVersionKey(row)) ?? opVersionLabel(row),
        // The source uses 0 for "no price", not free.
        rawMarketUsd: row.market_price ? row.market_price : null,
        // Version tags come from the name *and* the set: a Premium Booster
        // reprint is a different market from the original-set card.
        variantTags: opTags(row),
        image: row.card_image ?? null,
        pricier: pricierThan(row, known),
        ...(opPlacing(row) && placingIn(opPlacing(row)!) ? { placing: placingIn(opPlacing(row)!)! } : {}),
        ...(looseTagsFor(opTags(row), allTags).length ? { looseTags: looseTagsFor(opTags(row), allTags) } : {}),
      })), new Set(list.filter((row) => row.endpoint === "promos").map(opVersionKey)), opBaseName(original.card_name), wordsByKey),
    };
  });
}

export async function searchOnePiece(input: string): Promise<CardResult[]> {
  const trimmed = input.trim();
  const idMatch = /\b((?:OP|ST|EB|PRB)\d{1,2}-\d{3}|P-\d{3})\b/i.exec(trimmed);
  if (idMatch) return groupOnePiece(await withOwnPictures(await opRowsFor(idMatch[1].toUpperCase())));
  const name = trimmed.replace(/[^\p{L}\p{N}\s.'-]/gu, " ").trim();
  if (name.length < 2) return [];
  const plain = await findOnePiece(name);
  if (plain.length) return plain;
  // "Nami SP", "Luffy manga", "Zoro promo": the card's name plus the version wanted.
  const rest = name.replace(OP_VERSION_WORDS, " ").replace(/\s+/g, " ").trim();
  if (rest.length < 2 || rest === name) return [];
  const tags = variantTagsIn("onepiece", name).filter((tag) => tag !== "foil-variant");
  return wantedFirst(await findOnePiece(rest, 400), (v) => tags.length > 0 && tags.every((tag) => v.variantTags.includes(tag))).slice(0, 40);
}

const OP_VERSION_WORDS = /\b(?:super\s+)?(?:alt(?:ernate|ernative)?\s*art|parallel|manga|comic|sp|special\s+(?:card|art|rare)|wanted(?:\s+poster)?|promos?|gold|rare|aa)\b/gi;

async function findOnePiece(name: string, limit = 40): Promise<CardResult[]> {
  const results = await Promise.all(
    OP_ENDPOINTS.map(async (endpoint) => {
      const rows = await getJson<OnePieceRow[]>(`${OPTCG_API}/${endpoint}/filtered/?card_name=${encodeURIComponent(name)}`).catch(() => [] as OnePieceRow[]);
      return Array.isArray(rows) ? rows.map((row) => ({ ...row, endpoint })) : [];
    }),
  );
  return groupOnePiece(await withOwnPictures(results.flat())).slice(0, limit);
}

async function getOnePieceCard(cardId: string): Promise<CardResult | null> {
  if (!OP_ID.test(cardId)) return null;
  const id = cardId.toUpperCase();
  return groupOnePiece(await withOwnPictures(await opRowsFor(id))).find((card) => card.id === id) ?? null;
}

// ---------- Shared ----------

export async function searchCards(game: Game, input: string) {
  return game === "pokemon" ? searchPokemon(input) : searchOnePiece(input);
}

export type ResolvedVersion = { card: CardResult; version: CardVersion };

/** Re-reads the card from its source, so the client can't steer the search. */
export async function resolveVersion(game: Game, versionKey: string): Promise<ResolvedVersion | null> {
  const separator = versionKey.indexOf("|");
  const cardId = separator === -1 ? versionKey : versionKey.slice(0, separator);
  const variant = separator === -1 ? "" : versionKey.slice(separator + 1);
  if (!cardId) return null;
  const card = game === "pokemon" ? await getPokemonCard(cardId) : await getOnePieceCard(cardId);
  if (!card) return null;
  const version = variant.startsWith(CUSTOM_VERSION_PREFIX)
    ? customVersion(card.id, variant.slice(CUSTOM_VERSION_PREFIX.length), game)
    : card.versions.find((item) => item.key === versionKey)
      // Keys saved before 24 Dec 2026 had no version words after the image id.
      ?? card.versions.find((item) => item.key.startsWith(`${versionKey}~`));
  return version ? { card, version } : null;
}

export function targetFor(resolved: ResolvedVersion, language: "english" | "japanese", currency = "USD"): CardTarget {
  const { card, version } = resolved;
  const promo = promoNumber(card);
  const [number, printedTotal] = promo ? [promo.number, null] : card.game === "pokemon" && card.number.includes("/")
    ? [card.number.split("/")[0], Number(card.number.split("/")[1])]
    : [card.number, null];
  return { game: card.game, name: card.name, number, printedTotal, variantTags: version.variantTags, language, mustMention: version.mustMention ?? [], currency, rarity: card.rarity, identityWords: version.identityWords ?? [], otherVersions: version.otherVersions ?? [], rawUsd: version.rawMarketUsd, pricier: version.pricier ?? [],
    promoPrefix: promo?.prefix ?? null, placing: version.placing ?? null, looseTags: version.looseTags ?? [],
    holo: card.game === "pokemon" && /^(?:Unlimited |1st Edition )?Holo$/.test(version.label) };
}

/** A Black Star promo's number in parts: "SVP 056" -> SVP + 056, "SWSH050" -> SWSH + 050, Wizards "4" -> "" + 4. */
function promoNumber(card: CardResult): { prefix: string; number: string } | null {
  if (card.game !== "pokemon" || !NUMBERED_PROMOS.test(card.setName)) return null;
  const match = /^([A-Z]*)\s?(\d+)$/i.exec(card.number);
  return match ? { prefix: match[1].toUpperCase(), number: match[2] } : null;
}

/** The number as sellers write it, for eBay. Every spelling is in an OR group. */
function numberTerms(card: CardResult): string {
  const promo = promoNumber(card);
  if (promo) {
    if (promo.number.length < 3) return promo.prefix ? card.number : `${promo.number} promo`;
    const glued = `${promo.prefix}${promo.number}`;
    return `(${promo.number},${glued})`;
  }
  const bare = card.number.replace(/^0+(?=\d)/, "");
  return card.game === "pokemon" && bare !== card.number ? `(${card.number},${bare})` : card.number;
}

/** The name without words sellers skip ("Pikachu with Grey Felt Hat"). */
const searchName = (card: CardResult) => card.name.replace(/[()"]/g, " ").replace(/\bwith\b/gi, " ").replace(/\s+/g, " ").trim();

/** One eBay search covering every grader: eBay treats (a,b,c) as OR. */
// How sellers write each variant family in a title. eBay treats ("a","b") as
// OR, so one group per family keeps every spelling in the net.
const TAG_SEARCH_TERMS: Record<string, string[]> = {
  "alt-art": ["parallel", "alt art", "alternate art"],
  manga: ["manga", "comic"],
  "super-alt": ["super alt art", "super alternate art", "super parallel"],
  sp: ["SP"],
  wanted: ["wanted"],
  prb: ["premium booster", "the best"],
  "1st-edition": ["1st edition", "first edition"],
  shadowless: ["shadowless"],
  "reverse-holo": ["reverse holo", "reverse"],
  "master-ball": ["master ball", "masterball"],
  "poke-ball": ["poke ball", "pokeball"],
  "friend-ball": ["friend ball"],
  "love-ball": ["love ball"],
  "quick-ball": ["quick ball"],
  "dusk-ball": ["dusk ball"],
  "energy-pattern": ["energy"],
  "rocket-pattern": ["rocket"],
  reprint: ["celebrations", "classic collection", "anniversary", "evolutions"],
};
const LABEL_STOP_WORDS = new Set(["alternate", "art", "parallel", "promo", "pack", "card", "cards", "set", "the", "and", "of", "vol", "version", "edition", "base", "typed"]);

function orGroup(terms: string[]) {
  return `(${terms.map((term) => (term.includes(" ") ? `"${term}"` : term)).join(",")})`;
}

/** Extra eBay terms that pull this version's sales to the top of the 40. */
export function versionSearchTerms(version: CardVersion, language: "english" | "japanese"): string[] {
  const terms: string[] = [];
  if (version.mustMention?.length) terms.push(...version.mustMention);
  for (const tag of version.variantTags) {
    const spellings = TAG_SEARCH_TERMS[tag];
    if (spellings) terms.push(orGroup(spellings));
  }
  // Promo / special-set versions carry their identity in the label, not a tag.
  if (!version.mustMention?.length && version.identityWords?.length) {
    terms.push(orGroup(version.identityWords));
  } else if (!version.mustMention?.length && /promo|\(.*\)/i.test(version.label)) {
    const words = version.label
      .toLowerCase()
      .replace(/\(.*?\)/g, " ")
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 2 && !LABEL_STOP_WORDS.has(word))
      .slice(0, 3);
    if (words.length) terms.push(orGroup(words));
  }
  if (language === "japanese") terms.push("japanese");
  return [...new Set(terms)];
}

/**
 * One eBay search covering every grader. The base version searches by name
 * and number alone; any other version adds its own words, because eBay only
 * returns the most recent 40 and a cheap base copy sells far more often.
 */
function coreSearch(resolved: ResolvedVersion, language: "english" | "japanese") {
  const { card, version } = resolved;
  const extra = versionSearchTerms(version, language);
  if (version.placing && version.placing !== "Participant") extra.push(version.placing);
  return `${searchName(card)} ${numberTerms(card)}${extra.length ? ` ${extra.join(" ")}` : ""}`;
}

export function soldSearchKeyword(resolved: ResolvedVersion, language: "english" | "japanese" = "english") {
  return `${coreSearch(resolved, language)} (PSA,CGC,BGS)`;
}

/**
 * The 12-month sold-history search reads keywords literally (no "(PSA,CGC,BGS)"
 * OR syntax: live check, it matched 1 title that contained all three words), so
 * it runs one search per grading company.
 */
export function historySearchBase(resolved: ResolvedVersion, language: "english" | "japanese" = "english") {
  // Name and number only: the version words are eBay OR groups, which the
  // history search would read as literal words. Our own rules pick the version.
  return `${searchName(resolved.card)} ${promoNumber(resolved.card)?.prefix === "SVP" || promoNumber(resolved.card)?.prefix === "MEP" ? promoNumber(resolved.card)!.number : resolved.card.number}${language === "japanese" ? " japanese" : ""}`;
}

/** The same card, ungraded: eBay's minus terms drop most slabs before they cost a result. */
export function rawSearchKeyword(resolved: ResolvedVersion, language: "english" | "japanese" = "english") {
  return `${coreSearch(resolved, language)} -PSA -CGC -BGS -SGC -graded -slab`;
}
