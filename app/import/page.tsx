import type { Metadata } from "next";
import { redirect } from "next/navigation";
import BetaGate from "@/components/account/BetaGate";
import ImportTool from "@/components/grading/ImportTool";
import SiteFooter from "@/components/legal/SiteFooter";
import { allowanceFor, getAccess } from "@/lib/access";
import { dailyLimit } from "@/lib/dailyLimit";

export const metadata: Metadata = { title: "Import a list · Slabrador", description: "Check a whole list of cards at once." };

export default async function ImportPage() {
  const access = await getAccess();
  if (access?.tier === "free") redirect("/");
  if (!access || access.tier === "none") return <BetaGate email={access?.email ?? null} />;
  return (
    <>
      {/* Each new card is two searches: graded and ungraded. */}
      <ImportTool cardsPerDay={Math.floor(dailyLimit() / 2)} allowance={await allowanceFor(access)} />
      <SiteFooter />
    </>
  );
}
