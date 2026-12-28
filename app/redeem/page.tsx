import type { Metadata } from "next";
import { redirect } from "next/navigation";
import BetaGate from "@/components/account/BetaGate";
import { getAccess } from "@/lib/access";

export const metadata: Metadata = { title: "Beta code · Slabrador" };

// Where an account without one enters a beta code.
export default async function RedeemPage() {
  const access = await getAccess();
  if (!access || access.tier === "tester" || access.tier === "none") redirect("/");
  return <BetaGate email={access.email} optional />;
}
