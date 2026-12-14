/**
 * Regras fundamentalistas (puras, rodam no navegador). Cada indicador vira uma bolinha:
 * verde = bom, cinza = neutro, vermelha = ruim, vazia = não se aplica ou sem dado.
 * Faixas inspiradas em Graham, Bazin, Greenblatt (Magic Formula) e práticas de análise de FIIs.
 * Conteúdo educacional: não é recomendação de compra ou venda.
 */

export type Dot = "good" | "mid" | "bad" | "na";
export type Cell = { key: string; label: string; value: string; dot: Dot; why: string };

export type StockData = {
  ticker: string; name?: string | null; sector?: string | null; segment?: string | null; // governança B3
  price: number | null; pl: number | null; pvp: number | null; psr: number | null; dy: number | null; // dy em %
  evEbit: number | null; evEbitda: number | null; mEbit: number | null; mLiq: number | null; liqCorr: number | null;
  roic: number | null; roe: number | null; liq2m: number | null; patrimonio: number | null; divPat: number | null; cresRec5: number | null;
  divLiq?: number | null; ebit12m?: number | null;
};
export type FiiData = {
  ticker: string; segmento: string | null; price: number | null; ffoYield: number | null; dy: number | null; pvp: number | null;
  marketCap: number | null; liquidity: number | null; imoveis: number | null; precoM2: number | null; aluguelM2: number | null; capRate: number | null; vacancia: number | null;
};

const f = (v: number | null | undefined, d = 2, suf = "") => (v == null || !Number.isFinite(v) ? "—" : `${v.toFixed(d).replace(".", ",")}${suf}`);
const big = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  return a >= 1e9 ? `R$ ${(v / 1e9).toFixed(1).replace(".", ",")} bi` : a >= 1e6 ? `R$ ${(v / 1e6).toFixed(1).replace(".", ",")} mi` : `R$ ${(v / 1e3).toFixed(0)} mil`;
};
const band = (v: number | null | undefined, good: (x: number) => boolean, bad: (x: number) => boolean): Dot =>
  v == null || !Number.isFinite(v) ? "na" : good(v) ? "good" : bad(v) ? "bad" : "mid";

export const GOV: Record<string, { label: string; dot: Dot }> = {
  NM: { label: "Novo Mercado", dot: "good" },
  N2: { label: "Nível 2", dot: "good" },
  N1: { label: "Nível 1", dot: "mid" },
  M2: { label: "Bovespa Mais N2", dot: "mid" },
  MA: { label: "Bovespa Mais", dot: "mid" },
  TRAD: { label: "Tradicional", dot: "bad" },
};

/** Banco, seguradora ou holding financeira: liquidez corrente e dívida/PL não se aplicam. */
const isFinancial = (d: StockData) => (d.liqCorr === 0 || d.liqCorr == null) && (d.divPat === 0 || d.divPat == null) && (d.evEbit == null || d.evEbit === 0);

