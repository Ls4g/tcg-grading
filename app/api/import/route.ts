import { requireFull } from "@/lib/access";
import { IMPORT_MATCH_CHUNK } from "@/lib/importList";
import { matchLine, type LineMatch } from "@/lib/tcgGrading/importMatch";

export const maxDuration = 60;

export type ImportMatchResult = { ok: true; match: LineMatch } | { ok: false; error: string };

// Matches lines of an imported list to cards. Free card databases only: no paid requests.
export async function POST(request: Request) {
  const { error: denied } = await requireFull();
  if (denied) return denied;
  const payload = (await request.json().catch(() => null)) as { lines?: unknown } | null;
  const lines = Array.isArray(payload?.lines) ? payload.lines : [];
  if (!lines.length || lines.length > IMPORT_MATCH_CHUNK || lines.some((l) => typeof l !== "string")) {
    return Response.json({ error: `Send 1 to ${IMPORT_MATCH_CHUNK} lines.` }, { status: 400 });
  }
  const results: ImportMatchResult[] = await Promise.all((lines as string[]).map(async (line) => {
    try {
      return { ok: true as const, match: await matchLine(line) };
    } catch {
      return { ok: false as const, error: "The card database didn't answer. Try this one again." };
    }
  }));
  return Response.json({ results });
}
