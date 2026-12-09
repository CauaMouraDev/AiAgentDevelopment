import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NotFound() {
  return (
    <section className="page-head">
      <div className="container">
        <span className="eyebrow">Erro 404</span>
        <h1>Página não encontrada</h1>
        <p className="lead">O endereço pode ter mudado ou não existir mais.</p>
        <p><Link className="btn btn-primary" href="/">Voltar para o início</Link></p>
      </div>
    </section>
  );
}
