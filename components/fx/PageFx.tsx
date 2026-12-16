import { getTesouroBonds } from "@/lib/tesouro";
import { getDailyCloses, getDollarSeries, getIbovDaily, getListedAssets, getMacroHistory, getMacroIndicators } from "@/lib/market";
import { RADAR } from "@/content/radar";
import { COURSES } from "@/content/cursos";
import { PageFxCanvas, type FxCurve, type FxData } from "./PageFxCanvas";

const br = (v: number, d = 2) => v.toFixed(d).replace(".", ",");

async function curveData(): Promise<FxData | undefined> {
  const r = await getTesouroBonds().catch(() => null);
  if (!r?.ok) return undefined;
  const now = Date.now();
  const build = (label: string, match: (name: string) => boolean): FxCurve => ({
    label,
    pts: r.data.bonds
      .filter((b) => match(b.name) && b.buyRate > 0)
      .map((b) => ({ year: b.maturity.slice(0, 4), t: (Date.parse(b.maturity) - now) / (365.25 * 864e5), v: b.buyRate }))
      .filter((p) => p.t > 0.1)
      .sort((a, b) => a.t - b.t),
  });
  const curves = [
    build("TESOURO PREFIXADO · % A.A.", (n) => /^Tesouro Prefixado \d{4}$/.test(n)),
    build("TESOURO IPCA+ · TAXA REAL % A.A.", (n) => /^Tesouro IPCA\+ \d{4}$/.test(n)),
  ].filter((c) => c.pts.length >= 3);
  return curves.length ? { curves, asOf: r.data.referenceDate.split("-").reverse().slice(0, 2).join("/") } : undefined;
}

async function rainData(): Promise<FxData | undefined> {
  const [macro, list, dollar] = await Promise.all([
    getMacroIndicators().catch(() => null), getListedAssets().catch(() => null), getDollarSeries().catch(() => null),
  ]);
  const ticks: NonNullable<FxData["ticks"]> = [];
  if (macro?.selic.ok) ticks.push({ txt: `SELIC ${br(macro.selic.data.value)}%`, dir: "flat" });
  if (macro?.cdi.ok) ticks.push({ txt: `CDI ${br(macro.cdi.data.value)}%`, dir: "flat" });
  if (macro?.ipca12m.ok) ticks.push({ txt: `IPCA 12M ${br(macro.ipca12m.data.value)}%`, dir: "flat" });
  if (dollar?.ok && dollar.data.length > 1) {
    const a = dollar.data.at(-2)!.value, b = dollar.data.at(-1)!.value;
    ticks.push({ txt: `USD/BRL ${br(b, 4)}`, dir: b > a ? "up" : b < a ? "down" : "flat" });
  }
  if (list?.ok) {
    for (const s of list.data.filter((a) => a.assetClass === "Ações" && a.changePercent !== null).slice(0, 24)) {
      const c = s.changePercent!;
      ticks.push({ txt: `${s.symbol} ${br(Math.abs(c))}%`, dir: c > 0 ? "up" : c < 0 ? "down" : "flat" });
    }
  }
  return ticks.length ? { ticks } : undefined;
}

async function indexData(): Promise<FxData | undefined> {
  const r = await getIbovDaily().catch(() => null);
  return r?.ok ? { candles: r.data } : undefined;
}

async function macroData(): Promise<FxData | undefined> {
  const r = await getMacroHistory(5).catch(() => null);
  if (!r?.ok) return undefined;
  const ipca = new Map(r.data.ipca12.map((p) => [p.month, p.value]));
  let lastIpca: number | null = null;
  // O IPCA sai com um mês de atraso: o mês corrente repete o último publicado
  const months = r.data.selic.map((p) => { const v = ipca.get(p.month); if (v != null) lastIpca = v; return { month: p.month, selic: p.value, ipca: v ?? lastIpca }; });
  return { months };
}

