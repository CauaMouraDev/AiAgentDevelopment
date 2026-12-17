/**
 * Painel macroeconômico com séries oficiais do Banco Central (SGS) e as medianas do Boletim Focus.
 * Cada valor sai com o código da série, a unidade e a data de referência publicada.
 */
import { unstable_cache } from "next/cache";
import { getJson } from "./market";

type Pt = { data: string; valor: string };
export type MacroCard = {
  id: string; label: string; value: number; unit: string; ref: string; source: string;
  extra?: { label: string; value: number; unit: string };
  note?: string;
};
export type FocusRow = { indicador: string; ano: number; mediana: number; data: string; respondentes: number | null };
export type MacroPanel = { cards: MacroCard[]; focus: FocusRow[] | null; failed: string[]; fetchedAt: string };

const br = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
const ym = (brDate: string) => brDate.slice(3); // "01/11/2026" → "11/2026"

async function series(code: number, monthsBack: number): Promise<Array<{ d: string; v: number }>> {
  const end = new Date(), start = new Date(end.getTime() - monthsBack * 31 * 86400e3);
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados?formato=json&dataInicial=${br(start)}&dataFinal=${br(end)}`;
  const json = (await getJson(url, 6 * 60 * 60)) as Pt[];
  return json.map((p) => ({ d: p.data, v: Number(String(p.valor).replace(",", ".")) })).filter((p) => Number.isFinite(p.v));
}

/** Acumulado de variações mensais (%): Π(1 + v/100) − 1. */
export const accumulate = (monthly: number[]) => (monthly.reduce((a, v) => a * (1 + v / 100), 1) - 1) * 100;

async function monthlyIndex(id: string, label: string, code: number): Promise<MacroCard> {
  const s = await series(code, 15);
  if (s.length < 12) throw new Error(`${label}: menos de 12 meses publicados`);
  const last = s.at(-1)!;
  return {
    id, label, value: last.v, unit: "% no mês", ref: ym(last.d), source: `BCB SGS ${code}`,
    extra: { label: "12 meses", value: accumulate(s.slice(-12).map((x) => x.v)), unit: "%" },
  };
}

async function fetchPanel(): Promise<MacroPanel> {
  const failed: string[] = [];
  const jobs: Array<Promise<MacroCard>> = [
    monthlyIndex("ipca15", "IPCA-15", 7478),
    monthlyIndex("inpc", "INPC", 188),
    monthlyIndex("igpm", "IGP-M", 189),
    series(7811, 3).then((s) => { const l = s.at(-1)!; return { id: "tr", label: "TR (taxa referencial)", value: l.v, unit: "% no mês", ref: ym(l.d), source: "BCB SGS 7811", note: "Corrige a poupança e o FGTS" }; }),
    series(24369, 6).then((s) => { const l = s.at(-1)!; return { id: "desemprego", label: "Desemprego (PNAD Contínua)", value: l.v, unit: "%", ref: ym(l.d), source: "BCB SGS 24369 (IBGE)", note: `Trimestre móvel terminado em ${ym(l.d)}` }; }),
    // Trimestre contra o anterior: série dessazonalizada (22109); contra o mesmo trimestre do ano anterior: série sem ajuste (22099)
    Promise.all([series(22109, 8), series(22099, 18)]).then(([sa, raw]) => {
      const l = sa.at(-1)!, p = sa.at(-2)!;
      const r = raw.at(-1)!, ry = raw.find((x) => x.d === `${r.d.slice(0, 6)}${Number(r.d.slice(6)) - 1}`);
      const q = Number(l.d.slice(3, 5));
      return {
        id: "pib", label: "PIB (trimestre)", value: (l.v / p.v - 1) * 100, unit: "% sobre o trimestre anterior (dessazonalizado)", ref: `${Math.ceil(q / 3)}º tri/${l.d.slice(6)}`,
        source: "BCB SGS 22109 e 22099 (IBGE)", extra: ry && r.d === l.d ? { label: "contra o mesmo trimestre do ano anterior", value: (r.v / ry.v - 1) * 100, unit: "%" } : undefined,
      };
    }),
    series(4380, 14).then((s) => {
      const l = s.at(-1)!, sum12 = s.slice(-12).reduce((a, x) => a + x.v, 0);
      return { id: "pib-mensal", label: "PIB acumulado em 12 meses", value: sum12 / 1e6, unit: "R$ trilhões", ref: ym(l.d), source: "BCB SGS 4380 (valores correntes, estimativa do BCB)" };
    }),
  ];
  const settled = await Promise.allSettled(jobs);
  const cards: MacroCard[] = [];
  settled.forEach((r, i) => (r.status === "fulfilled" ? cards.push(r.value) : failed.push(["IPCA-15", "INPC", "IGP-M", "TR", "Desemprego", "PIB trimestral", "PIB 12 meses"][i])));

  let focus: FocusRow[] | null = null;
  try {
    const y = new Date().getUTCFullYear();
    const filter = encodeURIComponent(`(Indicador eq 'IPCA' or Indicador eq 'Selic' or Indicador eq 'PIB Total' or Indicador eq 'Câmbio') and baseCalculo eq 0 and (DataReferencia eq '${y}' or DataReferencia eq '${y + 1}')`);
    const url = `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$filter=${filter}&$orderby=Data%20desc&$top=300&$format=json&$select=Indicador,IndicadorDetalhe,Data,DataReferencia,Mediana,numeroRespondentes`;
    const json = (await getJson(url, 6 * 60 * 60)) as { value: Array<{ Indicador: string; IndicadorDetalhe?: string | null; Data: string; DataReferencia: string; Mediana: number; numeroRespondentes?: number }> };
    // Só o indicador cheio: linhas com IndicadorDetalhe são recortes (ex.: preços administrados)
    const full = json.value.filter((r) => !r.IndicadorDetalhe);
    const latest = full[0]?.Data;
    const rows = full.filter((r) => r.Data === latest);
    const seen = new Set<string>();
    focus = rows.filter((r) => { const k = `${r.Indicador}|${r.DataReferencia}`; if (seen.has(k)) return false; seen.add(k); return true; })
      .map((r) => ({ indicador: r.Indicador, ano: Number(r.DataReferencia), mediana: r.Mediana, data: r.Data, respondentes: r.numeroRespondentes ?? null }))
      .sort((a, b) => a.indicador.localeCompare(b.indicador) || a.ano - b.ano);
    if (!focus.length) focus = null;
  } catch {
    failed.push("Focus");
  }
  return { cards, focus, failed, fetchedAt: new Date().toISOString() };
}

export const getMacroPanel = unstable_cache(fetchPanel, ["macro-panel-v2"], { revalidate: 6 * 60 * 60 });
