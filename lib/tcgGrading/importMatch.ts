// Matches one line of an imported list to a card and version, using only the
// free card databases (no paid requests). A line is "sure" only when exactly one
// card and one version fit what was written; everything else is for the person to
// confirm, because the wrong version can be half or double the price.

import { getJson, getPokemonCard, parsePromoSearch, sameNumber, searchOnePiece, searchPokemon, TCGDEX_API, type CardResult, type CardVersion } from "./cards.ts";
import { variantTagsIn, type Game } from "./listings.ts";

export type LineMatch = {
  status: "sure" | "check" | "none";
  /** What to check, or why nothing was found. Empty when sure. */
  why: string;
  options: CardResult[];
  /** The best guess: an index into options, and one of its versions. */
  pick: number;
  versionKey: string;
  language: "english" | "japanese";
};

type Brief = { id: string; localId: string; name: string };
type SetInfo = { id: string; name: string; cardCount?: { official?: number } };

const MAX_OPTIONS = 8;
/** Pokémon TCG Pocket: a phone game, not cards anyone can grade. */
const DIGITAL_SET = /^(?:[AB]\d|P-[AB])/;
const OP_ID = /\b(?:OP|ST|EB|PRB)\d{1,2}-\d{3}\b|\bP-\d{3}\b/i;
const SLASH = /([a-z]{0,4}\d{1,3}[a-z]?)\s*\/\s*([a-z]{0,4})(\d{1,3})/i;
const PROMO_CODE = /\b(SWSH|HGSS|SM|XY|BW|DP|TG|GG|RC|SV)\s?(\d{1,3}[a-z]?)\b/i;
const SET_STOP = new Set(["the", "and", "of", "set", "pokemon"]);

const wordsOf = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’]/g, "").replace(/δ/g, " delta ").replace(/♀/g, " f ").replace(/♂/g, " m ")
  .split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** How well the line names this card; null when its main word isn't there. */
export function nameScore(cardName: string, line: Set<string>): number | null {
  const words = wordsOf(cardName);
  const main = [...words].sort((a, b) => b.length - a.length)[0];
  if (!main || !line.has(main)) return null;
  return words.reduce((n, w) => n + (line.has(w) ? 1 : -1), 0);
}

function setScore(setName: string, line: Set<string>): number {
  const words = wordsOf(setName).filter((w) => !SET_STOP.has(w));
  return words.length ? words.filter((w) => line.has(w)).length / words.length : 0;
}

const none = (why: string): LineMatch => ({ status: "none", why, options: [], pick: 0, versionKey: "", language: "english" });

/** The version the line describes, and whether that's certain. */
export function pickVersion(card: CardResult, text: string): { version: CardVersion; sure: boolean; why: string } | null {
  const versions = card.versions;
  if (!versions.length) return null;
  // "Holo" in the card's own name or set says nothing about the version.
  const inName = new Set(variantTagsIn(card.game, `${card.name} ${card.setName}`));
  const said = variantTagsIn(card.game, text.replace(/\breverse\b(?!\s*holo)/gi, "reverse holo")).filter((t) => t !== "foil-variant" && !inName.has(t));
  const plainHolo = card.game === "pokemon" && !said.includes("reverse-holo") && /\bholo(?:foil)?\b/i.test(text) && !/\bnon[\s-]*holo/i.test(text);
  const known = new Set(versions.flatMap((v) => v.variantTags));
  const unknown = said.filter((t) => !known.has(t));
  let fits = versions.filter((v) => v.variantTags.every((t) => said.includes(t) || t === "foil-variant" || versions.every((o) => o.variantTags.includes(t))) && said.every((t) => unknown.includes(t) || v.variantTags.includes(t)));
  if (plainHolo) { const holo = fits.filter((v) => /holo/i.test(v.label)); if (holo.length) fits = holo; }
  if (/\bnon[\s-]*holo/i.test(text)) { const plain = fits.filter((v) => !/holo/i.test(v.label)); if (plain.length) fits = plain; }
  // One Piece promos: "Treasure Cup", "2nd Anniversary" are only in the version's own words.
  if (fits.length !== 1 && card.game === "onepiece") {
    const line = new Set(wordsOf(text));
    const nameWords = new Set(wordsOf(card.name));
    const scored = versions.map((v) => ({ v, n: wordsOf(v.label).filter((w) => w.length > 3 && !nameWords.has(w) && line.has(w)).length })).sort((a, b) => b.n - a.n);
    if (scored[0].n > 0 && scored[0].n > (scored[1]?.n ?? 0)) return { version: scored[0].v, sure: unknown.length === 0, why: "Check this is the right version" };
  }
  if (unknown.length) return { version: fits[0] ?? versions[0], sure: false, why: `No ${unknown.join(" or ").replace(/-/g, " ")} version is listed for this card` };
  if (versions.length === 1) return { version: versions[0], sure: true, why: "" };
  // A 1st Edition can be worth many times the Unlimited card, so never assume silently.
  const editionOpen = known.has("1st-edition") && !said.includes("1st-edition") && !/\bunlimited\b/i.test(text);
  const explicit = said.length > 0 || plainHolo || /\bnon[\s-]*holo|\bunlimited\b/i.test(text);
  if (fits.length === 1 && explicit && !editionOpen) return { version: fits[0], sure: true, why: "" };
  return { version: fits.find((v) => !/1st/i.test(v.label)) ?? fits[0] ?? versions[0], sure: false, why: editionOpen ? "Is it 1st Edition? We've assumed not" : "Which version is it?" };
}