async function scatterData(): Promise<FxData | undefined> {
  const tickers = [...RADAR.acoes.map((a) => a.ticker), ...RADAR.fiis.map((f) => f.ticker)];
  const [hist, macro] = await Promise.all([Promise.all(tickers.map((t) => getDailyCloses(t))), getMacroIndicators().catch(() => null)]);
  const points = tickers.flatMap((sym, i) => {
    const cs = hist[i]?.closes ?? [];
    if (cs.length < 120) return [];
    // Saltos diários acima de 15% num ativo do radar são ajuste de cotação ou tick errado, não mercado
    const lr = cs.slice(1).map((k, j) => Math.log(k.c / cs[j].c)).filter((v) => Math.abs(v) < 0.15);
    const ret = (Math.exp(lr.reduce((s, v) => s + v, 0)) - 1) * 100;
    const m = lr.reduce((s, v) => s + v, 0) / lr.length;
    const vol = Math.sqrt(lr.reduce((s, v) => s + (v - m) ** 2, 0) / (lr.length - 1)) * Math.sqrt(252) * 100;
    return Number.isFinite(ret) && Number.isFinite(vol) ? [{ sym, vol, ret }] : [];
  });
  const med = [...points].sort((a, b) => a.vol - b.vol)[Math.floor(points.length / 2)]?.vol ?? 0;
  const clean = points.filter((p) => p.vol <= med * 3);
  return clean.length >= 3 ? { points: clean, cdi: macro?.cdi.ok ? macro.cdi.data.value : null } : undefined;
}

async function cityData(): Promise<FxData | undefined> {
  const r = await getListedAssets().catch(() => null);
  if (!r?.ok) return undefined;
  const bars = r.data
    .filter((a) => a.assetClass === "Ações" && a.changePercent != null && a.marketCap)
    .sort((a, b) => b.marketCap! - a.marketCap!).slice(0, 48)
    .map((a) => ({ sym: a.symbol, chg: a.changePercent!, sector: a.sector ?? "", cap: a.marketCap! }))
    .sort((a, b) => a.sector.localeCompare(b.sector) || b.cap - a.cap);
  return bars.length >= 8 ? { bars } : undefined;
}

async function orbitData(): Promise<FxData | undefined> {
  const [r, macro] = await Promise.all([getTesouroBonds().catch(() => null), getMacroIndicators().catch(() => null)]);
  if (!r?.ok) return undefined;
  const now = Date.now();
  const bonds = r.data.bonds
    // Renda+ e Educa+ têm dezenas de vencimentos e poluiriam a cena: ficam os títulos de prateleira
    .filter((b) => b.buyRate > 0 && !/Renda\+|Educa\+/i.test(b.name))
    .map((b) => ({ label: b.name.replace(/^Tesouro /, "").toUpperCase(), kind: (["Selic", "Prefixado", "IPCA+"].includes(b.indexer) ? b.indexer : "Outro") as "Selic" | "Prefixado" | "IPCA+" | "Outro", years: (Date.parse(b.maturity) - now) / (365.25 * 864e5), rate: b.buyRate }))
    .filter((b) => b.years > 0.05);
  return bonds.length >= 3 ? { bonds, cdi: macro?.cdi.ok ? macro.cdi.data.value : null, asOf: r.data.referenceDate.split("-").reverse().slice(0, 2).join("/") } : undefined;
}

async function graphData(): Promise<FxData | undefined> {
  return { courses: COURSES.map((c) => ({ title: c.title, level: c.level, lessons: c.lessons.length })) };
}

const flowData = async (): Promise<FxData | undefined> => undefined;

const LOADERS = { curve: curveData, rain: rainData, index: indexData, macro: macroData, scatter: scatterData, city: cityData, curve3d: curveData, orbit: orbitData, flow: flowData, graph: graphData };

/** Cena de fundo do topo das páginas, alimentada por dados reais (sem eles, não desenha números inventados). */
export async function PageFx({ variant }: { variant: keyof typeof LOADERS }) {
  const data = await LOADERS[variant]();
  return <PageFxCanvas variant={variant} data={data} />;
}
