// Who is asking, and may they use the paid lookups? Accounts are Clerk;
// beta access is a redeemed code (lib/beta.ts). Admins are the emails in
// ADMIN_EMAILS and always have access. Everyone else gets the free tier, when
// it is switched on (lib/freeTier.ts).

import { auth, currentUser } from "@clerk/nextjs/server";
import { isMember } from "./beta.ts";
import { freeTierOn } from "./freeTier.ts";

export type Access = { userId: string; email: string | null; isAdmin: boolean; hasBeta: boolean; /** On the free tier: no beta code, and the free tier is on. */ isFree: boolean };

export function adminEmails(env: Record<string, string | undefined> = process.env) {
  return (env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export async function getAccess(): Promise<Access | null> {
  const { userId } = await auth();
  if (!userId) return null;
  const user = await currentUser();
  const email = user?.primaryEmailAddress?.emailAddress?.toLowerCase() ?? null;
  const verified = user?.primaryEmailAddress?.verification?.status === "verified";
  const isAdmin = Boolean(email && verified && adminEmails().includes(email));
  const hasBeta = isAdmin || (await isMember(userId));
  return { userId, email, isAdmin, hasBeta, isFree: !hasBeta && (await freeTierOn()) };
}

/** For API routes any account can use: the caller's access, or an error response to return. */
export async function requireAccess(): Promise<{ access: Access; error: null } | { access: null; error: Response }> {
  const access = await getAccess();
  if (!access) return { access: null, error: Response.json({ error: "Sign in first." }, { status: 401 }) };
  if (!access.hasBeta && !access.isFree) return { access: null, error: Response.json({ error: "Enter your beta code to use lookups." }, { status: 403 }) };
  return { access, error: null };
}

/** For tools that free accounts don't get: the binder check and importing a list. */
export async function requireBeta(): Promise<{ access: Access; error: null } | { access: null; error: Response }> {
  const found = await requireAccess();
  if (found.access?.isFree) return { access: null, error: Response.json({ error: "Checking many cards at once isn't part of the free tier." }, { status: 403 }) };
  return found;
}

export async function requireAdmin(): Promise<{ access: Access; error: null } | { access: null; error: Response }> {
  const access = await getAccess();
  if (!access?.isAdmin) return { access: null, error: Response.json({ error: "Admins only." }, { status: 403 }) };
  return { access, error: null };
}
