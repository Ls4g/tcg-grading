import { getAccess } from "@/lib/access";
import { FREE_HISTORY } from "@/lib/plans";
import { clearHistory, readHistory, readHistoryResult } from "@/lib/history";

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
  return Response.json({ entries: access.tier === "free" ? entries.slice(0, FREE_HISTORY) : entries });
}

export async function DELETE() {
  const access = await getAccess();
  if (!access) return Response.json({ error: "Sign in first." }, { status: 401 });
  await clearHistory(access.userId);
  return Response.json({ ok: true });
}
