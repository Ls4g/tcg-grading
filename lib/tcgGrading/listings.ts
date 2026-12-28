// Turning eBay sold-listing titles into graded price evidence for ONE card.
//
// Pure functions only -- no network -- so the rules can be tested against real
// titles (scripts/test-tcg-grading.mjs).
//
// The hard part is not reading "PSA 10". It is that one card number covers
// cards worth wildly different amounts: OP01-120 Shanks sells for ~$50 in a
// PSA 10 slab as the base SEC and ~$4,500 as the Manga alt art; Charizard
// 4/102 is Base Set, Shadowless, 1st Edition, or a Celebrations reprint. So
// every listing is checked against the exact version the user picked, and
// anything that cannot be placed confidently is excluded *with a reason* that
// the user can see, rather than quietly averaged in.

export type Game = "pokemon" | "onepiece";

export const COMPANIES = ["PSA", "CGC", "BGS", "SGC", "TAG", "ACE"] as const;
export type Company = (typeof COMPANIES)[number];

export type SoldRow = {
  itemId?: string | null;
  title?: string | null;
  url?: string | null;
  endedAt?: string | null;
  soldPrice?: string | number | null;
  soldPriceMax?: string | number | null;
  soldCurrency?: string | null;
  isBestOfferAccepted?: boolean | null;
  /** Listing photo, so a person can spot a mislabelled version. */
  imageUrl?: string | null;
  /** Set when soldPrice is the accepted Best Offer, not the asking price. */
  bestOfferPaid?: boolean | null;
  askingPrice?: string | number | null;
  /** CompSniper's status for a Best Offer price it hasn't returned: "pending" may still be found (free re-check). */
  offerStatus?: string | null;
  /** When the free Best Offer re-check last asked about this row. */
  offerCheckedAt?: string | null;
  /** Where the item shipped from, as the marketplace shows it. */
  location?: string | null;
  /** From CompSniper's 12-month sold history rather than the 90-day search. */
  fromHistory?: boolean | null;
  /** The history gives UK prices in USD; set when we converted back at the sale-date rate. */
  convertedFrom?: string | null;
  /** "alt": a sale from Alt's per-card record (see altSales.ts), not an eBay title we read. */
  source?: "alt" | null;
  /** Alt only: where it sold (eBay, Goldin, PWCC...) and how (auction, best_offer, buy_it_now). */
  venue?: string | null;
  saleType?: string | null;
  /** Alt only: the slab as Alt recorded it ("PSA", "10"), or "Raw". */
  altGrader?: string | null;
  altGrade?: string | null;
  /** Alt only: Alt's reason for leaving the sale out of its own value (RELISTED, NOT_PAID...). */
  altSkipped?: string | null;
  altAutograph?: boolean | null;
  /** Alt only: Alt's page for the card, where the sale can be checked if the eBay link now shows a relist. */
  altCardUrl?: string | null;
};

/** What the listing has to match. Built server-side from the card record. */
export type CardTarget = {
  game: Game;
  name: string;
  /** Pokémon: "4/102" style number check. One Piece: card id such as "OP01-120". */
  number: string;
  printedTotal?: number | null;
  /** Variant tags the listing MUST carry (and only these from the premium families). */
  variantTags: string[];
  /** Language the user's copy is in. */
  language: "english" | "japanese";
  /** Words the title must contain (typed "other version"). */
  mustMention?: string[];
  /** Currency the market's sales are in; anything else is left out. Default USD. */
  currency?: string;
  /** The card's printed rarity code (One Piece: SEC, SR, R...), to catch fakes sold as another rarity. */
  rarity?: string | null;
  /** Promo version: the title must contain at least one of these words (see cards.ts identityWordsFor). */
  identityWords?: string[];
  /** Other promo versions of this number; a title with all of one's words is that version. */
  otherVersions?: Array<{ label: string; words: string[] }>;
  /** Pokémon Black Star promos: numbered without a set total, so titles say "#056" or "SVP 056". Holds the prefix ("SVP", "SWSH", or ""). */
  promoPrefix?: string | null;
  /** Tournament prize level, when one event pack has several (One Piece). */
  placing?: Placing | null;
  /** Pokémon: this version is the holo print, so a "non holo" title is a cheaper card. */
  holo?: boolean;
  /** Tags a title may carry that don't make it another version of this card. */
  looseTags?: string[];
  /** Ungraded US price of this version, and the versions of the card worth far more (One Piece). */
  rawUsd?: number | null;
  pricier?: PricierVersion[];
};

export type Placing = "Winner" | "Finalist" | "Participant";

const PLACINGS: Array<[Placing, RegExp]> = [
  ["Finalist", /\b(?:finalist|runner[\s-]*up)\b/i],
  ["Winner", /\b(?:winner|champion)\b/i],
  ["Participant", /\bparticipa(?:nt|tion)\b/i],
];

