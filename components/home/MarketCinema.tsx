import Link from "next/link";
import { CinemaLoop } from "./CinemaLoop";

const SCENES = [
  {
    name: "anatomia-candle",
    title: "Bolsa em movimento",
    text: "Veja um candle nascer: o preço sai da abertura, marca a mínima e a máxima do período e para no fechamento. Verde quando fechou acima da abertura, vermelho quando abaixo.",
    href: "/investimentos",
    cta: "Ver ações e fundos",
    label: "Animação 3D de um candle sendo construído pelo preço, com etiquetas de abertura, mínima, máxima e fechamento",
  },
  {
    name: "juros-camadas",
    title: "Juros sobre juros",
    text: "O azul é o que você aplicou, o verde são os juros sobre ele e o dourado, os juros que vieram dos próprios juros. No exemplo, cada coluna tem 28% a mais que a anterior, e a parte dourada é a que mais acelera.",
    href: "/ferramentas",
    cta: "Simular juros compostos",
    label: "Animação 3D de sete colunas em três camadas, seu dinheiro, juros e juros sobre juros, crescendo a cada período",
  },
  {
    name: "capital-portais",
    title: "Capital sem fronteiras",
    text: "O dinheiro circula entre mercados o tempo todo e troca de moeda a cada fronteira. Por isso juros, câmbio e bolsas de outros países mexem com os preços daqui.",
    href: "/noticias",
    cta: "Ler as notícias do dia",
    label: "Animação 3D de moedas circulando em volta do globo e mudando de real para dólar, iene e euro ao cruzar portais",
  },
];

/** Vitrine de animações renderizadas em 3D (Blender). */
export function MarketCinema() {
  return (
    <section className="section-tight" id="mercado-3d" aria-labelledby="cine-h">
      <div className="container">
        <div className="section-row">
          <div>
            <span className="eyebrow">Mercado em 3D</span>
            <h2 id="cine-h">Os conceitos do mercado, em movimento</h2>
          </div>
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
