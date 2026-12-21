import Link from "next/link";
import { CinemaLoop } from "./CinemaLoop";

const SCENES = [
  {
    name: "bolsa-infinita",
    title: "Bolsa em movimento",
    text: "Cada candle resume um período: abertura, fechamento, máxima e mínima. Verde quando fechou acima da abertura, vermelho quando abaixo.",
    href: "/investimentos",
    cta: "Ver ações e fundos",
    label: "Animação 3D de gráfico de candles verdes e vermelhos sobre um piso de vidro, com uma linha de preço luminosa",
  },
  {
    name: "juros-compostos",
    title: "Juros sobre juros",
    text: "As pilhas crescem em proporção constante: cada uma tem cerca de 28% a mais que a anterior. É assim que os juros compostos aceleram com o tempo.",
    href: "/ferramentas",
    cta: "Simular juros compostos",
    label: "Animação 3D de pilhas de moedas douradas crescendo em curva exponencial, com moedas caindo",
  },
  {
    name: "fluxo-global",
    title: "Capital sem fronteiras",
    text: "Juros, câmbio e bolsas de outros países mexem com os preços daqui. O dinheiro circula entre mercados o tempo todo.",
    href: "/noticias",
    cta: "Ler as notícias do dia",
    label: "Animação 3D de um planeta com arcos de luz ligando pontos, representando o fluxo de capital entre mercados",
  },
];

/** Vitrine de animações renderizadas em 3D (Blender). Ilustrações: não mostram cotações reais. */
export function MarketCinema() {
  return (
    <section className="section-tight" id="mercado-3d" aria-labelledby="cine-h">
      <div className="container">
        <div className="section-row">
          <div>
            <span className="eyebrow">Mercado em 3D</span>
            <h2 id="cine-h">Os conceitos do mercado, em movimento</h2>
          </div>
          <span className="dim mono">ilustrações renderizadas em 3D · não são cotações</span>
        </div>
        <div className="cine-grid">
          {SCENES.map((s, i) => (
            <article key={s.name} className={`cine-card${i === 0 ? " cine-main" : ""}`}>
              <div className="cine-frame"><CinemaLoop name={s.name} label={s.label} /></div>
              <div className="cine-body">
                <h3>{s.title}</h3>
                <p>{s.text}</p>
                <Link href={s.href} className="cine-link">{s.cta} →</Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
