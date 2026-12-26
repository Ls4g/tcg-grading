// Graded sales from Alt (alt.xyz) through CompSniper's /v1/alt endpoints.
//
// Alt keeps a record per card version: every sale it knows of, years back,
// from eBay, Goldin, PWCC/Fanatics, Heritage and its own marketplace, each
// with the grading company and grade as data. So once the right Alt card is
// found, its sales need no title reading.
//
// Finding the right Alt card is the hard part, and it is never a guess:
//  - candidates must have this card's number and name, the right language,
//    and the same version tags (1st Edition, Manga, promo...) as the version;
//  - then Alt's sales are compared with the eBay sales our title rules
//    already accepted for this version. Live check, ST10-006 One Piece Day
//    Dallas (14 Dec 2026): all 33 eBay sales we accepted were in Alt's
//    "English One Piece Day" card, and only 1 of the 23 we rejected as other
//    versions was;
//  - a card that only passes on its name is used when it is the only
//    candidate, it names the version, and the sales don't contradict it.
// Anything less is "no Alt match", and the lookup uses eBay alone.
//
// US market only: Alt's prices are US dollars, mostly from eBay.com.

import { keyFor, readJson, writeJson } from "../store.ts";
import type { ResolvedVersion } from "./cards.ts";
import { ENGLISH, JAPANESE, judgeListing, nameWords, OTHER_LANGUAGES, placingIn, variantTagsIn, type CardTarget, type SoldRow } from "./listings.ts";

const ALT_API = "https://api.compsniper.com/v1/alt";
/** Sales per card are refreshed at most this often (1 request each time). */
export const ALT_SALES_REFRESH_HOURS = 24;
/** How far back Alt sales are read. The 90-day window and older-sale rules still apply. */
export const ALT_SALES_DAYS = 365;
/** A failed match is retried after this long (Alt adds cards). */
const NO_MATCH_RETRY_DAYS = 14;
/** Most candidates whose sales are fetched to compare, per match attempt. */
const MAX_COMPARED = 2;
/** Overlap needed to confirm a card: at least 3 shared sales we accepted, and 80% of the shared ones we judged. */
const CONFIRM_MIN = 3;
const CONFIRM_SHARE = 0.8;

export type AltCard = {
  assetId: string; name: string; year?: number | null; set?: string | null; subject?: string | null;
  variety?: string | null; cardNumber?: string | null; printRun?: string | number | null; category?: string | null; url?: string | null;
};

export type AltSale = {
  id: string; soldDate?: string | null; price?: number | null; venue?: string | null; saleType?: string | null;
  grader?: string | null; grade?: string | null; autographGrade?: string | null; url?: string | null;
  countedByAlt?: boolean | null; skippedReason?: string | null;
};

/** The Alt card used for a version, and how it was confirmed; shown to the user. */
export type AltMatch = { assetId: string; name: string; url: string | null; how: "sales" | "name"; shared: number; checkedAt: string };

type SavedMatch = { match: AltMatch | null; why: string | null; checkedAt: string };
type SavedSales = { assetId: string; sales: AltSale[]; fetchedAt: string };

/** Other languages Alt lists that our general list doesn't name. */
const MORE_LANGUAGES = /\b(?:dutch|russian|polish|indonesian|thai|korean|chinese)\b/i;

/** Alt numbers cards without the set total, leading zeros or the SVP prefix. */
function numberOnAlt(card: ResolvedVersion["card"]) {
  return card.game === "pokemon" ? card.number.split("/")[0].replace(/^(?:SVP|MEP) /, "").replace(/^0+(?=\d)/, "") : card.number;
}

export function altSearchKeyword(resolved: ResolvedVersion, language: "english" | "japanese") {
  const { card } = resolved;
  const name = card.name.replace(/\./g, " ").replace(/\s+/g, " ").trim();
  const number = numberOnAlt(card);
  const parts = [name, number];
  if (card.game === "pokemon") parts.push(card.setName);
  if (language === "japanese") parts.push("Japanese");
  return parts.join(" ");
}

function sameNumber(resolved: ResolvedVersion, altNumber: string | null | undefined) {
  if (!altNumber) return false;
  const ours = numberOnAlt(resolved.card);
  const norm = (n: string) => n.trim().toUpperCase().replace(/^0+(?=\d)/, "");
  return norm(ours) === norm(altNumber);
}

