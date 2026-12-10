import type { Metadata } from "next";
import { NewPasswordForm } from "@/components/auth/NewPasswordForm";

export const metadata: Metadata = { title: "Criar nova senha", robots: { index: false } };

export default function NovaSenhaPage() {
  return <NewPasswordForm />;
}
