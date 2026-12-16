import type { Metadata, Viewport } from "next";
// Fonte própria Monixing Sans, hospedada no próprio site (public/fonts, declarada em globals.css)
import "./globals.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { RouteTransitions } from "@/components/RouteTransitions";
import { ChatWidget } from "@/components/ChatWidget";
import { Suspense } from "react";
import { TickerTape } from "@/components/brand/TickerTape";
import { TechMotion } from "@/components/brand/TechMotion";
import { LiveRefresh } from "@/components/brand/LiveRefresh";
import { CookieNotice } from "@/components/CookieNotice";
import { Ambient } from "@/components/brand/Ambient";
import { SITE_URL } from "@/lib/site-url";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Monixing | Fix your pocket!", template: "%s | Monixing" },
  description:
    "Consultoria financeira Monixing: monte sua carteira de investimentos, aprenda indicadores, acompanhe renda fixa, ações, FIIs e criptos e tire dúvidas com o FinAgent AI.",
  openGraph: { images: [{ url: "/og.png", width: 1200, height: 630, alt: "Monixing - Fix your pocket!" }] },
};

/** Barra do navegador no celular na cor de fundo da nova marca. */
export const viewport: Viewport = { themeColor: "#050b16" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body>
        {/* Aplica a preferência "pausar animações" antes da primeira pintura (sem rastreamento: só lê o localStorage) */}
        <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("mx-motion")==="off")document.documentElement.dataset.motion="off"}catch(e){}` }} />
        <a href="#conteudo" className="skip-link">Pular para o conteúdo</a>
        <Header />
        <Suspense fallback={<div className="tape tape-empty" aria-hidden />}>
          <TickerTape />
        </Suspense>
        <main id="conteudo" tabIndex={-1}>{children}</main>
        <Footer />
        <ChatWidget />
        <LiveRefresh />
        <RouteTransitions />
        <TechMotion />
        <CookieNotice />
        <Ambient />
      </body>
    </html>
  );
}
