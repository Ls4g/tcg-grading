// Fetching eBay sold listings for one or more cards through Apify.
//
// This spends real money ($0.002 per listing returned), so every run is
// capped by item count AND a dollar ceiling, refuses to start when the monthly
// budget is nearly gone, and every result is saved:
//
//   sales/<hash>.json    the latest fetch for a keyword (served for 3 days, see priceAge.ts)
//   history/<hash>.json  every listing ever seen for that keyword, by item id
//
// The history is the point. eBay only shows 90 days; this keeps growing.

import { APIFY_SOLD_ACTOR, APIFY_USD_PER_LISTING, hasSearchReserve, readApifyBudget } from "../apifyBudget.ts";
import { claimDailyLookups, DailyLimitError } from "../dailyLimit.ts";
import { SITE_FULL, type Charge } from "../account.ts";
import { stillFresh } from "../priceAge.ts";
import { keyFor, readJson, writeJson } from "../store.ts";
import { MARKETS, storeKeyFor, usdToGbpByDate, type Market } from "./market.ts";
import { judgeListing, type CardTarget, type SoldRow } from "./listings.ts";
import { altSalesFor, mergeAlt, type AltMatch } from "./altSales.ts";
import type { ResolvedVersion } from "./cards.ts";

export const GRADING_RESULTS = 80;
/** Ceiling per keyword: every listing at $0.002, plus 10% headroom. */
export const GRADING_MAX_CHARGE_USD = Math.round(GRADING_RESULTS * APIFY_USD_PER_LISTING * 1.1 * 100) / 100;
export const GRADING_SEARCH_DAYS = 90;
/** Cards per paid batch run. Keeps one run's ceiling at $2. */
export const BATCH_MAX_KEYWORDS = 10;

type Snapshot = { rows: SoldRow[]; fetchedAt: string };
type History = {
  rows: SoldRow[]; firstSeenAt: string; lastFetchAt: string; fetches: number;
  /** When each company's 12-month history search last ran for this keyword. */
  olderFetchedAt?: Record<string, string>;
};

/** A graded keyword's card version, so its Alt record can be found (US market only). */
export type AltRequest = { resolved: ResolvedVersion; language: "english" | "japanese"; target: CardTarget };

export type SoldSearchOutcome = {
  rows: SoldRow[];
  /** Every row ever seen for this keyword, most recent fetch merged in. */
  history: SoldRow[];
  fetchedAt: string;
  cached: boolean;
  /** What's left of the data allowance after this fetch, in words; null when cached or unknown. */
  quotaNote: string | null;
  /** The Alt card whose sales were added, or null; altWhy says why not when Alt was tried. */
  alt?: AltMatch | null;
  altWhy?: string | null;
};

/**
 * Where sold listings come from. CompSniper's own API when a key is set
 * (one request per card, whatever the count, ~$0.005 on a paid plan); the
 * same data through the Apify actor otherwise ($0.002 per listing).
 */
export type SoldSource = { kind: "compsniper"; key: string } | { kind: "apify"; token: string };

export function soldSourceFromEnv(env: Record<string, string | undefined> = process.env): SoldSource | null {
  const key = env.COMPSNIPER_API_KEY?.trim();
  if (key) return { kind: "compsniper", key };
  const token = env.APIFY_TOKEN?.trim();
  return token ? { kind: "apify", token } : null;
}

export const COMPSNIPER_API = "https://api.compsniper.com/v1/scrape";
/** One request returns up to 240 listings for the same price, so take them all. */
export const COMPSNIPER_RESULTS = 240;

export function compsniperUrl(keyword: string, market: Market = MARKETS.us) {
  const url = new URL(COMPSNIPER_API);
  url.searchParams.set("keyword", keyword);
  url.searchParams.set("ebaySite", market.site);
  url.searchParams.set("itemCondition", "any");
  url.searchParams.set("sold", "true");
  url.searchParams.set("count", String(COMPSNIPER_RESULTS));
  // Our own rules decide and explain what counts (see listings.ts).
  url.searchParams.set("relevance", "false");
  // The accepted Best Offer price, where CompSniper can find it.
  url.searchParams.set("bestOfferPrice", "true");
  return url.toString();
}

