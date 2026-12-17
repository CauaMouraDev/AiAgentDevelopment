import type { Metadata } from "next";
import { UnsubscribePanel } from "@/components/UnsubscribePanel";
import { LEGAL } from "@/content/site";
import { maskEmail, verifyUnsubscribe } from "@/lib/unsubscribe";

export const metadata: Metadata = {
  title: "Cancelar inscrição na newsletter",
  robots: { index: false },
  // O token do link não vaza para outros sites pelo cabeçalho Referer
  referrer: "no-referrer",
};

export default async function CancelarPage({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  const { t } = await searchParams;
  const raw = typeof t === "string" ? t : null;
  const email = raw ? verifyUnsubscribe(raw) : null;
  return (
    <section className="section">
      <div className="container">
        <div className="cta">
          <span className="eyebrow">Monixing Daily</span>
          <h1>Cancelar inscrição</h1>
          <p className="lead" style={{ marginBottom: 24 }}>
            {email ? "Confirme abaixo. O e-mail é removido da lista na hora." : "Escolha uma das formas abaixo. O e-mail é removido da lista na hora."}
          </p>
          <UnsubscribePanel
            token={email ? raw : null}
            masked={email ? maskEmail(email) : null}
            invalid={Boolean(raw) && !email}
            contact={LEGAL.encarregadoEmail || LEGAL.emailContato}
          />
        </div>
      </div>
    </section>
  );
}
