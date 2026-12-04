import { SignIn } from "@clerk/nextjs";
import AuthShell from "@/components/account/AuthShell";

export default function SignInPage() {
  return (
    <AuthShell title="Grading Check" intro="Sign in to check whether your card is worth grading.">
      <SignIn />
    </AuthShell>
  );
}
