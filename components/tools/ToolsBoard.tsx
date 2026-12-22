"use client";

import { Suspense, useEffect, useRef, type ReactNode } from "react";
import { FixedIncomeTool, PassiveIncomeTool, ValuationTool } from "./InvestTools";
import { BondTool, LoanTool, PerformanceTool, RiskTool } from "./MarketTools";
import { ModeProvider, ModeSwitch } from "./kit";
import { CashVsInstallmentsTool } from "./CashVsInstallments";
import { CouponTool } from "./CouponTool";
import { RedeemTool } from "./RedeemTool";
import { StockTaxTool } from "./StockTaxTool";
import { DcfTool, MonteCarloTool, TermStructureTool } from "./ProTools";
import type { TesouroBond } from "@/lib/tesouro";

const INDEX = [
  ["renda-fixa", "CDB × LCI"], ["resgate", "Resgate parcial"], ["curva", "Curva de juros"], ["renda-passiva", "Renda passiva"], ["monte-carlo", "Monte Carlo"], ["preco-justo", "Preço justo"], ["dcf", "DCF"], ["financiamento", "Financiamento"], ["avista-parcelado", "À vista × parcelado"],
  ["ir-bolsa", "IR de ações e FIIs"], ["risco", "Gestão de risco"], ["marcacao", "Marcação a mercado"], ["cupons", "Tesouro com cupons"], ["desempenho", "Raio-X de desempenho"],
] as const;

/** Cada calculadora num limite de Suspense: o React prepara (hidrata) uma por vez e libera o navegador entre elas. */
const Slot = ({ children }: { children: ReactNode }) => <Suspense fallback={null}>{children}</Suspense>;

/** Painel de ferramentas com alternância Simples / Avançado e entrada animada dos cartões. */
export function ToolsBoard({ live, cdiDate, bonds, bondsSource, ...rates }: { cdi: number; ipca: number; selic: number; live: boolean; cdiDate?: string; bonds: TesouroBond[]; bondsSource: string | null }) {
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
        <Slot><FixedIncomeTool {...rates} /></Slot>
        <Slot><RedeemTool cdi={rates.cdi} /></Slot>
        <Slot><TermStructureTool bonds={bonds} source={bondsSource} ipca={rates.ipca} /></Slot>
        <Slot><PassiveIncomeTool {...rates} /></Slot>
        <Slot><MonteCarloTool /></Slot>
        <Slot><ValuationTool {...rates} /></Slot>
        <Slot><DcfTool {...rates} /></Slot>
        <Slot><LoanTool /></Slot>
        <Slot><CashVsInstallmentsTool cdi={rates.cdi} ipca={rates.ipca} cdiLive={live} cdiDate={cdiDate} /></Slot>
        <Slot><StockTaxTool /></Slot>
        <Slot><RiskTool /></Slot>
        <Slot><BondTool {...rates} /></Slot>
        <Slot><CouponTool bonds={bonds} source={bondsSource} cdi={rates.cdi} ipca={rates.ipca} /></Slot>
        <Slot><PerformanceTool {...rates} /></Slot>
      </div>
    </ModeProvider>
  );
}
