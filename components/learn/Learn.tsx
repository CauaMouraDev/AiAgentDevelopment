import { getIpcaMonthly, getMacroIndicators, getPoupanca } from "@/lib/market";
import { getTesouroBonds } from "@/lib/tesouro";
import { InvestRace } from "./InvestRace";
import { InflationMachine } from "./InflationMachine";
import { SelicLever } from "./SelicLever";

function Wg({ title, source, className = "", children }: { title: string; source?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`wg card ${className}`} aria-label={title}>
      <header className="wg-head"><h3>{title}</h3></header>
      <div className="wg-body">{children}</div>
      {source && <footer className="wg-src">{source}</footer>}
    </section>
  );
}

/** "Entenda na prática": três ferramentas que explicam conceitos mexendo nos números. */
export async function Learn() {
  const [macro, poup, ipcaM, tesouro] = await Promise.all([getMacroIndicators(), getPoupanca(), getIpcaMonthly(), getTesouroBonds()]);
  const cdi = macro.cdi.ok ? macro.cdi.data.value : null;
  const selic = macro.selic.ok ? macro.selic.data.value : null;
  const ipca = macro.ipca12m.ok ? macro.ipca12m.data.value : null;
  const ipcaPlus = tesouro.ok
    ? [...tesouro.data.bonds].filter((b) => /^Tesouro IPCA\+ \d{4}$/.test(b.name)).sort((a, b) => a.maturity.localeCompare(b.maturity))[0]
    : undefined;

  return (
    <div className="learn">
      <Wg title="Corrida dos investimentos" className="w-race" source="CDI, IPCA: Banco Central · poupança: rendimento do mês, anualizado · Tesouro: Tesouro Direto (vitrine oficial)">
        {cdi != null && ipca != null ? (
          <InvestRace cdi={cdi} ipca={ipca} poup={poup.ok ? poup.data.annualized : null} ipcaPlus={ipcaPlus ? { name: ipcaPlus.name, rate: ipcaPlus.buyRate } : null} />
        ) : <p className="dim">Taxas indisponíveis agora.</p>}
      </Wg>
      <Wg title="Máquina do tempo da inflação" className="w-time" source={ipcaM.ok ? `IPCA mensal · Banco Central (série 433) · até ${ipcaM.data.at(-1)!.month.split("-").reverse().join("/")}` : undefined}>
        {ipcaM.ok ? <InflationMachine series={ipcaM.data} /> : <p className="dim">Série do IPCA indisponível agora.</p>}
      </Wg>
      <Wg title="Alavanca da Selic" className="w-lever" source="Regra da poupança: Lei 12.703/2012 · CDI ≈ Selic − 0,10 p.p.">
        <SelicLever selic={selic} ipca={ipca} />
      </Wg>
    </div>
  );
}
