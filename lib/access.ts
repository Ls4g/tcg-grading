// Who is asking, and may they use the paid lookups? Accounts are Clerk;
// beta access is a redeemed code (lib/beta.ts). Admins are the emails in
// ADMIN_EMAILS and always have access.

import { auth, currentUser } from "@clerk/nextjs/server";
import { isMember } from "./beta.ts";

export type Access = { userId: string; email: string | null; isAdmin: boolean; hasBeta: boolean };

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
  return { userId, email, isAdmin, hasBeta: isAdmin || (await isMember(userId)) };
}

/** For API routes: the caller's access, or an error response to return. */
export async function requireBeta(): Promise<{ access: Access; error: null } | { access: null; error: Response }> {
  const access = await getAccess();
  if (!access) return { access: null, error: Response.json({ error: "Sign in first." }, { status: 401 }) };
  if (!access.hasBeta) return { access: null, error: Response.json({ error: "Enter your beta code to use lookups." }, { status: 403 }) };
  return { access, error: null };
}

export async function requireAdmin(): Promise<{ access: Access; error: null } | { access: null; error: Response }> {
  const access = await getAccess();
  if (!access?.isAdmin) return { access: null, error: Response.json({ error: "Admins only." }, { status: 403 }) };
  return { access, error: null };
}

/**
 * The account a per-account daily limit applies to, or null for none. Beta
 * testers (a redeemed code) and admins have no per-account limit: codes go to
 * a few hand-picked people. The site-wide daily limit still applies to them.
 */
export function limitedUserId(access: Access): string | null {
  return access.isAdmin || access.hasBeta ? null : access.userId;
}
