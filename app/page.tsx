import type { Metadata } from "next";
import BetaGate from "@/components/account/BetaGate";
import GradingTool from "@/components/grading/GradingTool";
import SiteFooter from "@/components/legal/SiteFooter";
import { allowanceFor, getAccess } from "@/lib/access";

export const metadata: Metadata = {
  title: "Slabrador",
  description: "Graded sold prices by company and grade, and whether grading a card pays.",
};

// proxy.ts sends signed-out visitors to sign in. Signed-in accounts need a
// redeemed beta code (or an admin email) before the paid lookups open, unless
// they have a plan or pack, or the free tier is on.
export default async function GradingPage() {
  const access = await getAccess();
  if (!access || access.tier === "none") return <BetaGate email={access?.email ?? null} />;
  return (
    <>
      <GradingTool isAdmin={access.isAdmin} allowance={await allowanceFor(access)} />
      <SiteFooter />
    </>
  );
}