async function compsniperSearch(key: string, keyword: string, market: Market): Promise<{ rows: SoldRow[]; left: string | null }> {
  const response = await fetch(compsniperUrl(keyword, market), {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
    signal: AbortSignal.timeout(90_000),
  });
  const data = (await response.json().catch(() => null)) as { items?: ActorRow[]; error?: string; code?: string } | null;
  if (!response.ok) {
    const code = data?.code ? ` (${data.code})` : "";
    if (response.status === 401 || response.status === 403) throw new Error(`CompSniper refused the API key${code}. Check COMPSNIPER_API_KEY.`);
    if (response.status === 402 || data?.code === "quota_exceeded") throw new Error(`The CompSniper monthly request allowance is used up${code}. Upgrade the plan or wait for the reset.`);
    if (response.status === 429) throw new Error(`CompSniper is rate-limiting searches${code}. Try again in a minute.`);
    throw new Error(`The eBay sold-listing search failed (HTTP ${response.status}${code}).`);
  }
  if (!Array.isArray(data?.items)) throw new Error("The sold-listing search returned an unexpected response.");
  return { rows: data.items.map(toSoldRow), left: response.headers.get("x-usage-remaining") };
}

function isFresh(snapshot: Snapshot | null): snapshot is Snapshot {
  return Boolean(snapshot && stillFresh(snapshot));
}

function rowId(row: SoldRow) {
  return row.itemId || row.url || `${row.title}|${row.endedAt}|${row.soldPrice}`;
}

async function mergeHistory(keyword: string, rows: SoldRow[], fetchedAt: string): Promise<SoldRow[]> {
  const key = await keyFor("history", keyword);
  const existing = (await readJson<History>(key)) ?? { rows: [], firstSeenAt: fetchedAt, lastFetchAt: fetchedAt, fetches: 0 };
  const byId = new Map(existing.rows.map((row) => [rowId(row), row]));
  for (const row of rows) byId.set(rowId(row), row);
  const merged = [...byId.values()].sort((a, b) => (b.endedAt ?? "").localeCompare(a.endedAt ?? ""));
  await writeJson(key, { rows: merged, firstSeenAt: existing.firstSeenAt, lastFetchAt: fetchedAt, fetches: existing.fetches + 1 });
  return merged;
}

async function readHistory(keyword: string): Promise<SoldRow[]> {
  return (await readJson<History>(await keyFor("history", keyword)))?.rows ?? [];
}

function runBody(keywords: string[], market: Market) {
  return {
    keywords,
    mode: "recent",
    count: GRADING_RESULTS,
    ebaySite: market.site,
    itemCondition: "any",
    // Our own rules decide what counts; the actor's AI cleaning could drop
    // exactly the variant titles we need to see and explain.
    relevance: false,
    bestOfferPrice: true,
  };
}

type ActorRow = SoldRow & {
  keyword?: string | null;
  bestOfferAccepted?: boolean | null;
  acceptedOfferPrice?: string | number | null;
  acceptedOfferPriceStatus?: string | null;
  thumbnailUrl?: string | null;
  itemLocation?: string | null;
};

/**
 * CompSniper row -> our SoldRow. For a Best Offer sale the listed price is
 * the asking price, not what was paid: use the accepted offer when the actor
 * found it, otherwise keep the row marked so it is excluded with a reason.
 */
export function toSoldRow(row: ActorRow): SoldRow {
  const base: SoldRow = {
    itemId: row.itemId ?? null,
    title: row.title ?? null,
    url: row.url ?? null,
    endedAt: row.endedAt ?? null,
    soldPrice: row.soldPrice ?? null,
    soldCurrency: row.soldCurrency ?? null,
    imageUrl: row.thumbnailUrl ?? null,
    location: row.itemLocation ?? null,
  };
  if (!row.bestOfferAccepted) return base;
  const paid = row.acceptedOfferPrice;
  const paidNumber = paid === null || paid === undefined || paid === "" ? NaN : Number(paid);
  if (Number.isFinite(paidNumber) && paidNumber > 0) {
    return { ...base, soldPrice: paidNumber, askingPrice: row.soldPrice ?? null, bestOfferPaid: true };
  }
  return { ...base, isBestOfferAccepted: true, offerStatus: row.acceptedOfferPriceStatus ?? null };
}

