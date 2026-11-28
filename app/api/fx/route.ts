import { isAuthorized } from "@/lib/auth";
import { usdToGbp } from "@/lib/tcgGrading/market";

// USD -> GBP for showing US ungraded prices to UK users, always as a conversion.
export async function GET(request: Request) {
  if (!isAuthorized(request)) return Response.json({ error: "Sign-in is required." }, { status: 401 });
  return Response.json({ usdToGbp: await usdToGbp() });
}
