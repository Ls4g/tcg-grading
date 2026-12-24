import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import AuthShell, { BoxLoading } from "@/components/account/AuthShell";
import { CLERK_BOX } from "@/lib/clerkLook";

export default function SignUpPage() {
  return (
    <AuthShell intro="Create an account, then enter your beta code to start checking cards.">
      <SignUp appearance={CLERK_BOX} fallback={<BoxLoading />} />
      <p className="mt-4 text-center text-xs text-white/85">
        By creating an account you agree to the <Link href="/terms" className="font-bold underline">Terms</Link> and{" "}
        <Link href="/privacy" className="font-bold underline">Privacy Policy</Link>.
      </p>
    </AuthShell>
  );
}