export const BEST_OFFER_PRICES_API = "https://api.compsniper.com/v1/best-offer-prices";
const OFFER_RECHECK_HOURS = 1;
/** CompSniper keeps looking for a pending price for up to 5 days after the sale. */
const OFFER_RECHECK_DAYS = 6;

export function itemIdOf(row: SoldRow): string | null {
  return row.itemId || /\/itm\/(\d+)/.exec(row.url ?? "")?.[1] || null;
}

/** Best Offer rows still worth asking about: pending (or never asked), recent, not asked in the last hour. */
export function rowsToRecheck(rows: SoldRow[], now = Date.now()): SoldRow[] {
  return rows.filter((row) => {
    if (!row.isBestOfferAccepted || !itemIdOf(row)) return false;
    if (row.offerStatus === "not_available") return false;
    if (row.endedAt && now - Date.parse(row.endedAt) > OFFER_RECHECK_DAYS * 86_400_000) return false;
    if (row.offerCheckedAt && now - Date.parse(row.offerCheckedAt) < OFFER_RECHECK_HOURS * 3_600_000) return false;
    return true;
  });
}

type OfferAnswer = { itemId: string; acceptedOfferPrice?: string | number | null; acceptedOfferPriceStatus?: string | null };

/** Applies the re-check answers: found prices replace the asking price, other statuses are recorded. */
export function applyOfferAnswers(rows: SoldRow[], answers: OfferAnswer[], checkedAt: string): { rows: SoldRow[]; changed: number; found: number } {
  const byId = new Map(answers.map((a) => [String(a.itemId), a]));
  let changed = 0, found = 0;
  const out = rows.map((row) => {
    const id = itemIdOf(row);
    const answer = id ? byId.get(id) : undefined;
    if (!row.isBestOfferAccepted || !answer) return row;
    changed += 1;
    const paid = answer.acceptedOfferPrice === null || answer.acceptedOfferPrice === undefined || answer.acceptedOfferPrice === "" ? NaN : Number(answer.acceptedOfferPrice);
    if (answer.acceptedOfferPriceStatus === "found" && Number.isFinite(paid) && paid > 0) {
      found += 1;
      return { ...row, soldPrice: paid, askingPrice: row.soldPrice ?? null, bestOfferPaid: true, isBestOfferAccepted: false, offerStatus: "found", offerCheckedAt: checkedAt };
    }
    return { ...row, offerStatus: answer.acceptedOfferPriceStatus ?? row.offerStatus ?? null, offerCheckedAt: checkedAt };
  });
  return { rows: out, changed, found };
}

/**
 * Free (doesn't use monthly requests): asks CompSniper again for Best Offer prices still
 * pending, 100 item ids per call. Only eBay.com sales get accepted prices. Never throws:
 * a failed re-check just leaves the rows as they were.
 */
export async function recheckOffers(key: string, rows: SoldRow[]): Promise<{ rows: SoldRow[]; changed: number; found: number }> {
  const ids = [...new Set(rowsToRecheck(rows).map(itemIdOf).filter((id): id is string => Boolean(id)))].slice(0, 300);
  if (!ids.length) return { rows, changed: 0, found: 0 };
  const answers: OfferAnswer[] = [];
  try {
    for (let i = 0; i < ids.length; i += 100) {
      const url = new URL(BEST_OFFER_PRICES_API);
      url.searchParams.set("itemIds", ids.slice(i, i + 100).join(","));
      const response = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
      if (!response.ok) break;
      const data = (await response.json().catch(() => null)) as { items?: OfferAnswer[] } | null;
      if (Array.isArray(data?.items)) answers.push(...data.items);
    }
  } catch {
    // Keep whatever answers arrived.
  }
  return applyOfferAnswers(rows, answers, new Date().toISOString());
}

// ---- 12-month sold history (CompSniper /v1/research/sold) ----
//
// Fills grades with too few sales in the last 90 days. Checked live on
// 10 Dec 2026 (Umbreon VMAX 215/203, Shanks OP01-120):
//  - one request returns up to 50 sales; it costs one monthly request;
//  - keywords are literal (no OR syntax), so we search per company;
//  - rows carry no Best Offer flag, but for the 5 rows where the free Best
//    Offer check knew the accepted price, the history price was that price;
//  - "listing_aggregate" rows are multi-unit averages with no title: skipped;
//  - ebay.co.uk prices come back in USD. Converting at the sale-date rate
//    gives near-round pound prices (£1,999.42, £1,799.75), today's rate does
//    not, so we convert at the sale-date rate and mark the price converted.

