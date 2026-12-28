import { requireAccess } from "@/lib/access";
import { DailyLimitError } from "@/lib/dailyLimit";
import { FREE_HISTORY } from "@/lib/freeLimits";
import { freeCheck, freeChecksLeft } from "@/lib/freeTier";
import { HISTORY_MAX, recordHistory } from "@/lib/history";
import { usdToGbp } from "@/lib/tcgGrading/market";
import { parsePriceRequest, priceResult, rawReference, resolveRequest } from "@/lib/tcgGrading/price";
import { searchGradedSalesBatch, soldSourceFromEnv } from "@/lib/tcgGrading/soldSearch";

// A synchronous Apify run takes 20–90 seconds.
export const maxDuration = 180;

export async function POST(request: Request) {
  const { access, error: denied } = await requireAccess();
  if (denied) return denied;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Send a card version to price." }, { status: 400 });
  }
  const item = parsePriceRequest(payload);
  if (!item) return Response.json({ error: "Choose a card and version first." }, { status: 400 });

  const source = soldSourceFromEnv();
  if (!source) return Response.json({ error: "No sold-listing source is configured: set COMPSNIPER_API_KEY (or APIFY_TOKEN)." }, { status: 503 });

  // Free accounts: how many checks are left, so the page can say so.
  const headers = async (): Promise<HeadersInit> => (access.isFree ? { "x-free-left": String(await freeChecksLeft(access.userId).catch(() => "")) } : {});

  try {
    const found = await resolveRequest(item);
    if (!found) return Response.json({ error: "That card version could not be found at its source." }, { status: 404 });
    // Graded and ungraded sales for the card, both kept for 3 days.
    const [search, rawSearch] = await searchGradedSalesBatch(source, [found.keyword, found.rawKeyword], item.market, access.isFree ? freeCheck(access.userId, `${item.versionKey}|${item.language}|${item.market.id}`) : null, { [found.keyword]: found.older }, { [found.keyword]: found.alt });
    const reference = item.language === "english" ? await rawReference(found.resolved.version.rawMarketUsd, item.market, usdToGbp) : null;
    const result = priceResult(found.resolved, item.language, found.keyword, search, item.market, { keyword: found.rawKeyword, search: rawSearch, reference });
    // Saving to "Your checks" must never cost the person their answer.
    if (access.isFree) result.quotaNote = null;
    await recordHistory(access.userId, result, access.isFree ? FREE_HISTORY : HISTORY_MAX).catch(() => {});
    return Response.json(result, { headers: await headers() });
  } catch (error) {
    if (error instanceof DailyLimitError) return Response.json({ error: error.message }, { status: 429, headers: await headers() });
    return Response.json({ error: error instanceof Error ? error.message : "The sold-price search failed." }, { status: 502 });
  }
}
