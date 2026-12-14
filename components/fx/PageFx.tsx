import { getTesouroBonds } from "@/lib/tesouro";
import { getDollarSeries, getListedAssets, getMacroIndicators } from "@/lib/market";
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

/** Cena de fundo do topo das páginas, alimentada por dados reais (sem eles, aparece sem números). */
export async function PageFx({ variant }: { variant: "curve" | "rain" }) {
  const data = variant === "curve" ? await curveData() : await rainData();
  return <PageFxCanvas variant={variant} data={data} />;
}