export const HISTORY_API = "https://api.compsniper.com/v1/research/sold";
/** How far back the history search looks. Older prices mislead more than they help. */
export const HISTORY_DAYS = 365;
/** A company's history search for a card is repeated at most this often. */
export const HISTORY_REFRESH_DAYS = 30;
/** Ceiling per API call, under CompSniper's 20 history searches a minute. */
export const HISTORY_MAX_REQUESTS = 12;
const HISTORY_COMPANIES = ["PSA", "CGC", "BGS"] as const;
/** The grades a company is judged thin on (fewer than 3 recent sales). */
const KEY_GRADES: Record<(typeof HISTORY_COMPANIES)[number], number[]> = { PSA: [10, 9], CGC: [10, 9.5, 9], BGS: [9.5, 9] };
const RECENT_NEEDED = 3;

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function historyUrl(keyword: string, market: Market, now = Date.now()) {
  const url = new URL(HISTORY_API);
  url.searchParams.set("keyword", keyword);
  url.searchParams.set("startDate", day(now - HISTORY_DAYS * 86_400_000));
  url.searchParams.set("endDate", day(now));
  url.searchParams.set("page", "1");
  url.searchParams.set("limit", "50");
  url.searchParams.set("sort", "lastSoldDescending");
  url.searchParams.set("ebaySite", market.site);
  return url.toString();
}

type Money = { amount?: string | number | null; currency?: string | null } | null;
export type HistoryRow = {
  itemId?: string | null; title?: string | null; itemUrl?: string | null; imageUrl?: string | null;
  recordType?: string | null; soldUnits?: number | null; soldPrice?: Money; soldDate?: string | null;
};

/**
 * History row -> SoldRow, or null when it can't be evidence (multi-unit
 * average, no title, no price, no date, no link). rateOn converts USD to the
 * market's currency for a sale date; null skips the row rather than guess.
 */
export function historyToSoldRow(row: HistoryRow, market: Market, rateOn: ((date: string) => number | null) | null): SoldRow | null {
  if (row.recordType !== "single_unit_listing" || (row.soldUnits ?? 1) !== 1) return null;
  const title = row.title?.trim();
  const amount = Number(row.soldPrice?.amount);
  const currency = (row.soldPrice?.currency ?? "").toUpperCase();
  const date = row.soldDate?.slice(0, 10);
  if (!title || !row.itemUrl || !date || !Number.isFinite(amount) || amount <= 0 || !currency) return null;
  const base: SoldRow = { itemId: row.itemId ?? null, title, url: row.itemUrl, endedAt: date, imageUrl: row.imageUrl ?? null, fromHistory: true };
  if (currency === market.currency) return { ...base, soldPrice: amount, soldCurrency: currency };
  if (currency !== "USD" || market.currency !== "GBP" || !rateOn) return null;
  const rate = rateOn(date);
  if (!rate) return null;
  return { ...base, soldPrice: Math.round(amount * rate * 100) / 100, soldCurrency: "GBP", convertedFrom: "USD" };
}

/**
 * Companies with a key grade under 3 usable sales since sinceDate, judged by
 * the same rules as the prices (a rough title count also counted other
 * versions of the card, and skipped a thin BGS 9 in a live test).
 */
export function thinCompanies(rows: SoldRow[], sinceDate: string, target: CardTarget): string[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!row.endedAt || row.endedAt.slice(0, 10) < sinceDate) continue;
    const verdict = judgeListing(target, row);
    if (verdict.used && verdict.grade) counts.set(verdict.grade.label, (counts.get(verdict.grade.label) ?? 0) + 1);
  }
  return HISTORY_COMPANIES.filter((company) => KEY_GRADES[company].some((g) => (counts.get(`${company} ${g}`) ?? 0) < RECENT_NEEDED));
}

/**
 * Adds history rows without overwriting what we already hold, except a Best
 * Offer row whose paid price was never found: the history gives the price paid.
 */
