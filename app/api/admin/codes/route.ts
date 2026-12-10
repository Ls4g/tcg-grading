import { requireAdmin } from "@/lib/access";
import { createCodes, listCodes, setCodeDisabled } from "@/lib/beta";

// Admin only: list, create and switch off beta codes.
export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  return Response.json({ codes: await listCodes() });
}

export async function POST(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;
  const body = (await request.json().catch(() => null)) as { count?: unknown; note?: unknown } | null;
  const count = Math.min(50, Math.max(1, Math.floor(Number(body?.count) || 1)));
  const note = typeof body?.note === "string" && body.note.trim() ? body.note.trim().slice(0, 80) : null;
  return Response.json({ created: await createCodes(count, note) });
}

export async function PATCH(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;
  const body = (await request.json().catch(() => null)) as { code?: unknown; disabled?: unknown } | null;
  if (typeof body?.code !== "string") return Response.json({ error: "Which code?" }, { status: 400 });
  const ok = await setCodeDisabled(body.code, body.disabled !== false);
  return ok ? Response.json({ ok: true }) : Response.json({ error: "No such code." }, { status: 404 });
}