/** The prize level a title or card name states, or null. */
export function placingIn(text: string): Placing | null {
  return PLACINGS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

export type PricierVersion = { label: string; rawUsd: number };

export type Grade = { company: Company; grade: number; label: string };

export type ListingVerdict = {
  title: string;
  url: string | null;
  soldDate: string | null;
  price: number | null;
  grade: Grade | null;
  /** Slab certification number when the title shows one. */
  cert: string | null;
  imageUrl: string | null;
  /** True when price is the accepted Best Offer (asking price was higher). */
  bestOffer: boolean;
  /** Older than the 90-day window, counted only because its grade had too few recent sales. */
  older?: boolean;
  /** Price converted back to this market's currency (see SoldRow.convertedFrom), so it is approximate. */
  converted?: boolean;
  /** "Alt" when the sale came from Alt's record of this card (grade from Alt, not from a title). */
  source?: "Alt";
  /** Alt only: where it sold (eBay, Goldin, PWCC...), and Alt's page for the card. */
  venue?: string;
  altCardUrl?: string;
  used: boolean;
  reason: string;
};

const GRADE_NUM = "(10|[1-9](?:\\.5)?)";
const COMPANY_WORDS: Record<Company, string> = {
  PSA: "PSA",
  CGC: "CGC",
  BGS: "BGS|BECKETT",
  SGC: "SGC",
  TAG: "TAG",
  ACE: "ACE",
};
// Words a seller puts between the company and the number: "CGC Pristine 10",
// "BGS 9.5 Gem Mint", "PSA Gem Mint 10", "TAG graded 9".
const GAP = "(?:\\s*(?:pristine|perfect|gem\\s*mint|gem|mint|gm|nm|black\\s*label|gold\\s*label|graded|grade|universal|label)\\s*)*";

// ACE is also Portgas D. Ace, and "Ace Spec" Pokémon cards. Live check, 24 Dec
// 2026: all 132 readable OP02-013 slabs were rejected as "more than one grading
// company". So ACE needs its own grade after it, or, when no other company is
// named, a grade before it or the word grading.
const NOT_A_NAME = "(?<!\\bD[.\\s]{1,3})(?<!\\bPortgas\\s+)";
const ACE_THEN_GRADE = new RegExp(`${NOT_A_NAME}\\bACE(?![a-z])[\\s:#-]*${GAP}[\\s:#-]*${GRADE_NUM}(?![\\d./])`, "i");
const ACE_ALONE = new RegExp(`${NOT_A_NAME}(?:(?<![\\d./])${GRADE_NUM}\\s*${GAP}\\s*(?:by\\s*)?\\bACE(?![a-z])|\\bACE\\s+grad)`, "i");

function companiesIn(title: string): Company[] {
  const others = COMPANIES.filter((company) => company !== "ACE" && new RegExp(`\\b(?:${COMPANY_WORDS[company]})(?![a-z])`, "i").test(title));
  const ace = ACE_THEN_GRADE.test(title) || (!others.length && ACE_ALONE.test(title));
  return ace ? [...others, "ACE"] : others;
}

/** The slab in a title, or null when there isn't exactly one readable grade. */
export function parseGrade(title: string): Grade | null {
  const companies = companiesIn(title);
  if (companies.length !== 1) return null;
  const company = companies[0];
  const word = COMPANY_WORDS[company];
  const after = new RegExp(`\\b(?:${word})(?![a-z])[\\s:#-]*${GAP}[\\s:#-]*${GRADE_NUM}(?![\\d./])`, "i").exec(title);
  const before = new RegExp(`(?<![\\d./])${GRADE_NUM}\\s*${GAP}\\s*(?:by\\s*)?\\b(?:${word})(?![a-z])`, "i").exec(title);
  const value = after?.[1] ?? before?.[1];
  if (!value) return null;
  const grade = Number(value);
  let label = `${company} ${value}`;
  // These are separate markets with very different prices from a plain 10.
  if (grade === 10 && company === "CGC" && /pristine/i.test(title)) label = "CGC 10 Pristine";
  if (grade === 10 && company === "BGS" && /black\s*label/i.test(title)) label = "BGS 10 Black Label";
  return { company, grade, label };
}

// Cert numbers: PSA 8 digits, SGC 7-8, BGS 10, CGC 10 (sometimes 7-3 with a
// dash). Anything shorter collides with card numbers and years.
const CERT = /(?:\bcert(?:ification|ificate)?\.?\s*(?:no\.?|number|#)?\s*[:#]?\s*|#\s?)?\b(\d{7}-\d{3}|\d{8,10})\b/i;

/** The slab's cert number in a title, or null. */
export function parseCert(title: string): string | null {
  const match = CERT.exec(title);
  return match ? match[1].replace("-", "") : null;
}

// Titles that aren't a single, graded, ordinary copy of a card.
const NOT_A_GRADED_COPY: Array<[RegExp, string]> = [
  [/\b(?:pre-?grade|contender|candidate|ready\s+(?:to|for)\s+grad\w*|send\s+(?:to|for)\s+grad\w*|potential|gradable)\b/i, "not graded (a 'contender'/pregrade raw card)"],
  [/\b(?:ungraded|not\s+graded|raw)\b/i, "raw card mentioning a grader"],
  [/\b(?:lot|bundle|set\s+of|x\s?[2-9]\b|[2-9]\s?x\b|cards?\s+lot)\b/i, "multi-card lot"],
  [/\b(?:proxy|custom|orica|fan\s*art|fake|replica|metal\s+card|gold\s+card)\b/i, "not a genuine card"],
  [/\b(?:signed|autograph\w*|auto(?:\s+\d+)?)\b/i, "signed copy (separate market)"],
  [/\b(?:serial(?:ized|ised)?|top\s+prize|numbered\s*\/|\/\d+\s*serial)\b/i, "serialized prize card (separate market)"],
  [/\b(?:empty|slab\s+only|case\s+only|label\s+only|no\s+card)\b/i, "empty slab or label"],
  [/\b(?:miscut|misprint|error|off-?center\s+error|crimp)\b/i, "error card (separate market)"],
];

// Raw (ungraded) copies: what is not a single card, and conditions that
// aren't near mint. Found in a live eBay raw search for Umbreon VMAX 215/203
// (stickers, a rug, a blanket, binder inserts, fan art, a 'Damaged' copy).
// "Legendary Collection" and similar are sets and products, not a collection for sale:
// the bare word refused nearly every raw Legendary Collection sale (28 Dec 2026).
const NOT_A_SINGLE_CARD: Array<[RegExp, string]> = [
  [/\b(?:lot|bundle|set\s+of|x\s?[2-9]\b|[2-9]\s?x\b|cards?\s+lot|(?<!\b(?:legendary|classic|premium|special|trainer|figure|unown)\s+)collection(?!\s+card))\b/i, "multi-card lot"],
  [/\b(?:prox+y+|custom|orica|fan\s*art|fake|replica|metal\s+card|gold\s+card|reprint\s+card|novelty|collection\s+card|collectors?\s+card\s+(?:copy|art)|unofficial)\b/i, "not a genuine card"],
  [/\b(?:sticker|decal|rug|carpet|blanket|plush|poster|art\s+print|canvas|framed|frame|binder|insert|sleeves?|playmat|play\s+mat|figure|figurine|key\s*chain|keyring|pin\s+badge|magnet|mug|t-?shirt|hoodie|phone\s+case|card\s+case|display\s+case|stand|acrylic|coin|code\s+card|online\s+code|digital|jumbo|oversized|coaster|puzzle|lamp|light\s*box|empty|wrapper|booster\s+(?:pack|box)|sealed|etb|tin)\b/i, "not a single card (merchandise, accessory or sealed product)"],
  [/\b(?:signed|autograph\w*)\b/i, "signed copy (separate market)"],
  [/\b(?:serial(?:ized|ised)?|top\s+prize)\b/i, "serialized prize card (separate market)"],
  [/\b(?:miscut|misprint|error|crimp)\b/i, "error card (separate market)"],
];
const RAW_CONDITION_CODES = /(?:^|[\s([/-])(?:LP|MP|HP|DMG|PL)(?=$|[\s)\]/,.-])/;
const RAW_NOT_NEAR_MINT = /\b(?:damaged|dmg|heavily\s+played|moderately\s+played|lightly\s+played|played|poor\s+condition|crease[sd]?|bent|water\s+damage|torn|ripped|dented|scratche?d?|whitening|please\s+read|read\s+description|as\s+is)\b/i;

export const OTHER_LANGUAGES = /\b(?:chinese|simplified|traditional|chn|korean|kor|german|deutsch|ger|deu|french|fran[cç]ais|fra|italian|italiano|ita|spanish|espa[nñ]ol|spa|esp|portuguese|por|thai|indonesian)\b/i;
export const JAPANESE = /\b(?:japanese|japan|jpn|jp|jap|japon)\b/i;
export const ENGLISH = /\b(?:english|eng|en)\b/i;

// Variant families. A listing carrying a family tag the chosen card doesn't
// have (or missing one it does) is a different card for pricing purposes.
const POKEMON_TAGS: Array<[string, RegExp]> = [
  ["1st-edition", /\b(?:1st|first)\s*(?:ed(?:ition)?|ed\.)\b|\b1st\b/i],
  ["shadowless", /\bshadow\s*less\b/i],
  ["reverse-holo", /\b(?:reverse|rev)\s*holo\b|\brh\b/i],
  // Reprints that keep the original number.
  // "Prismatic Evolutions" is a new set, not the 2016 Evolutions reprints.
  ["reprint", /\b(?:celebrations?|classic\s+collection|anniversary|25th|30th|(?<!prismatic\s)evolutions|reprint|first\s+partner)\b/i],
  // Parallel foils of modern sets, worth many times the plain card.
  ["master-ball", /\bmaster\s*ball\b/i],
  ["poke-ball", /\bpok[eé]\s*ball\b/i],
  ["friend-ball", /\bfriend\s*ball\b/i],
  ["love-ball", /\blove\s*ball\b/i],
  ["quick-ball", /\bquick\s*ball\b/i],
  ["dusk-ball", /\bdusk\s*ball\b/i],
  ["energy-pattern", /\benergy\s+(?:symbol|pattern)\b/i],
  // Not "Team Rocket Holo": that is every holo in the 2000 Team Rocket set.
  ["rocket-pattern", /\brocket\s+(?:pattern|reverse)\b/i],
  // Event copies: the same number, but a staff or prize stamp makes it a different market
  // (26 Dec 2026, Champions Festival SM78 in PSA 8: Staff $381, Champion $10,000).
  ["staff", /\bstaff\b/i],
  ["prize", /\bchampion\b(?!['’]s)|\bfinalist\b|\btop\s+(?:4|8|16|32|64|four|eight|sixteen|thirty[\s-]*two)\b/i],
];
/** Pokémon parallel foils. Sellers also call them "reverse holo". */
export const POKEMON_PATTERNS = ["master-ball", "poke-ball", "friend-ball", "love-ball", "quick-ball", "dusk-ball", "energy-pattern", "rocket-pattern"];

const ONE_PIECE_TAGS: Array<[string, RegExp]> = [
  ["manga", /\b(?:manga|comic)\b/i],
  // The tier above a normal alt art: "Super Alt Art", "Super Parallel", "Super
  // Leader Alternate Art" (sold titles, Saint Gunko OP18-065, 24 Dec 2026: $3,600
  // in PSA 10). "Super Rare Alternate Art" is only a rarity plus an alt art.
  ["super-alt", /\bsuper[\s-]*(?:leader[\s-]*)?(?:alt\b|alternat\w*|parallel)/i],
  ["sp", /\bSP\b|\b[Ss]pecial\s+(?:[Cc]ard|[Aa]rt|[Rr]are)\b|\bSPECIAL\s+(?:CARD|ART|RARE)\b/],
  ["wanted", /\bwanted\b/i],
  ["prb", /\bprb(?:\s*-?\s*0?\d)?\b|\bpremium\s+booster\b|\bthe\s+best\b/i],
  ["alt-art", /\b(?:alt(?:ernate|ernative|\.)?\s*art|parallel|AA|par)\b/i],
  // Promo / event sets. One-directional: a promo listing is excluded from a
  // regular version, but a promo version doesn't need sellers to say "promo".
  ["promo", /\b(?:promo(?:tion)?s?|anniversary\s+set|2nd\s+anniversary|treasure\s+campaign)\b/i],
  ["foil-variant", /\b(?:jolly\s+roger|pirate\s+foil|textured|full\s+art|box\s+topper|treasure|gold(?!\s*label)|silver|spr|tr)\b/i],
];

export function variantTagsIn(game: Game, title: string): string[] {
  const families = game === "pokemon" ? POKEMON_TAGS : ONE_PIECE_TAGS;
  const tags = families.filter(([, pattern]) => pattern.test(title)).map(([tag]) => tag);
  // Every Base Set 1st Edition is also shadowless; sellers often say both.
  if (game === "pokemon" && tags.some((tag) => POKEMON_PATTERNS.includes(tag))) return tags.filter((tag) => tag !== "reverse-holo");
  if (game === "pokemon" && tags.includes("1st-edition")) return tags.filter((tag) => tag !== "shadowless");
  // A Manga or SP card is also an alt art -- sellers write both.
  // Manga is the top tier; sellers sometimes also call it "SP".
  if (game === "onepiece" && tags.includes("manga")) return tags.filter((tag) => tag !== "alt-art" && tag !== "sp" && tag !== "super-alt");
  if (game === "onepiece" && tags.includes("super-alt")) return tags.filter((tag) => tag !== "alt-art");
  if (game === "onepiece" && (tags.includes("sp") || tags.includes("wanted"))) {
    return tags.filter((tag) => tag !== "alt-art");
  }
  return tags;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Does the title name this card's number? Without it, it may be any print. */
export function mentionsCardNumber(target: CardTarget, title: string): boolean {
  if (target.game === "onepiece") {
    const match = /^([A-Z]+)(\d+)-(\d+)$/i.exec(target.number);
    if (!match) return new RegExp(`\\b${escapeRegExp(target.number)}\\b`, "i").test(title);
    const [, prefix, setNo, cardNo] = match;
    // OP01-120, OP1-120, OP01 120, OP01 #120, OP01-#120
    return new RegExp(`\\b${prefix}\\s*0*${Number(setNo)}\\s*[-#\\s]*\\s*#?0*${Number(cardNo)}\\b`, "i").test(title);
  }
  if (target.promoPrefix != null) return mentionsPromoNumber(target, title);
  const numeric = /^\d+$/.test(target.number);
  if (numeric && target.printedTotal) {
    return new RegExp(`(?<![\\d])0*${Number(target.number)}\\s*/\\s*0*${target.printedTotal}(?![\\d])`).test(title);
  }
  // Promo / gallery numbers like SWSH050, TG05, SV049.
  return new RegExp(`\\b${escapeRegExp(target.number)}\\b`, "i").test(title);
}

const PROMO_WORDS = /\b(?:promos?|promotional|svp|mep|black\s*star|bsp)\b/i;

// Every era has its own promos numbered from 1, so "#050" in a Sword & Shield title isn't SVP 050.
const PROMO_ERAS: Record<string, RegExp> = {
  SVP: /\b(?:svp?|scarlet)\b/i,
  MEP: /\b(?:mep|mega\s+evolution)\b/i,
  SWSH: /\b(?:swsh|sword)\b/i,
  SM: /\bsm\b|\bsun\s*(?:&|and)\s*moon\b/i,
  XY: /\bxy\b/i,
  BW: /\bbw\b|\bblack\s*(?:&|and)\s*white\b/i,
};

/**
 * Black Star promos have no set total, and slabs print only "#056" (26 Dec
 * 2026: all 240 Charizard ex SVP 056 sales were refused for not saying 56/225).
 * With its prefix the number is enough. Alone it could be another set's card,
 * so the title must also say promo, unless the name is long enough to be unique.
 */
function mentionsPromoNumber(target: CardTarget, title: string): boolean {
  const number = Number(target.number);
  if (target.promoPrefix && new RegExp(`\\b${target.promoPrefix}\\s*(?:EN)?\\s*[-#]?\\s*0*${number}(?!\\d)`, "i").test(title)) return true;
  // A small number on its own is more likely the grade, so it needs a "#" or its zeros.
  const alone = number > 10 ? `#?\\s?0*${number}` : `(?:#\\s?0*|0+)${number}`;
  if (!new RegExp(`(?<![\\d./#-])${alone}(?!\\d|\\.\\d|\\s*/\\s*\\d)`).test(title)) return false;
  const eras = Object.keys(PROMO_ERAS).filter((era) => PROMO_ERAS[era].test(title));
  if (eras.length && !eras.includes(target.promoPrefix ?? "")) return false;
  return PROMO_WORDS.test(title) || nameWords(target.name).length >= 3;
}

export function nameWords(name: string) {
  return name
    .replace(/\(.*?\)/g, " ")
    .replace(/\s+-\s+.*$/, " ")
    .split(/[^\p{L}\p{N}']+/u)
    .map((word) => word.replace(/['’]s$/i, "").toLowerCase())
    .filter((word) => word.length > 1 && !["ex", "gx", "v", "vmax", "vstar", "with"].includes(word));
}

function toNumber(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(String(value).replace(/[^0-9.]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

// Tags a version can have without sellers saying so (see "promo" above).
const ONE_WAY_TAGS = new Set(["promo"]);

/**
 * A One Piece set code in the title other than the card's own (OP09 on an
 * OP05 card) means a reprint in that set, e.g. Wanted Poster / SP reprints.
 * Skipped for versions that ARE those reprints; PRB is handled by its tag.
 */
function otherSetCode(target: CardTarget, title: string): string | null {
  if (target.variantTags.some((tag) => tag === "wanted" || tag === "sp" || tag === "promo")) return null;
  const own = /^([A-Z]+)(\d+)-/i.exec(target.number);
  if (!own) return null;
  const ownSet = `${own[1].toUpperCase()}${Number(own[2])}`;
  for (const match of title.matchAll(/\b(OP|EB|ST)\s*-?\s*0*(\d{1,2})(?!\s*-\s*\d{3}|\d)/gi)) {
    const code = `${match[1].toUpperCase()}${Number(match[2])}`;
    if (code !== ownSet) return `${match[1].toUpperCase()}${match[2].padStart(2, "0")}`;
  }
  return null;
}

/** One Piece: a SEC card sold as "SR" (or the reverse) is a fake or a different card. */
function oppositeRarity(target: CardTarget, title: string): string | null {
  if (target.game !== "onepiece" || !target.rarity) return null;
  const rarity = target.rarity.toUpperCase();
  const saysSR = /\bSR\b|\bsuper\s+rare\b/i.test(title);
  const saysSEC = /\bSEC\b|\bSCR\b|\bsecret\s+rare\b/i.test(title);
  if (rarity === "SEC" && saysSR && !saysSEC) return "SR (Super Rare)";
  if (rarity === "SR" && saysSEC && !saysSR) return "SEC (Secret Rare)";
  return null;
}

/**
 * One sold listing against one card version. `graded` (default) keeps only
 * slabs with a readable company + grade; `raw` keeps only ungraded single
 * near-mint copies, for the card's ungraded value.
 */
/** How far back saved history may fill in a grade with too few recent sales. */
export const OLDER_SALES_DAYS = 365;
const MIN_RECENT_PER_GRADE = 3;

/**
 * Sales older than recentSince are only counted when their grade has fewer
 * than 3 recent sales, and only back to olderSince; they are marked older.
 * Anything else outside the window is kept in history but not counted.
 */
export function applySaleWindow(verdicts: ListingVerdict[], recentSince: string, olderSince: string, recentDays: number): ListingVerdict[] {
  const recent = new Map<string, number>();
  for (const v of verdicts) {
    if (v.used && v.grade && v.soldDate && v.soldDate >= recentSince) recent.set(v.grade.label, (recent.get(v.grade.label) ?? 0) + 1);
  }
  return verdicts.map((v) => {
    if (!v.used || !v.soldDate || v.soldDate >= recentSince) return v;
    if (v.soldDate < olderSince) return { ...v, used: false, reason: `older than ${OLDER_SALES_DAYS} days (kept in history)` };
    if (v.grade && (recent.get(v.grade.label) ?? 0) < MIN_RECENT_PER_GRADE) return { ...v, older: true };
    return { ...v, used: false, reason: `older than ${recentDays} days, and this grade has enough recent sales` };
  });
}

// Alt skip reasons, in words (Alt leaves these out of its own value too).
const ALT_SKIPPED: Record<string, string> = {
  RELISTED: "relisted after the sale (the sale likely fell through)",
  NOT_PAID: "buyer didn't pay",
  LISTING_PRICE: "only the listing price is known, not the price paid",
  PENDING: "sale not confirmed yet",
};

/**
 * Alt's grader + grade -> our grade. Alt writes Black Label and Pristine as
 * 10.5: on Umbreon VMAX 215 (14 Dec 2026) BGS 10.5 had a population of 142
 * against 770 BGS 10s, and CGC 10.5 sold at a median $3,600 against $2,465
 * for CGC 10 -- the pattern of Black Label / Pristine, not a plain 10.
 */
export function altGradeOf(grader: string | null | undefined, grade: string | null | undefined): Grade | null {
  const company = COMPANIES.find((c) => c === (grader ?? "").toUpperCase());
  const value = Number(grade);
  if (!company || !Number.isFinite(value)) return null;
  if (value === 10.5 && company === "BGS") return { company, grade: 10, label: "BGS 10 Black Label" };
  if (value === 10.5 && company === "CGC") return { company, grade: 10, label: "CGC 10 Pristine" };
  if (value < 1 || value > 10 || (value * 2) % 1 !== 0) return null;
  return { company, grade: value, label: `${company} ${value}` };
}

/**
 * A sale from Alt's record of one card. The version was checked once, when
 * the Alt card was chosen (altSales.ts), so the title rules don't apply; what
 * is checked here is the sale itself.
 */
// Never judged too high below this multiple of the ungraded price...
const FAR_ABOVE_RAW = 50;
// ...counting cheap cards as at least $2: a slab costs more than the card in it.
const RAW_FLOOR_USD = 2;
// Black Labels and Pristines really do sell for several times a plain 10.
const TOP_LABEL_ALLOWANCE = 3;

/**
 * A slab sold for what a much pricier version of the same card is worth, by a
 * seller who didn't say which version it was (24 Dec 2026: "Saint Gunko
 * OP18-065 SR BGS 10", $4,068, matched the $0.41 base card; it has a $2,452
 * super alt art). Both must hold: 50x+ this version's ungraded price, and at
 * least half the ungraded price of the pricier version. Works from the first
 * sale, unlike dropPriceOutliers. One Piece only: vintage Pokémon commons
 * genuinely reach 100x in a 10. US prices are used as they are in the UK,
 * which only makes the check a little more lenient there.
 */
export function pricierVersionSold(target: CardTarget, price: number, grade: Grade | null): PricierVersion | null {
  if (!target.rawUsd || !target.pricier?.length) return null;
  const allowance = /Black Label|Pristine/.test(grade?.label ?? "") ? TOP_LABEL_ALLOWANCE : 1;
  if (price < Math.max(target.rawUsd, RAW_FLOOR_USD) * FAR_ABOVE_RAW * allowance) return null;
  const fits = target.pricier.filter((version) => price >= version.rawUsd * 0.5);
  return fits.length ? fits.reduce((a, b) => (b.rawUsd > a.rawUsd ? b : a)) : null;
}

const pricierReason = (version: PricierVersion) => `price is far too high for this version; likely a pricier version (such as ${version.label}) that the title doesn't name`;

function judgeAltRow(target: CardTarget, row: SoldRow, mode: "graded" | "raw"): ListingVerdict {
  const price = toNumber(row.soldPrice);
  const grade = altGradeOf(row.altGrader, row.altGrade);
  const base = {
    title: (row.title ?? "").trim(), url: row.url ?? null, soldDate: row.endedAt ? row.endedAt.slice(0, 10) : null,
    price, grade, cert: null, imageUrl: null, bestOffer: Boolean(row.bestOfferPaid), source: "Alt" as const,
    ...(row.venue ? { venue: row.venue } : {}),
    ...(row.altCardUrl ? { altCardUrl: row.altCardUrl } : {}),
  };
  const reject = (reason: string): ListingVerdict => ({ ...base, used: false, reason });
  if (mode === "raw") return reject("Alt sales are only used for graded prices");
  if (!row.url) return reject("no link to the original sale");
  if (price === null) return reject("no sold price");
  const currency = (target.currency ?? "USD").toUpperCase();
  if ((row.soldCurrency ?? "").toUpperCase() !== currency) return reject(`priced in ${row.soldCurrency}, not ${currency}`);
  if (row.altSkipped) return reject(ALT_SKIPPED[row.altSkipped] ?? `Alt left it out (${row.altSkipped.toLowerCase()})`);
  if (row.altAutograph) return reject("signed copy (separate market)");
  if (!grade) return reject((row.altGrader ?? "").toLowerCase() === "raw" ? "ungraded copy" : `grade not usable (${row.altGrader ?? "?"} ${row.altGrade ?? ""})`.trim());
  const pricier = pricierVersionSold(target, price, grade);
  if (pricier) return reject(pricierReason(pricier));
  return { ...base, used: true, reason: "matches (Alt record of this card)" };
}

export function judgeListing(target: CardTarget, row: SoldRow, mode: "graded" | "raw" = "graded"): ListingVerdict {
  if (row.source === "alt") return judgeAltRow(target, row, mode);
  const title = (row.title ?? "").trim();
  const price = toNumber(row.soldPrice);
  const base = {
    title,
    url: row.url ?? null,
    soldDate: row.endedAt ? row.endedAt.slice(0, 10) : null,
    price,
    grade: parseGrade(title),
    cert: parseCert(title),
    imageUrl: row.imageUrl ?? null,
    bestOffer: Boolean(row.bestOfferPaid),
    ...(row.convertedFrom ? { converted: true } : {}),
  };
  const reject = (reason: string): ListingVerdict => ({ ...base, used: false, reason });

  if (!title) return reject("no title");
  if (!row.url) return reject("no link to the original listing");
  if (price === null) return reject("no sold price");
  const currency = (target.currency ?? "USD").toUpperCase();
  if ((row.soldCurrency ?? currency).toUpperCase() !== currency) return reject(`priced in ${row.soldCurrency}, not ${currency}`);
  const max = toNumber(row.soldPriceMax);
  if (max !== null && max !== price) return reject("multi-variation listing; the sold variation is unclear");
  if (row.isBestOfferAccepted) return reject("best offer accepted; the real price paid is hidden");
  if (row.altSkipped) return reject(`Alt's record of this sale: ${ALT_SKIPPED[row.altSkipped] ?? row.altSkipped.toLowerCase()}`);

  if (mode === "raw") {
    for (const [pattern, reason] of NOT_A_SINGLE_CARD) {
      if (pattern.test(title)) return reject(reason);
    }
    if (base.grade || companiesIn(title).length || /\b(?:graded|slab(?:bed)?)\b/i.test(title)) {
      return reject("names a grading company (graded, or sold as a grading candidate)");
    }
    if (RAW_NOT_NEAR_MINT.test(title) || RAW_CONDITION_CODES.test(title)) return reject("damaged, played or 'read description' (the ungraded value is for near-mint copies)");
    // Ungraded copies shipped from China / Hong Kong are mostly counterfeits of
    // chase cards (live check, OP05-119 alt art: "Collection Card" at $17.99).
    if (/\b(?:china|hong\s*kong)\b/i.test(row.location ?? "")) return reject("ungraded copy shipped from China / Hong Kong (high counterfeit risk)");
    // A copy shipped from Japan with no English marker is almost always the Japanese print.
    if (target.language === "english" && /\bjapan\b/i.test(row.location ?? "") && !ENGLISH.test(title)) return reject("shipped from Japan without saying English (likely the Japanese print)");
    const rarityConflict = oppositeRarity(target, title);
    if (rarityConflict) return reject(`listing says ${rarityConflict}, but this card is ${target.rarity} (likely a fake or a different card)`);
  } else {
    for (const [pattern, reason] of NOT_A_GRADED_COPY) {
      if (pattern.test(title)) return reject(reason);
    }
    if (companiesIn(title).length > 1) return reject("names more than one grading company");
    if (!base.grade) return reject("no readable grading company + grade");
  }

  const words = nameWords(target.name);
  const lower = title.toLowerCase().replace(/\bgray\b/g, "grey");
  if (words.length && !words.every((word) => lower.includes(word))) return reject("card name doesn't match");
  if (!mentionsCardNumber(target, title)) return reject(`doesn't show card number ${target.number}`);
  const unmentioned = (target.mustMention ?? []).filter((word) => !lower.includes(word));
  if (unmentioned.length) return reject(`doesn't mention "${unmentioned.join('", "')}"`);
  const hasWord = (word: string) => new RegExp(`\\b${escapeRegExp(word)}`, "i").test(title);
  const otherVersion = (target.otherVersions ?? []).find((v) => v.words.every(hasWord));
  if (otherVersion) return reject(`names another version of this card (${otherVersion.label})`);
  // All of a version's words (2 of them when it has 3+): "day" alone also
  // matched "Three Captains Rare Day" and "One Piece Day 24" (live, ST10-006).
  const identity = target.identityWords ?? [];
  if (identity.length && identity.filter(hasWord).length < Math.min(identity.length, 2)) {
    return reject(`doesn't name this version (needs "${identity.join('" and "')}"${identity.length > 2 ? ", at least 2" : ""})`);
  }

  // An event pack's Winner, Finalist and Participant copies are worth very different
  // amounts. A title that names none is taken as the ordinary (Participant) one.
  if (target.placing) {
    const named = placingIn(title);
    if (named ? named !== target.placing : target.placing !== "Participant") {
      return reject(named ? `different prize level (listing says ${named})` : `doesn't say ${target.placing}, so it may be a cheaper prize level`);
    }
  }

  if (OTHER_LANGUAGES.test(title)) return reject("different language");
  const isJapanese = JAPANESE.test(title) && !ENGLISH.test(title);
  if (target.language === "english" && isJapanese) return reject("Japanese copy");
  if (target.language === "japanese" && !JAPANESE.test(title)) return reject("not marked as Japanese");

  if (target.holo && /\bnon[\s-]*holo/i.test(title)) return reject("different version (listing says non-holo)");
  const tags = variantTagsIn(target.game, title);
  const missing = target.variantTags.filter((tag) => !tags.includes(tag) && !ONE_WAY_TAGS.has(tag));
  // A trainer card called "Master Ball" isn't a Master Ball foil.
  const inName = target.game === "pokemon" ? variantTagsIn("pokemon", target.name) : [];
  const extra = tags.filter((tag) => !target.variantTags.includes(tag) && !target.looseTags?.includes(tag) && !inName.includes(tag));
  const otherSet = target.game === "onepiece" ? otherSetCode(target, title) : null;
  if (otherSet) return reject(`different version (listing names set ${otherSet}, a reprint or promo set)`);
  if (missing.length || extra.length) {
    const parts = [
      extra.length ? `listing is ${extra.join(", ")}` : "",
      missing.length ? `listing isn't ${missing.join(", ")}` : "",
    ].filter(Boolean);
    return reject(`different version (${parts.join("; ")})`);
  }
  // Raw sales have their own window around the market price (summarizeRaw).
  const pricier = mode === "graded" ? pricierVersionSold(target, price, base.grade) : null;
  if (pricier) return reject(pricierReason(pricier));

  return { ...base, used: true, reason: "matches" };
}

/**
 * The same slab sold twice (relisted, or flipped) is one card, not two data
 * points. Keep the most recent sale; mark the earlier ones excluded.
 */
export function dropRepeatSlabs(verdicts: ListingVerdict[]): ListingVerdict[] {
  const latest = new Map<string, ListingVerdict>();
  for (const verdict of verdicts) {
    if (!verdict.used || !verdict.cert) continue;
    const current = latest.get(verdict.cert);
    if (!current || (verdict.soldDate ?? "") > (current.soldDate ?? "")) latest.set(verdict.cert, verdict);
  }
  return verdicts.map((verdict) => {
    if (!verdict.used || !verdict.cert || latest.get(verdict.cert) === verdict) return verdict;
    return { ...verdict, used: false, reason: `same slab (cert ${verdict.cert}) sold again later; counted once` };
  });
}

const HIGH_GRADE = 9;
const FAR_BELOW_RAW = 0.25;
const FAR_BELOW_MIN_RAW_USD = 100;

/**
 * A PSA 9 or 10 that sold for a fraction of the ungraded price is a fake slab
 * or another card (26 Dec 2026: Roger OP09-118 Manga, $5,500 ungraded and
 * $15,500 in PSA 10, had a "PSA 10" at $150). Works from the first sale, unlike
 * dropPriceOutliers. If most sales are that cheap, it's the ungraded price that
 * is wrong, so nothing is dropped. Sales from checked records are trusted.
 */
export function dropFarBelowRaw(verdicts: ListingVerdict[], rawUsd: number | null | undefined, currency = "USD"): ListingVerdict[] {
  if (!rawUsd || rawUsd < FAR_BELOW_MIN_RAW_USD) return verdicts;
  // Pounds are worth more, so a pound price needs a lower bar.
  const floor = rawUsd * FAR_BELOW_RAW * (currency.toUpperCase() === "USD" ? 1 : 0.75);
  const high = verdicts.filter((v) => v.used && v.grade && v.grade.grade >= HIGH_GRADE && v.price !== null);
  const cheap = new Set(high.filter((v) => (v.price as number) < floor && v.source !== "Alt" && !(v.venue && CHECKED_VENUES.test(v.venue))));
  if (cheap.size >= 5 && cheap.size > high.length / 2) return verdicts;
  return verdicts.map((v) => cheap.has(v) ? { ...v, used: false, reason: "price is far below even an ungraded copy; likely a fake slab or a different version" } : v);
}

/**
 * A price far from the rest of its grade usually means a different version
 * the title doesn't name (an unlabelled alt art among base copies), so it is
 * kept visible but left out of the median. Needs 4+ sales in the grade.
 */
export const OUTLIER_FACTOR = 3;

/**
 * Auction houses that check what they sell (Alt's record names the venue).
 * Live check, 1st Edition Charizard PSA 10 (14 Dec 2026): 5 auction-house
 * sales at $990,000-$1,385,274 against 7 eBay "PSA 10" sales at $199-$17,000
 * (fakes or scams). The plain median landed among the fakes and threw the
 * real sales out, so with 3+ auction-house sales the window centres on them.
 */
export const CHECKED_VENUES = /^(?:alt\b|pwcc|fanatics|goldin|heritage)/i;
const CHECKED_MIN = 3;

export function dropPriceOutliers(verdicts: ListingVerdict[]): ListingVerdict[] {
  const byGrade = new Map<string, number[]>();
  const checkedByGrade = new Map<string, number[]>();
  for (const v of verdicts) {
    if (!v.used || !v.grade || v.price === null) continue;
    byGrade.set(v.grade.label, [...(byGrade.get(v.grade.label) ?? []), v.price]);
    if (v.venue && CHECKED_VENUES.test(v.venue)) checkedByGrade.set(v.grade.label, [...(checkedByGrade.get(v.grade.label) ?? []), v.price]);
  }
  const centres = new Map<string, { mid: number; checked: boolean }>();
  for (const [label, prices] of byGrade) {
    const checked = checkedByGrade.get(label) ?? [];
    if (checked.length >= CHECKED_MIN) centres.set(label, { mid: median(checked), checked: true });
    else if (prices.length >= 4) centres.set(label, { mid: median(prices), checked: false });
  }
  return verdicts.map((v) => {
    if (!v.used || !v.grade || v.price === null) return v;
    const centre = centres.get(v.grade.label);
    if (centre === undefined) return v;
    const against = centre.checked ? `this grade's auction-house sales (Alt, PWCC, Goldin, Heritage)` : `the other ${v.grade.label} sales`;
    if (v.price > centre.mid * OUTLIER_FACTOR) return { ...v, used: false, reason: `price is over ${OUTLIER_FACTOR}× ${against}; the title may hide a different version` };
    if (v.price < centre.mid / OUTLIER_FACTOR) return { ...v, used: false, reason: `price is under a third of ${against}; may be fake, damaged, a different version or a mislabelled lot` };
    return v;
  });
}

export type RawSummary = {
  /** Median of the near-mint ungraded sales kept, or null with too few. */
  median: number | null;
  count: number;
  low: number | null;
  high: number | null;
  listings: ListingVerdict[];
};

/** Fewer than this many raw sales and the median isn't offered as the ungraded value. */
export const RAW_MIN_SALES = 3;

/**
 * Ungraded value from raw sold listings, with the same 3× / ⅓ outlier rule as
 * graded. When a reference price is known (TCGplayer), the window is centred
 * on it rather than on the listings' own median: for heavily counterfeited
 * cards the fakes outnumber real copies and would otherwise push the real
 * ones out (live check, OP05-119 alt art: fakes at $8–20, real at $100–225).
 */
export function summarizeRaw(verdicts: ListingVerdict[], reference: number | null = null): RawSummary {
  const prices = verdicts.filter((v) => v.used && v.price !== null).map((v) => v.price as number);
  const mid = reference != null && reference > 0 ? reference : prices.length >= 4 ? median(prices) : null;
  const listings = verdicts.map((v) => {
    if (!v.used || v.price === null || mid === null) return v;
    const against = reference != null && reference > 0 ? "the card's market price" : "the other raw sales";
    if (v.price > mid * OUTLIER_FACTOR) return { ...v, used: false, reason: `price is over ${OUTLIER_FACTOR}× ${against}; may be a different version or graded` };
    if (v.price < mid / OUTLIER_FACTOR) return { ...v, used: false, reason: `price is under a third of ${against}; may be damaged, fake or not the card` };
    return v;
  });
  const kept = listings.filter((v) => v.used && v.price !== null).map((v) => v.price as number);
  return {
    median: kept.length >= RAW_MIN_SALES ? Math.round(median(kept) * 100) / 100 : null,
    count: kept.length,
    low: kept.length ? Math.min(...kept) : null,
    high: kept.length ? Math.max(...kept) : null,
    listings,
  };
}

/**
 * Is the eBay ungraded median believable enough to use without asking? It
 * must sit within 0.4×–2.5× of the reference price when one exists, and
 * below the best plain-10 median. Live check: OP05-119 alt art came out at
 * $17.99 (counterfeits) against TCGplayer's $154; Umbreon VMAX $1,845 vs $2,145.
 */
export function rawLooksRight(rawMedian: number | null, reference: number | null, tenMedian: number | null): { ok: boolean; why: string | null } {
  if (rawMedian == null) return { ok: false, why: "too few ungraded sales" };
  if (reference != null && reference > 0) {
    const ratio = rawMedian / reference;
    if (ratio < 0.4) return { ok: false, why: "far below the TCGplayer price, so likely counterfeits or a cheaper print mixed in" };
    if (ratio > 2.5) return { ok: false, why: "far above the TCGplayer price, so likely graded or a pricier version mixed in" };
  }
  if (tenMedian != null && rawMedian >= tenMedian) return { ok: false, why: "not below a 10's price, which can't be right" };
  return { ok: true, why: null };
}

const DOUBT_MIN_SALES = 10;
const DOUBT_MAX_REFERENCE_USD = 1000;

/**
 * Can this many sales outvote the reference price? 28 Dec 2026: TCGplayer had
 * Dark Blastoise LC 4 at $400 while 40+ copies had sold around $60, and every one
 * was dropped as "too cheap". Never for expensive cards, modern cards, or sales
 * under a tenth of the reference: there the cheap copies are usually fakes.
 */
export function referenceLooksWrong(ownMedian: number | null, count: number, referenceUsd: number | null, older: boolean): boolean {
  if (!older || ownMedian === null || !referenceUsd || referenceUsd > DOUBT_MAX_REFERENCE_USD || count < DOUBT_MIN_SALES) return false;
  const ratio = ownMedian / referenceUsd;
  return ratio >= 0.1 && ratio < 0.4;
}

export const RECENT_DAYS = 30;

export type GradeBucket = {
  label: string;
  company: Company;
  grade: number;
  count: number;
  median: number;
  low: number;
  high: number;
  latest: string | null;
  /** Sales in the last RECENT_DAYS. */
  recentCount: number;
  /** Median of those, or null when there are none. */
  recentMedian: number | null;
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function bucketByGrade(verdicts: ListingVerdict[], now = Date.now()): GradeBucket[] {
  const recentSince = new Date(now - RECENT_DAYS * 86_400_000).toISOString().slice(0, 10);
  const groups = new Map<string, ListingVerdict[]>();
  for (const verdict of verdicts) {
    if (!verdict.used || !verdict.grade || verdict.price === null) continue;
    const list = groups.get(verdict.grade.label) ?? [];
    list.push(verdict);
    groups.set(verdict.grade.label, list);
  }
  const buckets = [...groups.values()].map((list): GradeBucket => {
    const prices = list.map((item) => item.price as number);
    const grade = list[0].grade as Grade;
    const recent = list.filter((item) => item.soldDate && item.soldDate >= recentSince).map((item) => item.price as number);
    return {
      label: grade.label,
      company: grade.company,
      grade: grade.grade,
      count: list.length,
      median: Math.round(median(prices) * 100) / 100,
      low: Math.min(...prices),
      high: Math.max(...prices),
      latest: list.map((item) => item.soldDate ?? "").sort().at(-1) || null,
      recentCount: recent.length,
      recentMedian: recent.length ? Math.round(median(recent) * 100) / 100 : null,
    };
  });
  return buckets.sort((a, b) => b.grade - a.grade || b.median - a.median);
}
