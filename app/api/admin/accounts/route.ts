import { clerkClient } from "@clerk/nextjs/server";
import { requireAdmin } from "@/lib/access";
import { addMonths, addPack, allowanceOf, endPlan, readAccount, removePack, setPlan, type Pack } from "@/lib/account";
import { isMember } from "@/lib/beta";
import { freeTierOn } from "@/lib/freeTier";
import { PLANS, type Allowance, type PlanId } from "@/lib/plans";

export type AdminAccount = { email: string; tester: boolean; allowance: Allowance; packs: Pack[] };

async function findUser(email: string): Promise<string | null> {
  const found = await (await clerkClient()).users.getUserList({ emailAddress: [email], limit: 1 });
  return found.data[0]?.id ?? null;
}

async function describe(userId: string, email: string): Promise<AdminAccount> {
  const [account, on, tester] = await Promise.all([readAccount(userId), freeTierOn(), isMember(userId)]);
  return { email, tester, allowance: allowanceOf(account, on), packs: account.packs };
}

// Admin only: look an account up by email, and give or take away a plan or
// pack. Until payments are built this is the only way to get either.
export async function POST(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;
  const body = (await request.json().catch(() => null)) as { email?: unknown; action?: unknown; plan?: unknown; pack?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email.includes("@")) return Response.json({ error: "Enter the account's email." }, { status: 400 });
  try {
    const userId = await findUser(email);
    if (!userId) return Response.json({ error: "No account uses that email." }, { status: 404 });
    if (body?.action === "pack") await addPack(userId, `admin-${crypto.randomUUID()}`);
    else if (body?.action === "remove-pack" && typeof body.pack === "string") await removePack(userId, body.pack);
    else if (body?.action === "end-plan") await endPlan(userId);
    else if (body?.action === "plan" && typeof body.plan === "string" && Object.hasOwn(PLANS, body.plan)) await setPlan(userId, body.plan as PlanId, addMonths(new Date(), 1));
    else if (body?.action !== "find") return Response.json({ error: "Unknown action." }, { status: 400 });
    return Response.json(await describe(userId, email));
  } catch {
    return Response.json({ error: "Couldn't do that right now. Look the account up again to see where it stands." }, { status: 502 });
  }
}
