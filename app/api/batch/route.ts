import { allowanceHeader, requireFull } from "@/lib/access";
import { chargeAccount } from "@/lib/account";
import { DailyLimitError } from "@/lib/dailyLimit";
import { usdToGbp } from "@/lib/tcgGrading/market";
import { parsePriceRequest, priceResult, rawReference, resolveRequest, type PriceResult } from "@/lib/tcgGrading/price";
import { BATCH_MAX_KEYWORDS, searchGradedSalesBatch, soldSourceFromEnv } from "@/lib/tcgGrading/soldSearch";

// One Apify run covers every card that isn't cached; up to 5 minutes.
export const maxDuration = 300;

export type BatchItemResult = { ok: true; result: PriceResult } | { ok: false; error: string };

export async function POST(request: Request) {
  const { access, error: denied } = await requireFull();
  if (denied) return denied;
  let payload: { items?: unknown };
  try {
    payload = (await request.json()) as { items?: unknown };
  } catch {
    return Response.json({ error: "Send the cards to price." }, { status: 400 });
  }
  const raw = Array.isArray(payload.items) ? payload.items : [];
  const items = raw.map(parsePriceRequest);
  // One market per batch: the first item's (the page sends the same for all).
  const market = items[0]?.market;
  if (!items.length || items.some((item) => !item)) return Response.json({ error: "Every batch item needs a game and a version." }, { status: 400 });
  if (items.length > BATCH_MAX_KEYWORDS) return Response.json({ error: `At most ${BATCH_MAX_KEYWORDS} cards per batch.` }, { status: 400 });

  const source = soldSourceFromEnv();
  if (!source) return Response.json({ error: "No sold-listing source is configured: set COMPSNIPER_API_KEY (or APIFY_TOKEN)." }, { status: 503 });

  try {
    const found = await Promise.all(items.map((item) => resolveRequest(item!)));
    const keywords = found.filter((f): f is NonNullable<typeof f> => f !== null).flatMap((f) => [f.keyword, f.rawKeyword]);
    const older = Object.fromEntries(found.filter((f): f is NonNullable<typeof f> => f !== null).map((f) => [f.keyword, f.older]));
    const alt = Object.fromEntries(found.filter((f): f is NonNullable<typeof f> => f !== null).map((f) => [f.keyword, f.alt]));
    const cards = Object.fromEntries(found.flatMap((f, index) => {
      const item = items[index]!, card = `${item.versionKey}|${item.language}|${item.market.id}`;
      return f ? [[f.keyword, card], [f.rawKeyword, card]] : [];
    }));
    const charge = access.tier === "tester" ? null : chargeAccount(access.userId, cards);
    const searches = await searchGradedSalesBatch(source, keywords, market, charge, older, alt);
    const byKeyword = new Map(keywords.map((keyword, index) => [keyword, searches[index]]));
    const references = await Promise.all(found.map((f, index) =>
      f && items[index]!.language === "english" && market ? rawReference(f.resolved.version.rawMarketUsd, market, usdToGbp) : Promise.resolve(null)));
    const results: BatchItemResult[] = found.map((f, index) => {
      if (!f) return { ok: false, error: "That card version could not be found at its source." };
      const search = byKeyword.get(f.keyword);
      const rawSearch = byKeyword.get(f.rawKeyword);
      if (!search) return { ok: false, error: "No search result." };
      return { ok: true, result: priceResult(f.resolved, items[index]!.language, f.keyword, search, market, rawSearch ? { keyword: f.rawKeyword, search: rawSearch, reference: references[index] } : null) };
    });
    if (charge) for (const r of results) if (r.ok) r.result.quotaNote = null;
    return Response.json({ results }, { headers: await allowanceHeader(access) });
  } catch (error) {
    if (error instanceof DailyLimitError) return Response.json({ error: error.message }, { status: 429, headers: await allowanceHeader(access) });
    return Response.json({ error: error instanceof Error ? error.message : "The batch search failed." }, { status: 502 });
  }
}
