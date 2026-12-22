import type { Metadata } from "next";
import { Chat } from "@/components/Chat";
import { FinAgentLogo } from "@/components/brand/FinAgentLogo";
import { AgentIntro } from "@/components/brand/AgentIntro";
import { PageCinema } from "@/components/fx/PageCinema";

export const metadata: Metadata = {
  title: "FinAgent AI",
  description: "Tire dúvidas sobre investimentos, indicadores e simulações com o agente de IA da Monixing.",
};

export default function AgentPage() {
  return (
    <>
    <section className="page-head fx-head agent-page-head">
      <PageCinema name="robo-assistente" />
      <div className="container">
        <span className="eyebrow">Agente de IA</span>
        <div className="agent-head">
          <FinAgentLogo size={60} clickToAnalyze hoverAnalyze label="Logo do FinAgent AI" />
          <h1 style={{ fontSize: "2rem" }}>FinAgent AI</h1>
        </div>
        <p className="muted lead-sm">
          Consulta Selic, CDI e IPCA no Banco Central, cotações da B3 e de criptos, calcula juros compostos e compara
          aplicações mostrando valores brutos, líquidos e reais. Os números da resposta passam por uma conferência automática com os cálculos e as fontes, e o que não bater é sinalizado.
        </p>
      </div>
    </section>
    <div className="container section-tight agent-page-body">
      <div className="chat-page">
        <Chat />
        <AgentIntro size={150} />
      </div>
    </div>
    </>
  );
}