export function scoreStock(d: StockData) {
  const fin = isFinancial(d);
  const lpa = d.price && d.pl ? d.price / d.pl : null;
  const vpa = d.price && d.pvp ? d.price / d.pvp : null;
  const graham = lpa && vpa && lpa > 0 && vpa > 0 ? Math.sqrt(22.5 * lpa * vpa) : null;
  const bazin = d.price && d.dy ? (d.price * d.dy / 100) / 0.06 : null;
  const dlEbit = d.divLiq != null && d.ebit12m ? d.divLiq / d.ebit12m : null;
  const cells: Cell[] = [
    { key: "pl", label: "P/L", value: f(d.pl, 1), dot: band(d.pl, (x) => x > 0 && x <= 12, (x) => x <= 0 || x > 25), why: "Preço sobre lucro: até 12 é barato; negativo (prejuízo) ou acima de 25 é caro" },
    { key: "pvp", label: "P/VP", value: f(d.pvp, 2), dot: band(d.pvp, (x) => x > 0 && x <= 1.5, (x) => x <= 0 || x > 4), why: "Preço sobre valor patrimonial: até 1,5 é barato; acima de 4 ou patrimônio negativo é ruim" },
    { key: "graham", label: "P/L × P/VP", value: f(d.pl && d.pvp ? d.pl * d.pvp : null, 1), dot: band(d.pl && d.pvp && d.pl > 0 && d.pvp > 0 ? d.pl * d.pvp : null, (x) => x <= 22.5, (x) => x > 50), why: "Critério de Graham: até 22,5 indica preço defensivo" },
    { key: "dy", label: "Dividendos (DY)", value: f(d.dy, 1, "%"), dot: band(d.dy, (x) => x >= 6, (x) => x < 2), why: "Dividend yield de 12 meses: 6% ou mais é o piso de Bazin; abaixo de 2% é baixo" },
    { key: "roe", label: "ROE", value: f(d.roe, 1, "%"), dot: band(d.roe, (x) => x >= 15, (x) => x < 8), why: "Retorno sobre o patrimônio: 15% ou mais é alta rentabilidade; abaixo de 8% é fraco" },
    { key: "roic", label: "ROIC", value: fin ? "n/a" : f(d.roic, 1, "%"), dot: fin ? "na" : band(d.roic, (x) => x >= 12, (x) => x < 6), why: "Retorno sobre o capital investido (Magic Formula): 12% ou mais cria valor" },
    { key: "evEbit", label: "EV/EBIT", value: fin ? "n/a" : f(d.evEbit, 1), dot: fin ? "na" : band(d.evEbit, (x) => x > 0 && x <= 10, (x) => x <= 0 || x > 20), why: "Valor da firma sobre lucro operacional (Magic Formula): até 10 é barato" },
    { key: "mLiq", label: "Margem líquida", value: f(d.mLiq, 1, "%"), dot: band(d.mLiq, (x) => x >= 10, (x) => x < 3), why: "Lucro sobre receita: 10% ou mais é saudável; abaixo de 3% é apertado" },
    { key: "liqCorr", label: "Liquidez corrente", value: fin ? "n/a" : f(d.liqCorr, 2), dot: fin ? "na" : band(d.liqCorr, (x) => x >= 1.5, (x) => x < 1), why: "Ativo circulante sobre passivo circulante: abaixo de 1 indica aperto de caixa no curto prazo" },
    { key: "divPat", label: "Dívida líquida / PL", value: fin ? "n/a" : f(d.divPat, 2), dot: fin ? "na" : band(d.divPat, (x) => x <= 0.5, (x) => x > 1.5), why: "Dívida líquida sobre patrimônio: até 0,5 é conservador (negativo = mais caixa que dívida); acima de 1,5 é alavancado" },
    { key: "dlEbit", label: "Dív. líquida / EBIT", value: fin ? "n/a" : dlEbit == null ? "—" : dlEbit < 0 ? "caixa líquido" : f(dlEbit, 1), dot: fin ? "na" : band(dlEbit, (x) => x <= 2, (x) => x > 3.5), why: "Anos de lucro operacional para pagar a dívida líquida: até 2 é confortável; acima de 3,5 é risco" },
    { key: "cres", label: "Receita 5 anos", value: f(d.cresRec5, 1, "% a.a."), dot: band(d.cresRec5, (x) => x >= 10, (x) => x < 0), why: "Crescimento anual da receita em 5 anos: 10% ou mais acompanha bem a inflação; negativo é encolhimento" },
    { key: "liq", label: "Liquidez diária", value: big(d.liq2m), dot: band(d.liq2m, (x) => x >= 5e6, (x) => x < 1e6), why: "Volume médio de 2 meses: abaixo de R$ 1 mi por dia é difícil de comprar e vender sem mexer no preço" },
    { key: "gov", label: "Governança", value: d.segment ? GOV[d.segment]?.label ?? d.segment : "—", dot: d.segment ? GOV[d.segment]?.dot ?? "mid" : "na", why: "Segmento de listagem na B3: Novo Mercado e Nível 2 têm as regras mais fortes de proteção ao acionista" },
  ];
  return { cells, ...summarize(cells), graham, bazin, fin };
}