export function mergeOlder(existing: SoldRow[], older: SoldRow[]): SoldRow[] {
  const byId = new Map(existing.map((row) => [rowId(row), row]));
  for (const row of older) {
    const id = rowId(row);
    const held = byId.get(id);
    if (!held) byId.set(id, row);
    else if (held.isBestOfferAccepted && held.soldCurrency === row.soldCurrency && !row.convertedFrom) {
      byId.set(id, { ...held, soldPrice: row.soldPrice, isBestOfferAccepted: false, bestOfferPaid: true, askingPrice: held.soldPrice ?? null, fromHistory: true });
    }
  }
  return [...byId.values()].sort((a, b) => (b.endedAt ?? "").localeCompare(a.endedAt ?? ""));
}

async function historySearch(key: string, keyword: string, market: Market): Promise<{ rows: HistoryRow[]; left: string | null }> {
  const response = await fetch(historyUrl(keyword, market), {
    headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(60_000),
  });
  const data = (await response.json().catch(() => null)) as { results?: HistoryRow[]; code?: string } | null;
  if (!response.ok) throw new Error(`history HTTP ${response.status}${data?.code ? ` (${data.code})` : ""}`);
  if (!Array.isArray(data?.results)) throw new Error("history: unexpected response");
  return { rows: data.results, left: response.headers.get("x-usage-remaining") };
}

/**
 * For each graded keyword, runs the 12-month history search for companies that
 * are thin and weren't searched in the last 30 days, and saves the rows into
 * the keyword's history. Never throws: a failure leaves the lookup as it was.
 */
export type OlderRequest = { base: string; target: CardTarget };

async function addOlderSales(key: string, older: Record<string, OlderRequest>, outcomes: Map<string, SoldSearchOutcome>, market: Market): Promise<string | null> {
  const now = Date.now();
  const since = day(now - GRADING_SEARCH_DAYS * 86_400_000);
  let budget = HISTORY_MAX_REQUESTS;
  let left: string | null = null;
  let rateOn: ((date: string) => number | null) | null | undefined;
  for (const [keyword, { base, target }] of Object.entries(older)) {
    const outcome = outcomes.get(keyword);
    if (!outcome || budget <= 0) continue;
    const storeKey = storeKeyFor(keyword, market);
    const historyKey = await keyFor("history", storeKey);
    const saved = await readJson<History>(historyKey);
    if (!saved) continue;
    const due = thinCompanies(saved.rows, since, target).filter((company) => {
      const last = saved.olderFetchedAt?.[company];
      return !last || now - Date.parse(last) > HISTORY_REFRESH_DAYS * 86_400_000;
    });
    if (!due.length) continue;
    if (market.currency !== "USD" && rateOn === undefined) {
      rateOn = await usdToGbpByDate(day(now - HISTORY_DAYS * 86_400_000), day(now));
    }
    const found: SoldRow[] = [];
    const fetchedAt: Record<string, string> = { ...saved.olderFetchedAt };
    for (const company of due.slice(0, budget)) {
      budget -= 1;
      try {
        const result = await historySearch(key, `${base} ${company}`, market);
        left = result.left ?? left;
        for (const row of result.rows) {
          const sold = historyToSoldRow(row, market, rateOn ?? null);
          if (sold) found.push(sold);
        }
        fetchedAt[company] = new Date(now).toISOString();
      } catch {
        budget = 0; // Rate limit or outage: try again on a later lookup.
        break;
      }
    }
    const rows = mergeOlder(saved.rows, found);
    await writeJson(historyKey, { ...saved, rows, olderFetchedAt: fetchedAt } satisfies History);
    outcomes.set(keyword, { ...outcome, history: mergeOlder(outcome.history, found) });
  }
  return left;
}

export function gradingRunUrl(keywordCount = 1) {
  const url = new URL(`https://api.apify.com/v2/acts/${APIFY_SOLD_ACTOR}/run-sync-get-dataset-items`);
  url.searchParams.set("timeout", String(Math.min(180 + 30 * (keywordCount - 1), 290)));
  url.searchParams.set("maxItems", String(GRADING_RESULTS * keywordCount));
  url.searchParams.set("maxTotalChargeUsd", (GRADING_MAX_CHARGE_USD * keywordCount).toFixed(2));
  url.searchParams.set("restartOnError", "false");
  url.searchParams.set("limit", String(GRADING_RESULTS * keywordCount));
  return url.toString();
}

