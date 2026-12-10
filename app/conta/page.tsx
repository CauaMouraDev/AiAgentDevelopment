import type { Metadata } from "next";
import { AccountCenter } from "@/components/account/AccountCenter";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };

export default function ContaPage() {
  return (
    <div className="container section-tight">
      <AccountCenter />
    </div>
  );
}
