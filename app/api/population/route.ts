import { requireAccess } from "@/lib/access";
import { DailyLimitError } from "@/lib/dailyLimit";
import { takePopulation } from "@/lib/account";
import { resolveVersion } from "@/lib/tcgGrading/cards";
import { parsePriceRequest } from "@/lib/tcgGrading/price";
import { psaPopulation } from "@/lib/tcgGrading/population";

// PSA population for one card version: two CompsAPI requests, cached 30 days.
export async function POST(request: Request) {
  const { access, error: denied } = await requireAccess();
  if (denied) return denied;
  const key = process.env.COMPSAPI_KEY?.trim();
  if (!key) return Response.json({ error: "PSA population isn't set up: add COMPSAPI_KEY." }, { status: 503 });
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Send a card version." }, { status: 400 });
  }
  const item = parsePriceRequest(payload);
  if (!item) return Response.json({ error: "Choose a card and version first." }, { status: 400 });
  try {
    const resolved = await resolveVersion(item.game, item.versionKey);
    if (!resolved) return Response.json({ error: "That card version could not be found at its source." }, { status: 404 });
    return Response.json(await psaPopulation(key, resolved.card, resolved.version, item.language, access.tier === "tester" ? undefined : () => takePopulation(access.userId)));
  } catch (error) {
    if (error instanceof DailyLimitError) return Response.json({ error: error.message }, { status: 429 });
    return Response.json({ error: error instanceof Error ? error.message : "PSA population lookup failed." }, { status: 502 });
  }
}
