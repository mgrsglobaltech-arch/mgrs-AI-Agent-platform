import { AuthForm } from "@/components/auth-form";
import { signupAction } from "../actions";

export default function SignupPage() {
  return (
    <AuthForm
      title="Create your account" subtitle="Set up your business workspace in a minute." submit="Create account"
      action={signupAction}
      fields={[
        { name: "name", label: "Your name", autoComplete: "name" },
        { name: "businessName", label: "Business name", autoComplete: "organization" },
        { name: "email", label: "Work email", type: "email", autoComplete: "email" },
        { name: "password", label: "Password (10+ characters)", type: "password", autoComplete: "new-password" },
      ]}
      footer={{ text: "Already have an account?", href: "/login", link: "Log in" }}
    />
  );
}
