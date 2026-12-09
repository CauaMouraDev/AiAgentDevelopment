import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";

export const metadata: Metadata = {
  title: "Entrar ou criar conta",
  description: "Acesse sua conta Monixing com e-mail, Google ou Apple.",
  robots: { index: false },
};

export default function EntrarPage() {
  return (
    <div className="container section-tight auth-page">
      <Suspense fallback={<div className="auth-card card" aria-busy="true" />}>
        <AuthForm />
      </Suspense>
    </div>
  );
}