/** Words of the set name worth checking ("Evolving Skies"), without the generic ones. */
function setWords(setName: string) {
  return setName.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !["set", "the", "and", "pokemon", "pokémon"].includes(w));
}

export type AltCandidate = { card: AltCard; named: boolean; why: string | null };

/**
 * Every Alt search result judged against the version: why is null when it
 * could be this version; named is true when its name alone says so.
 */
export function altCandidates(cards: AltCard[], resolved: ResolvedVersion, language: "english" | "japanese"): AltCandidate[] {
  const { card, version } = resolved;
  return cards.map((alt): AltCandidate => {
    const text = `${alt.set ?? ""} ${alt.variety ?? ""} ${alt.name}`.replace(/\s+/g, " ");
    const lower = text.toLowerCase().replace(/\./g, " ");
    const no = (why: string): AltCandidate => ({ card: alt, named: false, why });
    if (!sameNumber(resolved, alt.cardNumber)) return no(`card number ${alt.cardNumber ?? "missing"}`);
    if (!nameWords(card.name).every((w) => lower.includes(w))) return no("different card name");
    if (alt.printRun || /\/\s*\d+/.test(alt.name) || /\b(?:prize|signed|autograph|error|misprint)\b/i.test(text)) return no("prize, numbered or signed card");
    const otherLanguage = OTHER_LANGUAGES.test(text) || MORE_LANGUAGES.test(text);
    const japanese = JAPANESE.test(text);
    if (language === "english" && (otherLanguage || (japanese && !ENGLISH.test(text)))) return no("different language");
    if (language === "japanese" && !japanese) return no("not the Japanese card");
    const tags = variantTagsIn(card.game, text);
    // Alt writes "Promotional Cards", which the listing tag doesn't read.
    if (/\bpromotional\b/i.test(text) && !tags.includes("promo")) tags.push("promo");
    const missing = version.variantTags.filter((t) => !tags.includes(t) && t !== "promo");
    const extra = tags.filter((t) => !version.variantTags.includes(t) && !version.looseTags?.includes(t));
    if (missing.length || extra.length) return no(`different version (${[...extra.map((t) => `is ${t}`), ...missing.map((t) => `isn't ${t}`)].join(", ")})`);
    if (version.placing && placingIn(text) !== version.placing) return no(`not marked ${version.placing}`);
    const hasWord = (w: string) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(text);
    const other = (version.otherVersions ?? []).find((v) => v.words.length && v.words.every(hasWord));
    if (other) return no(`names another version (${other.label})`);
    const identity = version.identityWords ?? [];
    const words = setWords(card.setName);
    const named = (identity.length ? identity.every(hasWord) : true)
      && (card.game !== "pokemon" || (words.length > 0 && words.every((w) => lower.includes(w))));
    return { card: alt, named, why: null };
  });
}

const VERSION_REASON = /version|doesn't name|different language|japanese copy|not marked as japanese|card name|card number/i;

/**
 * How Alt's sales line up with the eBay sales our title rules judged for this
 * version, matched by eBay item number. agree: we accepted the sale; disagree:
 * we rejected it as another version, language or card.
 */
export function compareWithEbay(sales: AltSale[], ebayRows: SoldRow[], target: CardTarget): { agree: number; disagree: number } {
  const ours = new Map<string, ReturnType<typeof judgeListing>>();
  for (const row of ebayRows) {
    if (row.source === "alt") continue;
    const id = row.itemId || /\/itm\/(\d+)/.exec(row.url ?? "")?.[1];
    if (id) ours.set(id, judgeListing(target, row));
  }
  let agree = 0, disagree = 0;
  for (const sale of sales) {
    const id = /\/itm\/(\d+)/.exec(sale.url ?? "")?.[1];
    const verdict = id ? ours.get(id) : undefined;
    // A sale rejected for another reason (hidden Best Offer price, a lot...) says nothing about the version.
    if (verdict?.used) agree += 1;
    else if (verdict && VERSION_REASON.test(verdict.reason)) disagree += 1;
  }
  return { agree, disagree };
}

export function confirmed({ agree, disagree }: { agree: number; disagree: number }) {
  return agree >= CONFIRM_MIN && agree >= CONFIRM_SHARE * (agree + disagree);
}

export function contradicted({ agree, disagree }: { agree: number; disagree: number }) {
  return agree + disagree >= CONFIRM_MIN && !confirmed({ agree, disagree });
}

/** One Alt sale -> SoldRow. Sales on eBay keep the eBay item number, so they merge with the same eBay sale. */
export function altSaleToRow(sale: AltSale, card: AltCard): SoldRow | null {
  const date = sale.soldDate?.slice(0, 10);
  if (!sale.id || !date || typeof sale.price !== "number" || !(sale.price > 0)) return null;
  const ebayId = /ebay\./i.test(sale.url ?? "") ? /\/itm\/(\d+)/.exec(sale.url ?? "")?.[1] : undefined;
  const how = sale.saleType === "best_offer" ? "accepted offer" : sale.saleType === "buy_it_now" ? "Buy It Now" : sale.saleType ?? "sale";
  const slab = sale.grader && sale.grader.toLowerCase() !== "raw" ? `${sale.grader} ${sale.grade ?? ""}`.trim() : "ungraded";
  return {
    itemId: ebayId ?? `alt:${sale.id}`,
    title: `${card.name} · ${slab} · ${sale.venue ?? "unknown venue"} ${how}`,
    url: sale.url ?? null,
    endedAt: date,
    soldPrice: sale.price,
    soldCurrency: "USD",
    source: "alt",
    venue: sale.venue ?? null,
    saleType: sale.saleType ?? null,
    altGrader: sale.grader ?? null,
    altGrade: sale.grade ?? null,
    altSkipped: sale.skippedReason ?? null,
    altAutograph: Boolean(sale.autographGrade),
    bestOfferPaid: sale.saleType === "best_offer",
    altCardUrl: card.url ?? null,
  };
}

/**
 * Adds Alt rows to held rows. An eBay sale we already hold is kept as it is
 * (our title rules stay in charge of it), except a Best Offer whose paid
 * price was hidden: Alt's price is the price paid.
 */
export function mergeAlt(existing: SoldRow[], alt: SoldRow[]): SoldRow[] {
  const id = (row: SoldRow) => row.itemId || row.url || `${row.title}|${row.endedAt}|${row.soldPrice}`;
  const byId = new Map(existing.map((row) => [id(row), row]));
  for (const row of alt) {
    const held = byId.get(id(row));
    if (!held || held.source === "alt") {
      byId.set(id(row), row);
      continue;
    }
    // Alt's flag on the same eBay sale (relisted, unpaid...) applies to our copy too. Live check, 1st
    // Edition Charizard PSA 10: our eBay rows counted $12,000 and $17,000 sales that Alt flags as
    // unpaid and listing-price-only. "Listing price" doesn't override a Best Offer price we found.
    const flag = row.altSkipped && !(row.altSkipped === "LISTING_PRICE" && held.bestOfferPaid) ? row.altSkipped : null;
    let next: SoldRow = { ...held, altSkipped: flag };
    if (held.isBestOfferAccepted && row.bestOfferPaid && !row.altSkipped && held.soldCurrency === row.soldCurrency) {
      next = { ...next, soldPrice: row.soldPrice, isBestOfferAccepted: false, bestOfferPaid: true, askingPrice: held.soldPrice ?? null, offerStatus: "found (Alt)" };
    }
    byId.set(id(row), next);
  }
  return [...byId.values()].sort((a, b) => (b.endedAt ?? "").localeCompare(a.endedAt ?? ""));
}

type Requests = { used: number; left: string | null };

async function altGet<T>(key: string, path: string, params: Record<string, string>, requests: Requests): Promise<T> {
  const url = new URL(`${ALT_API}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const response = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(60_000) });
  requests.used += 1;
  requests.left = response.headers.get("x-usage-remaining") ?? requests.left;
  const data = (await response.json().catch(() => null)) as (T & { code?: string }) | null;
  if (!response.ok || !data) throw new Error(`Alt ${path}: HTTP ${response.status}${data?.code ? ` (${data.code})` : ""}`);
  return data;
}

async function fetchSales(key: string, card: AltCard, requests: Requests): Promise<AltSale[]> {
  const saveKey = await keyFor("alt-sales", card.assetId);
  const saved = await readJson<SavedSales>(saveKey);
  if (saved && Date.now() - Date.parse(saved.fetchedAt) < ALT_SALES_REFRESH_HOURS * 3_600_000) return saved.sales;
  const since = new Date(Date.now() - ALT_SALES_DAYS * 86_400_000).toISOString().slice(0, 10);
  const data = await altGet<{ items?: AltSale[] }>(key, "sales", { assetId: card.assetId, soldAfter: since, count: "1000" }, requests);
  const sales = Array.isArray(data.items) ? data.items : [];
  await writeJson(saveKey, { assetId: card.assetId, sales, fetchedAt: new Date().toISOString() } satisfies SavedSales);
  return sales;
}

export type AltOutcome = { match: AltMatch | null; why: string | null; rows: SoldRow[]; requests: Requests };

/**
 * The Alt card for this version (found once, then remembered) and its sales
 * as rows. ebayRows are the eBay sales we hold for the version, used to
 * confirm the card. Never throws: any failure is "no Alt data this time".
 */
export async function altSalesFor(key: string, resolved: ResolvedVersion, language: "english" | "japanese", target: CardTarget, ebayRows: SoldRow[]): Promise<AltOutcome> {
  const requests: Requests = { used: 0, left: null };
  // One Piece "v2": versions sharing an image id got their own keys on 24 Dec 2026.
  const matchKey = await keyFor("alt-match", `${resolved.card.game === "onepiece" ? "v2|" : ""}${resolved.version.key}|${language}`);
  try {
    const saved = await readJson<SavedMatch>(matchKey);
    let match = saved?.match ?? null;
    let sales: AltSale[] | null = null;
    let card: AltCard | null = match ? { assetId: match.assetId, name: match.name, url: match.url } : null;

    if (!saved || (!saved.match && Date.now() - Date.parse(saved.checkedAt) > NO_MATCH_RETRY_DAYS * 86_400_000)) {
      const found = await altGet<{ items?: AltCard[] }>(key, "search", { keyword: altSearchKeyword(resolved, language), count: "50" }, requests);
      const candidates = altCandidates(Array.isArray(found.items) ? found.items : [], resolved, language).filter((c) => !c.why);
      const checkedAt = new Date().toISOString();
      let why: string | null = candidates.length ? null : "Alt has no card matching this version";
      // Named candidates first: they're the likeliest.
      const ordered = [...candidates].sort((a, b) => Number(b.named) - Number(a.named)).slice(0, MAX_COMPARED);
      const lone = candidates.length === 1 && candidates[0].named ? candidates[0] : null;
      for (const candidate of ordered) {
        const candidateSales = await fetchSales(key, candidate.card, requests);
        const tally = compareWithEbay(candidateSales, ebayRows, target);
        const ok = confirmed(tally) || (candidate === lone && !contradicted(tally));
        if (ok) {
          match = { assetId: candidate.card.assetId, name: candidate.card.name, url: candidate.card.url ?? null, how: confirmed(tally) ? "sales" : "name", shared: tally.agree, checkedAt };
          card = candidate.card;
          sales = candidateSales;
          why = null;
          break;
        }
        why = contradicted(tally)
          ? `Alt's "${candidate.card.name}" disagreed with the eBay sales we checked (${tally.agree} agree, ${tally.disagree} don't)`
          : `couldn't confirm which Alt card is this version (${candidates.length} possible)`;
      }
      await writeJson(matchKey, { match, why, checkedAt } satisfies SavedMatch);
      if (!match) return { match: null, why, rows: [], requests };
    }
    if (!match || !card) return { match: null, why: saved?.why ?? null, rows: [], requests };
    sales ??= await fetchSales(key, card, requests);
    const rows = sales.map((sale) => altSaleToRow(sale, card as AltCard)).filter((row): row is SoldRow => row !== null);
    return { match, why: null, rows, requests };
  } catch (error) {
    return { match: null, why: error instanceof Error ? error.message : "Alt lookup failed", rows: [], requests };
  }
}
