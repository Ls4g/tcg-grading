import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import AuthShell, { BoxLoading } from "@/components/account/AuthShell";
import { CLERK_BOX } from "@/lib/clerkLook";
import { FREE_CHECKS } from "@/lib/freeLimits";
import { freeTierOn } from "@/lib/freeTier";

// The free tier can be switched on or off at any time.
export const dynamic = "force-dynamic";

export default async function SignUpPage() {
  return (
    <AuthShell intro={await freeTierOn() ? `Create an account and check ${FREE_CHECKS} cards a week for free.` : "Create an account, then enter your beta code to start checking cards."}>
      <SignUp appearance={CLERK_BOX} fallback={<BoxLoading />} />
      <p className="mt-4 text-center text-xs text-white/85">
        By creating an account you agree to the <Link href="/terms" className="font-bold underline">Terms</Link> and{" "}
        <Link href="/privacy" className="font-bold underline">Privacy Policy</Link>.
      </p>
    </AuthShell>
  );
}
