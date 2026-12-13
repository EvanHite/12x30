import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";
import { PEOPLE } from "@/lib/people";

export const metadata: Metadata = { title: "Log in · 12×30" };

export default function LoginPage() {
  return (
    <main className="login">
      <LoginForm people={PEOPLE} />
    </main>
  );
}
