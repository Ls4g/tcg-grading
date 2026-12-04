import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import AuthShell from "@/components/account/AuthShell";

export default function SignUpPage() {
  return (
    <AuthShell title="Grading Check" intro="Create an account, then enter your beta code.">
      <SignUp />
      <p className="mt-4 text-center text-xs text-[var(--muted)]">
        By creating an account you agree to the <Link href="/terms" className="font-bold underline">Terms</Link> and{" "}
        <Link href="/privacy" className="font-bold underline">Privacy Policy</Link>.
      </p>
    </AuthShell>
  );
}
