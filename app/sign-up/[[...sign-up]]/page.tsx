import { SignUp } from "@clerk/nextjs";
import AuthShell from "@/components/account/AuthShell";

export default function SignUpPage() {
  return (
    <AuthShell title="Grading Check" intro="Create an account, then enter your beta code.">
      <SignUp />
    </AuthShell>
  );
}