export function scoreFii(d: FiiData, cdi: number) {
  const tijolo = (d.imoveis ?? 0) > 0;
  const cover = d.ffoYield && d.dy ? d.ffoYield / d.dy : null;
  const dyGood = Math.max(8, cdi * 100 * 0.75), dyBad = cdi * 100 * 0.5;
  const cells: Cell[] = [
    { key: "pvp", label: "P/VP", value: f(d.pvp, 2), dot: band(d.pvp, (x) => x >= 0.8 && x <= 1.0, (x) => x > 1.1 || x < 0.7), why: "Cota sobre valor patrimonial: entre 0,80 e 1,00 é preço justo; acima de 1,10 é ágio; abaixo de 0,70 pode sinalizar problema" },
    { key: "dy", label: "Dividendos (DY)", value: f(d.dy, 1, "%"), dot: band(d.dy, (x) => x >= dyGood, (x) => x < dyBad), why: `Rendimento de 12 meses (isento de IR para pessoa física, nas condições da lei): ${dyGood.toFixed(1).replace(".", ",")}% ou mais é competitivo com o CDI líquido` },
    { key: "cover", label: "FFO / dividendos", value: cover == null ? "—" : f(cover, 2) + "x", dot: band(cover, (x) => x >= 0.95, (x) => x < 0.8), why: "Geração de caixa (FFO) sobre o que distribui: abaixo de 0,8x o fundo paga mais do que gera" },
    { key: "liq", label: "Liquidez diária", value: big(d.liquidity), dot: band(d.liquidity, (x) => x >= 1e6, (x) => x < 2e5), why: "Volume médio negociado: abaixo de R$ 200 mil por dia dificulta vender" },
    { key: "mcap", label: "Valor de mercado", value: big(d.marketCap), dot: band(d.marketCap, (x) => x >= 1e9, (x) => x < 3e8), why: "Tamanho do fundo: acima de R$ 1 bi tende a ter gestão e portfólio mais robustos" },
    { key: "vac", label: "Vacância", value: tijolo ? f(d.vacancia, 1, "%") : "n/a", dot: tijolo ? band(d.vacancia, (x) => x <= 5, (x) => x > 15) : "na", why: "Área vaga média: até 5% é saudável; acima de 15% pressiona o rendimento" },
    { key: "imov", label: "Nº de imóveis", value: tijolo ? f(d.imoveis, 0) : "n/a", dot: tijolo ? band(d.imoveis, (x) => x >= 5, (x) => x <= 1) : "na", why: "Diversificação de imóveis: um único imóvel concentra o risco de vacância" },
    { key: "cap", label: "Cap rate", value: tijolo && d.capRate ? f(d.capRate, 1, "%") : "n/a", dot: tijolo && d.capRate ? band(d.capRate, (x) => x >= 8, (x) => x < 6) : "na", why: "Aluguel anual sobre o valor dos imóveis: 8% ou mais indica imóveis bem remunerados" },
  ];
  return { cells, ...summarize(cells), tijolo };
}

function summarize(cells: Cell[]) {
  const rated = cells.filter((c) => c.dot !== "na");
  const good = rated.filter((c) => c.dot === "good").length, bad = rated.filter((c) => c.dot === "bad").length;
  const net = rated.length ? (good - bad) / rated.length : 0;
  const verdict: "fortes" | "mistos" | "fracos" = net >= 0.3 && bad <= 2 ? "fortes" : net <= -0.1 || bad >= Math.ceil(rated.length / 2) ? "fracos" : "mistos";
  return { good, bad, rated: rated.length, verdict, net };
}
