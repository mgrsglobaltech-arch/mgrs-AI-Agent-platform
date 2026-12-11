import { AuthForm } from "@/components/auth-form";
import { loginAction } from "../actions";

export default function LoginPage() {
  return (
    <AuthForm
      title="Log in" subtitle="Welcome back." submit="Log in" action={loginAction}
      fields={[
        { name: "email", label: "Email", type: "email", autoComplete: "email" },
        { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
      ]}
      footer={{ text: "New to MGRS?", href: "/signup", link: "Create an account" }}
    />
  );
}
