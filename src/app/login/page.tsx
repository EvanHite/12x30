import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "Log in · 12×30" };

export default function LoginPage() {
  return (
    <main className="login">
      <LoginForm />
    </main>
  );
}
