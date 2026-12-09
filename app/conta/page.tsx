import type { Metadata } from "next";
import { AccountPanel } from "@/components/auth/AccountPanel";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };

export default function ContaPage() {
  return (
    <div className="container section-tight auth-page">
      <AccountPanel />
    </div>
  );
}
