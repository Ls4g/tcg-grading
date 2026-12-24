import { SignIn } from "@clerk/nextjs";
import AuthShell, { BoxLoading } from "@/components/account/AuthShell";
import { CLERK_BOX } from "@/lib/clerkLook";

export default function SignInPage() {
  return (
    <AuthShell intro="No photo guessing. Just what your card actually sells for at every grade, and whether grading pays after fees.">
      <SignIn appearance={CLERK_BOX} fallback={<BoxLoading />} />
    </AuthShell>
  );
}
