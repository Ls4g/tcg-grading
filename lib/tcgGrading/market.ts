// Which eBay site to read sold prices from, and the currency they're in.
// Prices from different sites are never mixed: each market has its own cache.

export type MarketId = "us" | "uk";
export type Market = { id: MarketId; site: "ebay.com" | "ebay.co.uk"; currency: "USD" | "GBP"; symbol: "$" | "£"; label: string };

export const MARKETS: Record<MarketId, Market> = {
  us: { id: "us", site: "ebay.com", currency: "USD", symbol: "$", label: "US · eBay.com" },
  uk: { id: "uk", site: "ebay.co.uk", currency: "GBP", symbol: "£", label: "UK · eBay.co.uk" },
};

export function marketFrom(value: unknown): Market {
  return value === "uk" ? MARKETS.uk : MARKETS.us;
}

/** Cache/history key for a search. US keys stay as they were, so existing history is kept. */
export function storeKeyFor(keyword: string, market: Market) {
  return market.id === "us" ? keyword : `${market.id}|${keyword}`;
}

const FX_URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=GBP";
const FX_CACHE_MS = 6 * 3_600_000;
let fxCache: { at: number; rate: number; date: string } | null = null;

/**
 * USD -> GBP from the European Central Bank's daily reference rate (via
 * Frankfurter). Used only to convert TCGplayer's US ungraded prices for UK
 * users, always labelled as converted. Null when the rate can't be fetched:
 * then the UK user types their own ungraded value.
 */
export async function usdToGbp(): Promise<{ rate: number; date: string } | null> {
  if (fxCache && Date.now() - fxCache.at < FX_CACHE_MS) return { rate: fxCache.rate, date: fxCache.date };
  try {
    const response = await fetch(FX_URL, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
    if (!response.ok) return null;
    const data = (await response.json()) as { date?: string; rates?: { GBP?: number } };
    const rate = data.rates?.GBP;
    if (typeof rate !== "number" || !(rate > 0) || !data.date) return null;
    fxCache = { at: Date.now(), rate, date: data.date };
    return { rate, date: data.date };
  } catch {
    return null;
  }
}
