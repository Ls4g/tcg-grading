import { redirect } from "next/navigation";
import BetaAdmin from "@/components/account/BetaAdmin";
import AccountAdmin from "@/components/account/AccountAdmin";
import FreeTierSwitch from "@/components/account/FreeTierSwitch";
import { getAccess } from "@/lib/access";
import { FREE_CHECKS } from "@/lib/plans";

export const metadata = { title: "Admin · Slabrador" };

export default async function AdminPage() {
  const access = await getAccess();
  if (!access?.isAdmin) redirect("/");
  return <BetaAdmin><FreeTierSwitch checks={FREE_CHECKS} /><AccountAdmin /></BetaAdmin>;
}