async function runSearch(token: string, keywords: string[], market: Market): Promise<Map<string, SoldRow[]>> {
  const response = await fetch(gradingRunUrl(keywords.length), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(runBody(keywords, market)),
  });
  if (!response.ok) throw new Error(`The eBay sold-listing search failed (HTTP ${response.status}).`);
  const rows = (await response.json()) as ActorRow[];
  if (!Array.isArray(rows)) throw new Error("The sold-listing search returned an unexpected response.");
  const byKeyword = new Map<string, SoldRow[]>(keywords.map((keyword) => [keyword, []]));
  for (const row of rows) {
    const keyword = row.keyword ?? (keywords.length === 1 ? keywords[0] : null);
    const list = keyword ? byKeyword.get(keyword) : undefined;
    if (list && list.length < GRADING_RESULTS) list.push(toSoldRow(row));
  }
  return byKeyword;
}

async function requireReserve(token: string, keywordCount: number) {
  const budget = await readApifyBudget(token);
  const needed = GRADING_MAX_CHARGE_USD * keywordCount;
  if (!hasSearchReserve(budget, needed)) {
    throw new Error(
      `The Apify account has $${budget.remainingUsd.toFixed(2)} left of its $${budget.maxUsd.toFixed(2)} monthly limit, which is too little for ${keywordCount === 1 ? "another search" : `${keywordCount} searches`}. Raise the limit in Apify or wait for the monthly reset.`,
    );
  }
  return budget;
}

export async function searchGradedSales(source: SoldSource, keyword: string, market: Market = MARKETS.us): Promise<SoldSearchOutcome> {
  const [result] = await searchGradedSalesBatch(source, [keyword], market);
  return result;
}

/**
 * Prices several cards in ONE paid Apify run (cached keywords are skipped and
 * cost nothing). Results come back in the same order as the keywords.
 */
/**
 * older maps a graded keyword to its history search base (see
 * historySearchBase) and the card it must match; those keywords get the
 * 12-month history for thin grades.
 */
