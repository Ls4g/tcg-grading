import { allowanceHeader, requireAccess } from "@/lib/access";
import { chargeAccount } from "@/lib/account";
import { DailyLimitError } from "@/lib/dailyLimit";
import { recordHistory } from "@/lib/history";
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

  try {
    const found = await resolveRequest(item);
    if (!found) return Response.json({ error: "That card version could not be found at its source." }, { status: 404 });
    // Graded and ungraded sales for the card, both kept for 3 days.
    const card = `${item.versionKey}|${item.language}|${item.market.id}`;
    const charge = access.tier === "tester" ? null : chargeAccount(access.userId, { [found.keyword]: card, [found.rawKeyword]: card });
    const [search, rawSearch] = await searchGradedSalesBatch(source, [found.keyword, found.rawKeyword], item.market, charge, { [found.keyword]: found.older }, { [found.keyword]: found.alt });
    const reference = item.language === "english" ? await rawReference(found.resolved.version.rawMarketUsd, item.market, usdToGbp) : null;
    const result = priceResult(found.resolved, item.language, found.keyword, search, item.market, { keyword: found.rawKeyword, search: rawSearch, reference });
    // Saving to "Your checks" must never cost the person their answer.
    if (access.tier !== "tester") result.quotaNote = null;
    await recordHistory(access.userId, result).catch(() => {});
    return Response.json(result, { headers: await allowanceHeader(access) });
  } catch (error) {
    if (error instanceof DailyLimitError) return Response.json({ error: error.message }, { status: 429, headers: await allowanceHeader(access) });
    return Response.json({ error: error instanceof Error ? error.message : "The sold-price search failed." }, { status: 502 });
  }
}
