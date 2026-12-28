import { requireAdmin } from "@/lib/access";
import { freeShare, freeTierOn, readShare, setFreeTier } from "@/lib/freeTier";

export type FreeTierStatus = { on: boolean; usedToday: number; share: number };

const status = async (): Promise<FreeTierStatus> => ({ on: await freeTierOn(), usedToday: (await readShare()).checks, share: freeShare() });

// Admin only: is the free tier on, and how much of today's share is used.
export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  return Response.json(await status());
}

export async function POST(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;
  const body = (await request.json().catch(() => null)) as { on?: unknown } | null;
  if (typeof body?.on !== "boolean") return Response.json({ error: "On or off?" }, { status: 400 });
  try {
    await setFreeTier(body.on);
    return Response.json(await status());
  } catch {
    return Response.json({ error: "Couldn't save that. Nothing has changed." }, { status: 502 });
  }
}
