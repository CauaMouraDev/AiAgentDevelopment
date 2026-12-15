import { getLiveSnapshot } from "@/lib/live-snapshot";
import { Terminal } from "./Terminal";
import { GoalSimulator } from "./GoalSimulator";

/** Laboratório: terminal de comandos com dados reais sincronizados e simulador de metas. */
export async function Lab() {
  const snap = await getLiveSnapshot();
  const data = snap.term;

  return (
    <div className="lab">
      <section className="wg card lab-term" aria-label="Terminal FinAgent">
        <header className="wg-head"><h3>Terminal FinAgent</h3></header>
        <Terminal initial={snap} />
        <footer className="wg-src">Banco Central · Tesouro Direto · Yahoo Finance (B3 com atraso de 15 min) · CoinGecko · sincroniza a cada 15 s</footer>
      </section>
      <section className="wg card lab-goal" aria-label="Simulador de metas">
        <header className="wg-head"><h3>Simulador de metas</h3></header>
        <GoalSimulator cdi={data.cdi?.v ?? null} ipca={data.ipca?.v ?? null} />
        <footer className="wg-src">Simulação bruta (antes do IR), com taxa constante · não é promessa de rentabilidade</footer>
      </section>
    </div>
  );
}
