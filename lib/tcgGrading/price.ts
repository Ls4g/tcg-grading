// Server-side glue: card version + sold rows -> judged listings and buckets.
// Shared by the single-card and batch routes so both return the same shape.

import { oldest } from "../priceAge.ts";
import { historySearchBase, rawSearchKeyword, resolveVersion, soldSearchKeyword, targetFor, type ResolvedVersion } from "./cards.ts";
import { applySaleWindow, bucketByGrade, dropFarBelowRaw, dropPriceOutliers, dropRepeatSlabs, judgeListing, OLDER_SALES_DAYS, rawLooksRight, referenceLooksWrong, summarizeRaw, type GradeBucket, type ListingVerdict, type RawSummary } from "./listings.ts";
import { marketFrom, type Market, type MarketId } from "./market.ts";
import { GRADING_SEARCH_DAYS, type SoldSearchOutcome } from "./soldSearch.ts";
import type { AltMatch } from "./altSales.ts";

export type Language = "english" | "japanese";

export type PriceRequest = { game: "pokemon" | "onepiece"; versionKey: string; language: Language; market: Market };

export type PriceResult = {
  card: ResolvedVersion["card"];
  version: ResolvedVersion["version"];
  language: Language;
  market: MarketId;
  /** Currency every price in this result is in. */
  currency: string;
  keyword: string;
  fetchedAt: string;
  cached: boolean;
  /** How many listings we hold for this keyword across every fetch. */
  historyCount: number;
  /** e.g. "CompSniper requests left this month: 93"; null when served from cache. */
  quotaNote: string | null;
  /** The Alt card whose sales are included (US only), or null; altWhy says why not, when Alt was tried. */
  alt: AltMatch | null;
  altWhy: string | null;
  buckets: GradeBucket[];
  listings: ListingVerdict[];
  /** Ungraded value from near-mint raw sold listings on the same eBay site; null when not searched. */
  raw: (RawSummary & {
    keyword: string;
    /** TCGplayer's price in this market's currency (converted for the UK), when known. */
    reference: number | null;
    /** Whether the eBay median is believable enough to use as the ungraded value. */
    check: { ok: boolean; why: string | null };
  }) | null;
};

/** Reads and sanity-checks one request body item. Null when it's not usable. */
export function parsePriceRequest(input: unknown): PriceRequest | null {
  if (!input || typeof input !== "object") return null;
  const { game, versionKey, language, market } = input as Record<string, unknown>;
  if ((game !== "pokemon" && game !== "onepiece") || typeof versionKey !== "string" || !versionKey) return null;
  return {
    game,
    versionKey: versionKey.slice(0, 120),
    language: language === "japanese" && game === "onepiece" ? "japanese" : "english",
    market: marketFrom(market),
  };
}

/** Sets from before Sword & Shield, where modern chase-card fakes aren't the norm. */
const olderPokemon = (card: ResolvedVersion["card"]) => card.game === "pokemon" && !/^(?:swsh|sv|me|A\d|P-)/.test(card.id);

function rawPart(card: ResolvedVersion["card"], keyword: string, given: number | null, verdicts: ListingVerdict[], buckets: GradeBucket[]): NonNullable<PriceResult["raw"]> {
  const own = summarizeRaw(verdicts, null);
  const reference = referenceLooksWrong(own.median, own.count, given, olderPokemon(card)) ? null : given;
  const summary = summarizeRaw(verdicts, reference);
  const ten = buckets.filter((b) => b.grade === 10 && b.label === `${b.company} 10`).sort((a, b) => b.median - a.median)[0]?.median ?? null;
  return { keyword, reference, ...summary, check: rawLooksRight(summary.median, reference, ten) };
}

/** TCGplayer's US price in the market's currency, or null (UK without an exchange rate). */
export async function rawReference(rawMarketUsd: number | null, market: Market, toGbp: () => Promise<{ rate: number } | null>): Promise<number | null> {
  if (rawMarketUsd == null || rawMarketUsd <= 0) return null;
  if (market.currency === "USD") return rawMarketUsd;
  const fx = await toGbp();
  return fx ? Math.round(rawMarketUsd * fx.rate * 100) / 100 : null;
}

export async function resolveRequest(request: PriceRequest) {
  const resolved = await resolveVersion(request.game, request.versionKey);
  return resolved
    ? {
      resolved, keyword: soldSearchKeyword(resolved, request.language), rawKeyword: rawSearchKeyword(resolved, request.language),
      older: { base: historySearchBase(resolved, request.language), target: targetFor(resolved, request.language, request.market.currency) },
      alt: { resolved, language: request.language, target: targetFor(resolved, request.language, request.market.currency) },
    }
    : null;
}

export function priceResult(
  resolved: ResolvedVersion, language: Language, keyword: string, search: SoldSearchOutcome,
  market: Market = marketFrom("us"), rawSearch: { keyword: string; search: SoldSearchOutcome; reference?: number | null } | null = null,
): PriceResult {
  const target = targetFor(resolved, language, market.currency);
  // Judge the full history, not just the latest fetch, so nothing seen once is
  // lost. Prices older than the search window are shown but not counted.
  const since = new Date(Date.now() - GRADING_SEARCH_DAYS * 86_400_000).toISOString().slice(0, 10);
  // Saved history fills in thin grades with older sales (up to OLDER_SALES_DAYS), marked as older.
  const olderSince = new Date(Date.now() - OLDER_SALES_DAYS * 86_400_000).toISOString().slice(0, 10);
  const listings = dropPriceOutliers(dropFarBelowRaw(dropRepeatSlabs(applySaleWindow(search.history.map((row) => judgeListing(target, row)), since, olderSince, GRADING_SEARCH_DAYS)), target.rawUsd, market.currency));
  const buckets = bucketByGrade(listings);
  return {
    card: resolved.card,
    version: resolved.version,
    language,
    market: market.id,
    currency: market.currency,
    keyword,
    // The older of the two searches, so the date shown never flatters the prices.
    fetchedAt: rawSearch ? oldest([search.fetchedAt, rawSearch.search.fetchedAt]) : search.fetchedAt,
    cached: search.cached,
    historyCount: search.history.length,
    quotaNote: search.quotaNote,
    alt: search.alt ?? null,
    altWhy: search.altWhy ?? null,
    buckets,
    listings,
    raw: rawSearch ? rawPart(resolved.card, rawSearch.keyword, rawSearch.reference ?? null, rawSearch.search.history.map((row) => {
      const verdict = judgeListing(target, row, "raw");
      if (verdict.used && verdict.soldDate && verdict.soldDate < since) {
        return { ...verdict, used: false, reason: `older than ${GRADING_SEARCH_DAYS} days (kept in history)` };
      }
      return verdict;
    }), buckets) : null,
  };
}
