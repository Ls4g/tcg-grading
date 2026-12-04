import { auth, currentUser } from "@clerk/nextjs/server";
import { RedeemError, redeemCode } from "@/lib/beta";

// A signed-in account redeems its one-time beta code.
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.slice(0, 40) : "";
  if (!code.trim()) return Response.json({ error: "Enter your beta code." }, { status: 400 });
  const user = await currentUser();
  try {
    await redeemCode(userId, user?.primaryEmailAddress?.emailAddress ?? null, code);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof RedeemError) return Response.json({ error: error.message }, { status: 400 });
    return Response.json({ error: "Couldn't check the code right now. Try again." }, { status: 502 });
  }
}
