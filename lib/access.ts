// Who is asking, and what may they use? Accounts are Clerk; beta access is a
// redeemed code (lib/beta.ts). Admins are the emails in ADMIN_EMAILS and
// always have access.

import { auth, currentUser } from "@clerk/nextjs/server";
import { isPaid, readAccount, readAllowance } from "./account.ts";
import { isMember } from "./beta.ts";
import { freeTierOn } from "./freeTier.ts";
import type { Allowance } from "./plans.ts";

/**
 * tester: a beta code or an admin email; everything, with no limit of its own.
 * paid: a monthly plan or a pack; everything, counted.
 * free: a few single cards a week, while the free tier is on.
 * none: has to enter a beta code first.
 */
export type Tier = "tester" | "paid" | "free" | "none";
export type Access = { userId: string; email: string | null; isAdmin: boolean; tier: Tier };

export function adminEmails(env: Record<string, string | undefined> = process.env) {
  return (env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

async function tierOf(userId: string): Promise<Tier> {
  if (await isMember(userId)) return "tester";
  const [account, on] = await Promise.all([readAccount(userId), freeTierOn()]);
  return isPaid(account) ? "paid" : on ? "free" : "none";
}

export async function getAccess(): Promise<Access | null> {
  const { userId } = await auth();
  if (!userId) return null;
  const user = await currentUser();
  const email = user?.primaryEmailAddress?.emailAddress?.toLowerCase() ?? null;
  const verified = user?.primaryEmailAddress?.verification?.status === "verified";
  const isAdmin = Boolean(email && verified && adminEmails().includes(email));
  return { userId, email, isAdmin, tier: isAdmin ? "tester" : await tierOf(userId) };
}

type Checked = { access: Access; error: null } | { access: null; error: Response };
const refuse = (error: string, status: number): Checked => ({ access: null, error: Response.json({ error }, { status }) });

/** For API routes any account can use: the caller's access, or an error response to return. */
export async function requireAccess(): Promise<Checked> {
  const access = await getAccess();
  if (!access) return refuse("Sign in first.", 401);
  if (access.tier === "none") return refuse("Enter your beta code to use lookups.", 403);
  return { access, error: null };
}

/** For tools that free accounts don't get: the binder check and importing a list. */
export async function requireFull(): Promise<Checked> {
  const found = await requireAccess();
  return found.access?.tier === "free" ? refuse("Checking many cards at once isn't part of the free tier.", 403) : found;
}

export async function requireAdmin(): Promise<Checked> {
  const access = await getAccess();
  return access?.isAdmin ? { access, error: null } : refuse("Admins only.", 403);
}

/** What the account has left to check; null for testers, who aren't counted. */
export async function allowanceFor(access: Access): Promise<Allowance | null> {
  return access.tier === "tester" ? null : readAllowance(access.userId);
}

/** Tells the page what's left after a request, so it can show it without asking again. */
export async function allowanceHeader(access: Access): Promise<HeadersInit> {
  const left = await allowanceFor(access).catch(() => null);
  return left ? { "x-allowance": JSON.stringify(left) } : {};
}
