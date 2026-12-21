import { getMacroIndicators, getPoupanca } from "@/lib/market";
import { getTesouroBonds, tesouroSource } from "@/lib/tesouro";
import { MarketSessions } from "./MarketSessions";
import { LiveMoney } from "./LiveMoney";
import { YieldCurve } from "./YieldCurve";

function Wg({ title, source, className = "", children }: { title: string; source?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`wg card ${className}`} aria-label={title}>
      <header className="wg-head"><h3>{title}</h3></header>
      <div className="wg-body">{children}</div>
      {source && <footer className="wg-src">{source}</footer>}
    </section>
  );
}

/** Segunda fileira de widgets: bolsas pelo mundo, dinheiro rendendo ao vivo e curva de juros. */
export async function MarketPulse() {
  const [macro, poup, tesouro] = await Promise.all([getMacroIndicators(), getPoupanca(), getTesouroBonds()]);
  const rates = [
    macro.cdi.ok && { k: "100% do CDI", v: macro.cdi.data.value, tone: "good" as const },
    poup.ok && { k: "Poupança", v: poup.data.annualized, tone: "flat" as const },
    macro.ipca12m.ok && { k: "Inflação (IPCA 12m)", v: macro.ipca12m.data.value, tone: "bad" as const },
  ].filter(Boolean) as Array<{ k: string; v: number; tone: "good" | "bad" | "flat" }>;

  return (
    <div className="pulse">
      <Wg title="Bolsas pelo mundo" className="w-sess" source="Sessão regular no fuso local (IANA) · feriados por regra na B3, NYSE, LSE e Xetra; Tóquio e Hong Kong só no fim de ano · sem sessões extraordinárias">
        <MarketSessions />
      </Wg>
      <Wg title="Seu dinheiro agora" className="w-live" source="CDI e IPCA 12m: Banco Central · poupança: rendimento do mês anualizado, que soma a TR (Taxa Referencial) aos 0,5% ao mês da regra; por isso passa dos 6,17% ao ano">
        {rates.length ? <LiveMoney rates={rates} now={Date.now()} /> : <p className="dim">Taxas indisponíveis agora.</p>}
      </Wg>
      <Wg title="Curva de juros do Tesouro" className="w-curve" source={tesouro.ok ? tesouroSource(tesouro.data) : undefined}>
        {tesouro.ok ? (
          <>
            <YieldCurve bonds={tesouro.data.bonds} />
            <p className="dim">Cada ponto é um vencimento. A inflação implícita é a inflação média que o mercado embute na diferença entre o prefixado e o IPCA+; é uma estimativa, não uma previsão.</p>
          </>
        ) : <p className="dim">Dado indisponível agora ({tesouro.error}).</p>}
      </Wg>
    </div>
  );
}
