import type { Metadata } from "next";
import { NewsletterForm } from "@/components/NewsletterForm";

export const metadata: Metadata = { title: "Cancelar inscrição na newsletter", robots: { index: false } };

export default function CancelarPage() {
  return (
    <section className="section">
      <div className="container">
        <div className="cta">
          <span className="eyebrow">Monixing Daily</span>
          <h1>Cancelar inscrição</h1>
          <p className="lead" style={{ marginBottom: 24 }}>Informe o e-mail inscrito. Ele é removido da lista na hora.</p>
          <NewsletterForm mode="unsubscribe" />
        </div>
      </div>
    </section>
  );
}
