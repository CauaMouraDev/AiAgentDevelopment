import type { MacroPanel as Panel } from "@/lib/macro";

const n = (v: number, d = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (v: number, d = 2) => `${v > 0 ? "+" : ""}${n(v, d)}`;
const FOCUS_LABEL: Record<string, string> = { IPCA: "IPCA (%)", Selic: "Selic no fim do ano (% a.a.)", "PIB Total": "PIB (crescimento %)", "Câmbio": "Dólar no fim do ano (R$)" };

/** Painel macroeconômico: séries oficiais do BCB/IBGE e medianas do Boletim Focus, cada uma com fonte e data. */
export function MacroPanel({ data }: { data: Panel }) {
  const years = data.focus ? [...new Set(data.focus.map((r) => r.ano))].sort() : [];
  const inds = data.focus ? [...new Set(data.focus.map((r) => r.indicador))] : [];
  const focusDate = data.focus?.[0]?.data.split("-").reverse().join("/");
  return (
    <div className="macro">
      <ul className="macro-grid">
        {data.cards.map((c) => (
          <li key={c.id} className="card macro-card">
            <span className="macro-k">{c.label}</span>
            <b className={c.unit.startsWith("%") && c.id !== "desemprego" && c.id !== "tr" ? (c.value >= 0 ? "" : "down") : ""}>
              {c.id === "pib" || c.unit === "% no mês" ? signed(c.value) : n(c.value, c.id === "tr" ? 4 : 2)}{c.unit.startsWith("%") ? "%" : ""}
            </b>
            <small>{[c.unit.startsWith("%") ? c.unit.replace(/^%\s?/, "") : c.unit, `ref. ${c.ref}`].filter(Boolean).join(" · ")}</small>
            {c.extra && <small className="macro-extra">{c.extra.label}: <strong>{signed(c.extra.value)}%</strong></small>}
            {c.note && <small className="dim">{c.note}</small>}
            <small className="macro-src">{c.source}</small>
          </li>
        ))}
      </ul>
      {data.focus ? (
        <div className="table-wrap macro-focus" tabIndex={0} role="region" aria-label="Projeções do Boletim Focus">
          <table>
            <caption className="sr-only">Medianas do Boletim Focus</caption>
            <thead><tr><th>Boletim Focus · mediana</th>{years.map((y) => <th key={y} className="num">{y}</th>)}</tr></thead>
            <tbody>{inds.map((i) => (
              <tr key={i}><td>{FOCUS_LABEL[i] ?? i}</td>{years.map((y) => { const r = data.focus!.find((x) => x.indicador === i && x.ano === y); return <td key={y} className="num">{r ? n(r.mediana) : "—"}</td>; })}</tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className="notice">Projeções do Focus indisponíveis agora (Banco Central fora do ar). Os demais dados seguem acima.</p>}
      <p className="dim macro-foot">
        Fontes: Banco Central do Brasil (SGS{data.focus ? `; Boletim Focus de ${focusDate}, expectativas de mercado, sem viés de cálculo` : ""}) e IBGE.
        Acumulado de 12 meses = produto das variações mensais. Projeções do Focus são medianas de analistas, não previsões do Banco Central nem do site.
        {data.failed.length ? ` Sem resposta agora: ${data.failed.join(", ")}.` : ""}
      </p>
    </div>
  );
}
