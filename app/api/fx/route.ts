import { requireBeta } from "@/lib/access";
import { usdToGbp } from "@/lib/tcgGrading/market";

// USD -> GBP for showing US ungraded prices to UK users, always as a conversion.
export async function GET() {
  const { error: denied } = await requireBeta();
  if (denied) return denied;
  return Response.json({ usdToGbp: await usdToGbp() });
}
