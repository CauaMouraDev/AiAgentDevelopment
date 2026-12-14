"use client";

import { useEffect, useRef } from "react";
import { FixedIncomeTool, PassiveIncomeTool, ValuationTool } from "./InvestTools";
import { BondTool, LoanTool, PerformanceTool, RiskTool } from "./MarketTools";
import { ModeProvider, ModeSwitch } from "./kit";
import { CashVsInstallmentsTool } from "./CashVsInstallments";

const INDEX = [
  ["renda-fixa", "CDB × LCI"], ["renda-passiva", "Renda passiva"], ["preco-justo", "Preço justo"], ["financiamento", "Financiamento"], ["avista-parcelado", "À vista × parcelado"],
  ["risco", "Gestão de risco"], ["marcacao", "Marcação a mercado"], ["desempenho", "Raio-X de desempenho"],
] as const;

/** Painel de ferramentas com alternância Simples / Avançado e entrada animada dos cartões. */
export function ToolsBoard({ live, cdiDate, ...rates }: { cdi: number; ipca: number; selic: number; live: boolean; cdiDate?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = root.current?.querySelectorAll(".tool");
    if (!els) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -10% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return (
    <ModeProvider>
      <div className="tools-bar">
        <ModeSwitch />
        <nav className="tools-index" aria-label="Ferramentas">
          {INDEX.map(([id, l]) => <a key={id} href={`#${id}`}>{l}</a>)}
        </nav>
      </div>
      <h2 className="sr-only">Calculadoras</h2>
      <div className="tools" ref={root}>
        <FixedIncomeTool {...rates} />
        <PassiveIncomeTool {...rates} />
        <ValuationTool {...rates} />
        <LoanTool />
        <CashVsInstallmentsTool cdi={rates.cdi} cdiLive={live} cdiDate={cdiDate} />
        <RiskTool />
        <BondTool {...rates} />
        <PerformanceTool {...rates} />
      </div>
    </ModeProvider>
  );
}
