import { getAccess } from "@/lib/access";
import { clearHistory, latest, readHistory, readHistoryResult, setFavourite } from "@/lib/history";
import { FAVOURITE_MAX, FREE_HISTORY } from "@/lib/plans";

// Your own recent checks. Reading them costs no paid lookup.
export async function GET(request: Request) {
  const access = await getAccess();
  if (!access) return Response.json({ error: "Sign in first." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (id) {
    const result = await readHistoryResult(access.userId, id);
    return result ? Response.json(result) : Response.json({ error: "That saved check is gone." }, { status: 404 });
  }
  const entries = await readHistory(access.userId);
  return Response.json({ entries: access.tier === "free" ? latest(entries, FREE_HISTORY) : entries });
}

// Stars or unstars a saved check. Anyone can unstar, so a lapsed plan can still tidy up.
export async function PATCH(request: Request) {
  const access = await getAccess();
  if (!access) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { id?: unknown; star?: unknown } | null;
  if (typeof body?.id !== "string" || typeof body.star !== "boolean") return Response.json({ error: "Choose a saved check." }, { status: 400 });
  if (body.star && access.tier !== "tester" && access.tier !== "paid") return Response.json({ error: "Favourites come with a paid plan or pack." }, { status: 403 });
  try {
    const outcome = await setFavourite(access.userId, body.id, body.star);
    if (outcome === "gone") return Response.json({ error: "That saved check is gone." }, { status: 404 });
    if (outcome === "full") return Response.json({ error: `You can have up to ${FAVOURITE_MAX} favourites. Take one off first.` }, { status: 409 });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Couldn't save that. Try again." }, { status: 502 });
  }
}

export async function DELETE() {
  const access = await getAccess();
  if (!access) return Response.json({ error: "Sign in first." }, { status: 401 });
  await clearHistory(access.userId);
  return Response.json({ ok: true });
}
