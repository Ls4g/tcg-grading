import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// Everything needs an account except sign-in, sign-up, the legal pages and How it works.
// Beta access (a redeemed code) is checked on the page and in each API route.
const isPublic = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)", "/terms", "/privacy", "/how-it-works"]);
const isApi = createRouteMatcher(["/api(.*)"]);

export default clerkMiddleware(async (auth, request) => {
  if (isPublic(request)) return;
  const { userId } = await auth();
  if (userId) return;
  if (isApi(request)) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  // Our own sign-in page, not Clerk's hosted Account Portal (accounts.<domain>):
  // in production that sent people to accounts.slabornot.app before its
  // certificate existed. auth.protect() redirects to signInUrl below.
  await auth.protect();
}, { signInUrl: "/sign-in", signUpUrl: "/sign-up" });

export const config = {
  matcher: [
    // Skip Next internals and static files.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
