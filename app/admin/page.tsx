import { redirect } from "next/navigation";
import BetaAdmin from "@/components/account/BetaAdmin";
import { getAccess } from "@/lib/access";

export const metadata = { title: "Beta codes · TCG Grading Check" };

export default async function AdminPage() {
  const access = await getAccess();
  if (!access?.isAdmin) redirect("/");
  return <BetaAdmin />;
}
