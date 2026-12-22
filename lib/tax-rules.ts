/**
 * Regras fiscais usadas nas contas do site, com vigência e situação da conferência. A regra certa é a da DATA DO FATO
 * (emissão do título, resgate ou venda), não a de hoje: `rulesAt` devolve as que valem numa data.
 * Os números vêm das mesmas constantes que os cálculos usam (os testes comparam as duas coisas).
 */
import { IR5, IR5_INICIO, IR5_LEI } from "./ir-isentos";
import { DARF_MIN, RV_EXEMPT_SALES, RV_RATES } from "./rv-tax";

/** "secundaria": conferida em mais de uma fonte pública, mas sem leitura do texto oficial. */
export type RuleCheck = "oficial" | "secundaria";
export type TaxRule = {
  id: string; subject: string; rule: string; rate: number | null;
  /** Data que decide se a regra vale. */
  basis: "emissão" | "resgate" | "venda";
  from: string | null; to: string | null; // inclusive; null = sem limite conhecido
  law: string; check: RuleCheck;
};
const p = (v: number) => `${(v * 100).toLocaleString("pt-BR")}%`;

export const TAX_RULES: TaxRule[] = [
  { id: "rf-ir", subject: "Renda fixa tributada (CDB, Tesouro, debênture comum)", rule: "22,5% até 180 dias corridos; 20% de 181 a 360; 17,5% de 361 a 720; 15% acima de 720, sobre o rendimento", rate: null, basis: "resgate", from: "2005-01-01", to: null, law: "Lei 11.033/2004", check: "secundaria" },
  { id: "rf-iof", subject: "Resgate de renda fixa antes de 30 dias", rule: "IOF de 96% do rendimento no 1º dia a 3% no 29º; zero a partir do 30º. Sai antes do IR", rate: null, basis: "resgate", from: null, to: null, law: "Decreto 6.306/2007", check: "secundaria" },
  { id: "isentos-antigos", subject: "LCI, LCA, CRI, CRA e LIG (pessoa física)", rule: "Isentos até o vencimento, inclusive se vendidos antes no mercado secundário", rate: 0, basis: "emissão", from: null, to: "2026-12-31", law: IR5_LEI, check: "secundaria" },
  { id: "isentos-novos", subject: "LCI, LCA, CRI, CRA e LIG (pessoa física)", rule: `IR de ${p(IR5)} sobre o rendimento, em qualquer prazo`, rate: IR5, basis: "emissão", from: IR5_INICIO, to: null, law: IR5_LEI, check: "secundaria" },
  { id: "isentos-sempre", subject: "Poupança e debêntures incentivadas (pessoa física)", rule: "Isentas", rate: 0, basis: "resgate", from: null, to: null, law: "Lei 12.431/2011 (debêntures)", check: "secundaria" },
  { id: "rv-comum", subject: "Ações, ETFs de ações, BDRs e opções em operações comuns", rule: `${p(RV_RATES.comum)} sobre o lucro do mês, já descontado o prejuízo acumulado de operações comuns`, rate: RV_RATES.comum, basis: "venda", from: null, to: null, law: "Lei 11.033/2004", check: "secundaria" },
  { id: "rv-isencao", subject: "Ações à vista em operações comuns", rule: `Lucro isento no mês em que as vendas somam até R$ ${RV_EXEMPT_SALES.toLocaleString("pt-BR")}. Não vale para ETFs, BDRs, FIIs nem day trade`, rate: 0, basis: "venda", from: null, to: null, law: "Lei 11.033/2004", check: "secundaria" },
  { id: "rv-daytrade", subject: "Day trade", rule: `${p(RV_RATES.daytrade)} sobre o lucro do mês; prejuízo só compensa day trade`, rate: RV_RATES.daytrade, basis: "venda", from: null, to: null, law: "Lei 11.033/2004", check: "secundaria" },
  { id: "rv-fii", subject: "Venda de cotas de FII e Fiagro", rule: `${p(RV_RATES.fii)} sobre o lucro; prejuízo só compensa FII e Fiagro`, rate: RV_RATES.fii, basis: "venda", from: null, to: null, law: "Regulamentação da Receita Federal", check: "secundaria" },
  { id: "rv-darf", subject: "Pagamento do IR da bolsa", rule: `DARF 6015 até o último dia útil do mês seguinte; abaixo de R$ ${DARF_MIN} acumula para o próximo`, rate: null, basis: "venda", from: null, to: null, law: "Regulamentação da Receita Federal", check: "secundaria" },
];

export const rulesAt = (date: string, rules = TAX_RULES) => rules.filter((r) => (!r.from || date >= r.from) && (!r.to || date <= r.to));
