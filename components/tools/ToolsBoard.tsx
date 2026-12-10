"use client";

import { useEffect, useRef } from "react";
import { FixedIncomeTool, PassiveIncomeTool, ValuationTool } from "./InvestTools";
import { BondTool, LoanTool, PerformanceTool, RiskTool } from "./MarketTools";
import { ModeProvider, ModeSwitch } from "./kit";

const INDEX = [
  ["renda-fixa", "CDB × LCI"], ["renda-passiva", "Renda passiva"], ["preco-justo", "Preço justo"], ["financiamento", "Financiamento"],
  ["risco", "Gestão de risco"], ["marcacao", "Marcação a mercado"], ["desempenho", "Raio-X de desempenho"],
] as const;

/** Painel de ferramentas com alternância Simples / Avançado e entrada animada dos cartões. */
export function ToolsBoard(rates: { cdi: number; ipca: number; selic: number }) {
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
        <RiskTool />
        <BondTool {...rates} />
        <PerformanceTool {...rates} />
      </div>
    </ModeProvider>
  );
}