export async function searchGradedSalesBatch(
  source: SoldSource, keywords: string[], market: Market = MARKETS.us, charge: Charge | null = null, older: Record<string, OlderRequest> = {},
  alt: Record<string, AltRequest> = {},
): Promise<SoldSearchOutcome[]> {
  const unique = [...new Set(keywords)];
  if (!unique.length) return [];
  // Each card is two searches (graded + ungraded).
  if (unique.length > BATCH_MAX_KEYWORDS * 2) throw new Error(`At most ${BATCH_MAX_KEYWORDS} cards can be priced in one batch.`);

  const outcomes = new Map<string, SoldSearchOutcome>();
  const toFetch: string[] = [];
  for (const keyword of unique) {
    const storeKey = storeKeyFor(keyword, market);
    const snapshot = await readJson<Snapshot>(await keyFor("sales", storeKey));
    if (isFresh(snapshot)) {
      outcomes.set(keyword, { rows: snapshot.rows, history: await readHistory(storeKey), fetchedAt: snapshot.fetchedAt, cached: true, quotaNote: null });
    } else {
      toFetch.push(keyword);
    }
  }

  if (toFetch.length) {
    // Throws before any paid request when today's cap would be exceeded.
    // Searches someone has paid for aren't held to the site's daily limit, but still count towards it.
    const capped = (await charge?.take(toFetch))?.capped ?? true;
    let today: Awaited<ReturnType<typeof claimDailyLookups>>;
    let fetched: Map<string, SoldRow[]>;
    let quotaNote: string | null = null;
    try {
      today = await claimDailyLookups(toFetch.length, new Date(), capped ? undefined : Infinity);
      if (source.kind === "compsniper") {
        // One request per card; a few at a time to stay inside rate limits.
        fetched = new Map();
        let left: string | null = null;
        for (let i = 0; i < toFetch.length; i += 3) {
          const chunk = toFetch.slice(i, i + 3);
          const results = await Promise.all(chunk.map((keyword) => compsniperSearch(source.key, keyword, market)));
          chunk.forEach((keyword, index) => fetched.set(keyword, results[index].rows));
          left = results.at(-1)?.left ?? left;
        }
        if (left !== null) quotaNote = `CompSniper requests left this month: ${left}`;
      } else {
        const budget = await requireReserve(source.token, toFetch.length);
        fetched = await runSearch(source.token, toFetch, market);
        quotaNote = `Apify budget left this month: $${budget.remainingUsd.toFixed(2)}`;
      }
    } catch (error) {
      // No prices, so the person doesn't pay for them.
      await charge?.giveBack().catch(() => {});
      if (charge && error instanceof DailyLimitError) throw new DailyLimitError(SITE_FULL);
      throw error;
    }
    quotaNote = [`Site today: ${today.used} of ${today.limit}`, quotaNote].filter(Boolean).join(" · ");
    const fetchedAt = new Date().toISOString();
    for (const keyword of toFetch) {
      const rows = fetched.get(keyword) ?? [];
      const storeKey = storeKeyFor(keyword, market);
      await writeJson(await keyFor("sales", storeKey), { rows, fetchedAt } satisfies Snapshot);
      const history = await mergeHistory(storeKey, rows, fetchedAt);
      outcomes.set(keyword, { rows, history, fetchedAt, cached: false, quotaNote });
    }
  }

  if (source.kind === "compsniper" && market.id === "us") {
    for (const [keyword, outcome] of outcomes) {
      const checked = await recheckOffers(source.key, outcome.history);
      if (!checked.changed) continue;
      const storeKey = storeKeyFor(keyword, market);
      const key = await keyFor("history", storeKey);
      const saved = await readJson<History>(key);
      if (saved) await writeJson(key, { ...saved, rows: applyOfferAnswersFrom(saved.rows, checked.rows) });
      outcomes.set(keyword, { ...outcome, history: checked.rows });
    }
  }

  // Alt's record of the card: US prices only. Where it matched, the 12-month
  // eBay history search isn't needed (Alt goes back further, with grades as data).
  if (source.kind === "compsniper" && market.id === "us" && Object.keys(alt).length) {
    older = { ...older };
    for (const [keyword, request] of Object.entries(alt)) {
      const outcome = outcomes.get(keyword);
      if (!outcome) continue;
      const found = await altSalesFor(source.key, request.resolved, request.language, request.target, outcome.history);
      let next: SoldSearchOutcome = { ...outcome, alt: found.match, altWhy: found.why };
      // Combined here only: Alt rows live in their own saved files (altSales.ts), so the
      // saved eBay history stays plain eBay rows that every version of the app can read.
      if (found.rows.length) next = { ...next, history: mergeAlt(outcome.history, found.rows) };
      if (found.match) delete older[keyword];
      if (found.requests.used && found.requests.left !== null) {
        next = { ...next, quotaNote: `${next.quotaNote ? `${next.quotaNote} · ` : ""}Alt checked (CompSniper requests left: ${found.requests.left})` };
      }
      outcomes.set(keyword, next);
    }
  }

  // Say why Alt wasn't used, rather than nothing.
  if (market.id !== "us") {
    for (const keyword of Object.keys(alt)) {
      const outcome = outcomes.get(keyword);
      if (outcome) outcomes.set(keyword, { ...outcome, altWhy: "Alt's sales are US-dollar sales, so they're only used with the US market (eBay.com)" });
    }
  }

  if (source.kind === "compsniper" && Object.keys(older).length) {
    const left = await addOlderSales(source.key, older, outcomes, market);
    if (left !== null) {
      for (const keyword of Object.keys(older)) {
        const outcome = outcomes.get(keyword);
        if (outcome) outcomes.set(keyword, { ...outcome, quotaNote: `${outcome.quotaNote ? `${outcome.quotaNote} · ` : ""}12-month history checked (CompSniper requests left: ${left})` });
      }
    }
  }

  return keywords.map((keyword) => outcomes.get(keyword) as SoldSearchOutcome);
}

/** Copies re-checked Best Offer rows into the saved history, matched by item id. */
function applyOfferAnswersFrom(saved: SoldRow[], checked: SoldRow[]): SoldRow[] {
  const byId = new Map(checked.filter((r) => r.offerCheckedAt).map((r) => [itemIdOf(r), r]));
  return saved.map((row) => byId.get(itemIdOf(row)) ?? row);
}