function finish(options: CardResult[], text: string, language: "english" | "japanese", doubt: string): LineMatch {
  const usable = options.filter((c) => c.versions.length).slice(0, MAX_OPTIONS);
  if (!usable.length) return none("No card found. Check the name and number.");
  const picked = pickVersion(usable[0], text)!;
  const why = doubt || (usable.length > 1 ? "More than one card fits" : picked.sure ? "" : picked.why);
  return { status: why ? "check" : "sure", why, options: usable, pick: 0, versionKey: picked.version.key, language };
}

async function cardsIn(sets: SetInfo[]): Promise<Array<{ brief: Brief; set: SetInfo }>> {
  const lists = await Promise.all(sets.map(async (set) => ((await getJson<{ cards?: Brief[] }>(`${TCGDEX_API}/sets/${set.id}`)).cards ?? []).map((brief) => ({ brief, set }))));
  return lists.flat();
}

async function matchPokemon(text: string): Promise<LineMatch> {
  const sets = (await getJson<SetInfo[]>(`${TCGDEX_API}/sets`)).filter((s) => !DIGITAL_SET.test(s.id));
  if (parsePromoSearch(text)) {
    const cards = await searchPokemon(text);
    return finish(cards, text, "english", cards.some((c) => nameScore(c.name, new Set(wordsOf(text))) !== null) ? "" : "The number fits but the name doesn't");
  }
  const slash = SLASH.exec(text);
  const code = slash ? null : PROMO_CODE.exec(text);
  const line = new Set(wordsOf(slash ? text.replace(slash[0], " ") : text));
  let found: Array<{ brief: Brief; set: SetInfo }> = [];
  let doubt = "";

  if (slash && !slash[2]) {
    const total = Number(slash[3]);
    found = (await cardsIn(sets.filter((s) => s.cardCount?.official === total))).filter(({ brief }) => sameNumber(brief.localId, slash[1]));
    if (!found.length) {
      const named = sets.filter((s) => setScore(s.name, line) >= 0.5);
      found = (await cardsIn(named.slice(0, 6))).filter(({ brief }) => sameNumber(brief.localId, slash[1]));
      doubt = `No set has a ${slash[1]}/${slash[3]}, so check the number`;
    }
  } else if (slash || code) {
    const number = (slash ? slash[1] : `${code![1]}${code![2]}`).toUpperCase();
    const [, prefix, digits] = /^([A-Z]*)(\w+)$/.exec(number.replace(/^([A-Z]+)/, "$1"))!;
    const spelled = prefix ? [...new Set([number, prefix + digits.replace(/^0+/, ""), prefix + digits.padStart(2, "0"), prefix + digits.padStart(3, "0")])] : [number];
    const lists = await Promise.all(spelled.map((n) => getJson<Brief[]>(`${TCGDEX_API}/cards?localId=eq:${encodeURIComponent(n)}`).catch(() => [])));
    found = lists.flat().flatMap((brief) => { const set = sets.find((s) => brief.id === `${s.id}-${brief.localId}`); return set ? [{ brief, set }] : []; });
  } else {
    // No printed total: the set's name has to say which card it is.
    const scored = sets.map((set) => ({ set, n: setScore(set.name, line) })).filter((s) => s.n >= 0.5).sort((a, b) => b.n - a.n).slice(0, 8);
    const lone = /(?:^|\s)#?(\d{1,3})(?=\s|,|$)/.exec(text)?.[1];
    found = (await cardsIn(scored.map((s) => s.set))).filter(({ brief }) => nameScore(brief.name, line) !== null && (!lone || sameNumber(brief.localId, lone)));
    // Unown and similar: the letter is the number.
    const lettered = found.filter(({ brief }) => /^[A-Z!?]$/i.test(brief.localId) && line.has(brief.localId.toLowerCase()));
    if (lettered.length) found = lettered;
  }

  const named = found.map((f) => ({ ...f, name: nameScore(f.brief.name, line), inSet: setScore(f.set.name, line) }));
  const right = named.filter((f) => f.name !== null);
  if (found.length && !right.length) {
    // The number exists but under another name: a typo, or the wrong number.
    const options = (await Promise.all(named.sort((a, b) => b.inSet - a.inSet).slice(0, MAX_OPTIONS).map((f) => getPokemonCard(f.brief.id)))).filter((c): c is CardResult => c !== null);
    return finish(options, text, "english", line.size ? "The number fits but the name doesn't" : options.length > 1 ? "More than one card has this number" : "");
  }
  if (right.length) {
    const bestName = Math.max(...right.map((f) => f.name!));
    const close = right.filter((f) => f.name === bestName).sort((a, b) => b.inSet - a.inSet);
    const best = close.filter((f) => f.inSet === close[0].inSet);
    const cards = (await Promise.all((best.length === 1 ? best : close).slice(0, MAX_OPTIONS).map((f) => getPokemonCard(f.brief.id)))).filter((c): c is CardResult => c !== null);
    return finish(cards, text, "english", doubt);
  }
  if (slash || code) return none("No card has that number. Check it against the card.");
  return finish(await searchPokemon(text.replace(/[,()]/g, " ")), text, "english", "Add the card number to be sure");
}

