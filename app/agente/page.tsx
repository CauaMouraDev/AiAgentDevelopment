import type { Metadata } from "next";
import { Chat } from "@/components/Chat";
import { FinAgentLogo } from "@/components/brand/FinAgentLogo";
import { AgentIntro } from "@/components/brand/AgentIntro";

export const metadata: Metadata = {
  title: "FinAgent AI",
  description: "Tire dúvidas sobre investimentos, indicadores e simulações com o agente de IA da Monixing.",
};

export default function AgentPage() {
  return (
    <div className="container section-tight">
      <span className="eyebrow">Agente de IA</span>
      <div className="agent-head">
        <FinAgentLogo size={60} clickToAnalyze hoverAnalyze label="Logo do FinAgent AI" />
        <h1 style={{ fontSize: "2rem" }}>FinAgent AI</h1>
      </div>
      <p className="muted" style={{ marginBottom: 20 }}>
        Consulta Selic, CDI e IPCA no Banco Central, cotações da B3 e de criptos, calcula juros compostos e compara
        aplicações mostrando valores brutos, líquidos e reais.
      </p>
      <div className="chat-page">
        <Chat />
        <AgentIntro size={150} />
      </div>
    </div>
  );
}
