/**
 * Explicação determinística de uma simulação de renda fixa, montada só com os campos devolvidos pelo núcleo.
 * Usada quando o modelo de linguagem não responde (sem chave, limite, timeout) ou quando a conferência
 * encontra números sem fonte na resposta do modelo.
 */
import type { simulacaoRendaFixa } from "./tools";

type Out = Extract<ReturnType<typeof simulacaoRendaFixa>, { ok: true }>;

const brl = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const n = (v: number, d = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const br = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;

export function explainRF(o: Out, product?: string | null): string {
  const v = o.valores;
  const du = Number.isInteger(o.dias_uteis) ? String(o.dias_uteis) : n(o.dias_uteis);
  const lines = [
    `**${product ? product + ": " : ""}${brl(v.aplicado)} viram ${brl(v.liquido)} líquidos** em ${br(o.data_final)} (aplicação em ${br(o.data_inicio)}).`,
    "",
    `- Valor bruto: ${brl(v.bruto)} (rendimento bruto de ${brl(v.rendimento_bruto)})`,
    v.iof ? `- IOF: ${brl(v.iof)} (${n(o.aliquota_iof_percentual, 0)}% do rendimento, resgate antes de 30 dias)` : null,
    o.aliquota_ir_percentual > 0
      ? `- IR: ${brl(v.ir)} = ${n(o.aliquota_ir_percentual, 1)}% sobre ${brl(v.base_do_ir)} (${o.dias_corridos} dias corridos)`
      : "- IR: isento",
    `- Ganho líquido: ${brl(v.ganho_liquido)}`,
    "",
    `Conta: ${o.conta}.`,
    `Prazo: ${du} dias úteis e ${o.dias_corridos} corridos. ${o.convencao}`,
    `CDI usado: ${n(o.cdi_usado_percentual)}% a.a.${o.cdi_data_referencia ? ` (referência ${o.cdi_data_referencia})` : ""}.`,
    ...o.avisos.map((a) => `- ${a}`),
  ];
  return lines.filter((l) => l !== null).join("\n");
}
