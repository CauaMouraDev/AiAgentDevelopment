import type { Metadata } from "next";
import { Chat } from "@/components/Chat";

export const metadata: Metadata = {
  title: "FinAgent AI",
  description: "Tire dúvidas sobre investimentos, indicadores e simulações com o agente de IA da Monixing.",
};

export default function AgentPage() {
  return (
    <div className="container section-tight">
      <span className="eyebrow">Agente de IA</span>
      <h1 style={{ fontSize: "2rem" }}>FinAgent AI</h1>
      <p className="muted" style={{ marginBottom: 20 }}>
        Consulta Selic, CDI e IPCA no Banco Central, cotações da B3 e de criptos, calcula juros compostos e compara
        aplicações mostrando valores brutos, líquidos e reais.
      </p>
      <div className="chat-page">
        <Chat />
      </div>
    </div>
  );
}
