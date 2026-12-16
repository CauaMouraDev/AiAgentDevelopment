import { getMacroIndicators, getPoupanca } from "@/lib/market";
import { getTesouroBonds } from "@/lib/tesouro";
import { RateSurface, type SurfaceLine } from "./RateSurface";

/** Busca as taxas de hoje (BCB e Tesouro Direto) para a superfície 3D. Sem dados, a seção não aparece. */
export async function RateSurfaceSection() {
  const [macro, poup, td] = await Promise.all([getMacroIndicators().catch(() => null), getPoupanca().catch(() => null), getTesouroBonds().catch(() => null)]);
  const cdi = macro?.cdi.ok ? macro.cdi.data : null, ipca = macro?.ipca12m.ok ? macro.ipca12m.data.value : null;
  const lines: SurfaceLine[] = [];
  if (ipca != null) lines.push({ key: "ipca", label: "Inflação", rate: ipca, note: "IPCA 12 meses: só repõe o poder de compra", color: "rgb(159, 176, 201)" });
  if (poup?.ok) lines.push({ key: "poup", label: "Poupança", rate: poup.data.annualized, note: "rendimento do último mês anualizado (0,5% ao mês + TR), isenta de IR", color: "rgb(242, 184, 75)" });
  if (cdi) lines.push({ key: "cdi", label: "100% do CDI", rate: cdi.value, note: `CDI de ${cdi.referenceDate}`, color: "rgb(125, 211, 252)" });
  if (td?.ok && ipca != null) {
    const now = Date.now();
    const ip = td.data.bonds.filter((b) => /^Tesouro IPCA\+ \d{4}$/.test(b.name) && b.buyRate > 0)
      .sort((a, b) => Math.abs(Date.parse(a.maturity) - now - 10 * 365.25 * 864e5) - Math.abs(Date.parse(b.maturity) - now - 10 * 365.25 * 864e5))[0];
    if (ip) lines.push({ key: "ipcap", label: ip.name.replace("Tesouro ", "Tesouro "), rate: ((1 + ip.buyRate / 100) * (1 + ipca / 100) - 1) * 100, note: `IPCA + ${ip.buyRate.toFixed(2).replace(".", ",")}%, com o IPCA atual`, color: "rgb(16, 217, 138)" });
  }
  if (lines.length < 2) return null;
  const asOf = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return (
    <section className="section-tight" id="superficie-3d">
      <div className="container">
        <div className="section-row">
          <div>
            <span className="eyebrow">Juros compostos em 3D</span>
            <h2>Quanto o tempo e a taxa fazem o dinheiro render</h2>
          </div>
          <span className="dim mono">taxas de hoje · BCB e Tesouro Direto</span>
        </div>
        <RateSurface lines={lines} asOf={asOf} />
      </div>
    </section>
  );
}