async function matchOnePiece(text: string): Promise<LineMatch> {
  const language = /\b(?:japanese|jpn?)\b/i.test(text) ? "japanese" : "english";
  const id = OP_ID.exec(text)?.[0];
  const cards = await searchOnePiece(id ?? text.replace(/\bone\s*piece\b|\b(?:japanese|english|jpn?|eng?)\b/gi, " ").replace(/\s+/g, " ").trim());
  if (!cards.length) return none(id ? `No card has the number ${id.toUpperCase()}.` : "No card found. Add the number printed on it, like OP05-119.");
  // "Luffy" is enough for Monkey.D.Luffy.
  const line = new Set(wordsOf(text));
  const named = id ? cards.some((c) => wordsOf(c.name).some((w) => w.length > 2 && line.has(w))) || !/\p{L}{3}/u.test(text.replace(OP_ID, " ")) : true;
  return finish(cards, text, language, !id ? "Add the card number to be sure" : named ? "" : "The number fits but the name doesn't");
}

export async function matchLine(input: string): Promise<LineMatch> {
  const text = input.replace(/\s+/g, " ").trim().slice(0, 160);
  if (text.length < 2) return none("Nothing to match.");
  if (/\bworlds?\b.*\bdecks?\b|\bworld championships?\b/i.test(text)) return none("World Championship deck copy: normal card prices don't apply to it.");
  const game: Game = OP_ID.test(text) || /\bone\s*piece\b/i.test(text) ? "onepiece" : "pokemon";
  if (game === "onepiece") return matchOnePiece(text);
  if (/\b(?:japanese|jpn|korean|chinese|german|french|italian|spanish|portuguese)\b/i.test(text)) return none("Only English Pokémon cards can be priced for now.");
  const pokemon = await matchPokemon(text);
  // No number and no Pokémon by that name: it may be a One Piece card.
  if (pokemon.status === "none" && !SLASH.test(text)) {
    const other = await matchOnePiece(text).catch(() => null);
    if (other && other.status !== "none") return other;
  }
  return pokemon;
}
