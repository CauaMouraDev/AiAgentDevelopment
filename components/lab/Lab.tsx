import { RADAR } from "@/content/radar";
import { getCryptoSparks, getDollarSeries, getMacroIndicators, getPoupanca } from "@/lib/market";
import { getTesouroBonds } from "@/lib/tesouro";
import { Terminal, type TermData } from "./Terminal";
import { GoalSimulator } from "./GoalSimulator";

/** Laboratório: terminal de comandos com dados reais e simulador de metas. */
export async function Lab() {
  const [macro, poup, dollar, crypto, tesouro] = await Promise.all([
    getMacroIndicators(),
    getPoupanca(),
    getDollarSeries(),
    getCryptoSparks(RADAR.cripto.map((c) => c.id)),
    getTesouroBonds(),
  ]);
  const ind = (r: typeof macro.selic) => (r.ok ? { v: r.data.value, ref: r.data.referenceDate } : null);
  const usd = dollar.ok ? dollar.data.at(-1) : undefined;
  const ipcaPlus = tesouro.ok
    ? [...tesouro.data.bonds].filter((b) => /^Tesouro IPCA\+ \d{4}$/.test(b.name)).sort((a, b) => b.buyRate - a.buyRate)[0]
    : undefined;
  const pre = tesouro.ok
    ? [...tesouro.data.bonds].filter((b) => /^Tesouro Prefixado \d{4}$/.test(b.name)).sort((a, b) => b.buyRate - a.buyRate)[0]
    : undefined;

  const data: TermData = {
    selic: ind(macro.selic),
    cdi: ind(macro.cdi),
    ipca: ind(macro.ipca12m),
    poupanca: poup.ok ? { v: poup.data.annualized, ref: poup.data.periodStart } : null,
    dolar: usd ? { v: usd.value, ref: usd.date } : null,
    cripto: crypto.ok ? crypto.data.map((c) => ({ sym: c.symbol, name: c.name, price: c.price, chg: c.change24h })) : [],
    tesouro: [
      ipcaPlus && { name: ipcaPlus.name, label: `IPCA + ${ipcaPlus.buyRate.toFixed(2).replace(".", ",")}%` },
      pre && { name: pre.name, label: `${pre.buyRate.toFixed(2).replace(".", ",")}% a.a.` },
    ].filter(Boolean) as TermData["tesouro"],
  };

  return (
    <div className="lab">
      <section className="wg card lab-term" aria-label="Terminal FinAgent">
        <header className="wg-head"><h3>Terminal FinAgent</h3></header>
        <Terminal data={data} />
        <footer className="wg-src">Banco Central · Tesouro Direto · Yahoo Finance · CoinGecko · contas feitas no seu navegador</footer>
      </section>
      <section className="wg card lab-goal" aria-label="Simulador de metas">
        <header className="wg-head"><h3>Simulador de metas</h3></header>
        <GoalSimulator cdi={data.cdi?.v ?? null} ipca={data.ipca?.v ?? null} />
        <footer className="wg-src">Simulação bruta (antes do IR), com taxa constante · não é promessa de rentabilidade</footer>
      </section>
    </div>
  );
}
