"use client";

/**
 * Quadro de uma simulação de renda fixa no chat, desenhado direto do retorno estruturado de simular_renda_fixa
 * (nunca do texto do modelo). "Abrir na calculadora" leva os parâmetros pelo sessionStorage desta aba,
 * sem colocar valores na URL nem em registros.
 */
export type RFCalcData = {
  ok: true;
  cenario: string;
  convencao: string;
  data_inicio: string;
  data_final: string;
  dias_corridos: number;
  dias_uteis: number;
  cdi_usado_percentual: number;
  cdi_data_referencia: string | null;
  aliquota_ir_percentual: number;
  aliquota_iof_percentual: number;
  valores: { aplicado: number; bruto: number; rendimento_bruto: number; iof: number; base_do_ir: number; ir: number; liquido: number; ganho_liquido: number };
  formula: string;
  conta: string;
  fontes: string[];
  avisos: string[];
  parametros?: { indexador: string; taxa_percentual: number; tributacao: string; aliquota_fixa_percentual?: number };
};

export const HANDOFF_KEY = "mx-calc-handoff";
export const PREFILL_KEY = "mx-chat-prefill";

const brl = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const n = (v: number, d = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const br = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;

export function CalcCard({ data, product }: { data: RFCalcData; product: string | null }) {
  const v = data.valores;
  const p = data.parametros;
  const canOpen = !!p && p.indexador === "percentual_cdi";
  function open() {
    if (!p) return;
    try {
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({
        tool: "renda-fixa", at: Date.now(), cenario: data.cenario, amount: v.aplicado, days: data.dias_corridos,
        pct: p.taxa_percentual, taxed: p.tributacao === "regressivo", lciTax: p.tributacao === "aliquota_fixa" ? (p.aliquota_fixa_percentual ?? 5) / 100 : 0,
        cdi: data.cdi_usado_percentual, ref: data.cdi_data_referencia,
      }));
    } catch { /* aba anônima sem storage: abre a calculadora com os valores padrão */ }
    window.location.href = "/ferramentas#renda-fixa";
  }
  return (
    <figure className="calc-card" aria-label="Resultado calculado">
      <figcaption className="calc-head">
        <strong>{product ? `${product} · ` : ""}{brl(v.aplicado)} até {br(data.data_final)}</strong>
        <span className="dim">cenário {data.cenario}</span>
      </figcaption>
      <table className="calc-table">
        <tbody>
          <tr><th scope="row">Valor bruto</th><td>{brl(v.bruto)}</td></tr>
          <tr><th scope="row">Rendimento bruto</th><td>{brl(v.rendimento_bruto)}</td></tr>
          {v.iof > 0 && <tr><th scope="row">IOF ({n(data.aliquota_iof_percentual, 0)}%)</th><td>− {brl(v.iof)}</td></tr>}
          <tr><th scope="row">IR ({n(data.aliquota_ir_percentual, 1)}% sobre {brl(v.base_do_ir)})</th><td>{v.ir ? `− ${brl(v.ir)}` : "isento"}</td></tr>
          <tr className="calc-total"><th scope="row">Valor líquido</th><td>{brl(v.liquido)}</td></tr>
          <tr><th scope="row">Ganho líquido</th><td>{brl(v.ganho_liquido)}</td></tr>
        </tbody>
      </table>
      <p className="calc-meta">
        {br(data.data_inicio)} → {br(data.data_final)} · {Number.isInteger(data.dias_uteis) ? data.dias_uteis : n(data.dias_uteis)} dias úteis · {data.dias_corridos} corridos ·
        CDI {n(data.cdi_usado_percentual)}% a.a.{data.cdi_data_referencia ? ` (ref. ${data.cdi_data_referencia})` : ""}
      </p>
      <details className="calc-more">
        <summary>Como calculamos?</summary>
        <p><code>{data.formula}</code></p>
        <p>{data.conta}</p>
        <p>{data.convencao}</p>
        <ul>{data.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
        <p className="dim">Fontes: {data.fontes.join(" · ")}</p>
      </details>
      {canOpen && <button type="button" className="chat-bar-btn calc-open" onClick={open}>Abrir esta conta na calculadora →</button>}
    </figure>
  );
}
