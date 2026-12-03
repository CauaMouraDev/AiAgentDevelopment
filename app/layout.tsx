import type { Metadata } from "next";
import "./globals.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ChatWidget } from "@/components/ChatWidget";
import { Suspense } from "react";
import { TickerTape } from "@/components/brand/TickerTape";
import { Motion } from "@/components/brand/Motion";
import { LiveRefresh } from "@/components/brand/LiveRefresh";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "Monixing | Fix your pocket!", template: "%s | Monixing" },
  description:
    "Consultoria financeira Monixing: monte sua carteira de investimentos, aprenda indicadores, acompanhe renda fixa, ações, FIIs e criptos e tire dúvidas com o FinAgent AI.",
  openGraph: { images: ["/logo-full.jpg"] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Exo+2:wght@300;500;600;700;800&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap"
        />
      </head>
      <body>
        <Header />
        <Suspense fallback={<div className="tape tape-empty" aria-hidden />}>
          <TickerTape />
        </Suspense>
        <main>{children}</main>
        <Footer />
        <ChatWidget />
        <Motion />
        <LiveRefresh />
      </body>
    </html>
  );
}
