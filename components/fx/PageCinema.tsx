import { CinemaLoop } from "@/components/home/CinemaLoop";

/** Cenas 3D (Blender) disponíveis em public/media. */
export const CINEMA = {
  "bolsa-infinita": "Animação 3D de candles verdes e vermelhos sobre um piso de vidro, com uma linha de preço luminosa",
  "juros-compostos": "Animação 3D de pilhas de moedas douradas crescendo, com moedas caindo",
  "fluxo-global": "Animação 3D de um planeta com arcos de luz ligando mercados",
  "carteira-fatias": "Animação 3D holográfica de uma carteira dividida em quatro fatias, renda fixa, ações, FIIs e exterior, girando em volta de um núcleo verde",
  "robo-assistente": "Animação 3D do robô do FinAgent, com a engrenagem da Monixing no peito, lendo contas com dúvida, marcando cada uma como resolvida e empilhando tudo em ordem",
  "termometro": "Animação 3D de um medidor de medo e ganância com ponteiro oscilando",
  "cofre": "Animação 3D de um cofre com anéis de travamento girando em volta de um escudo",
  radar: "Animação 3D de um radar varrendo a tela e acendendo pontos coloridos por classe de investimento",
  "edicao-diaria": "Animação 3D de páginas de uma edição com manchete e gráfico entrando em um envelope",
} as const;
export type CinemaName = keyof typeof CINEMA;

/** Vídeo 3D de fundo no cabeçalho da página: fica à direita, sob um degradê que mantém o texto legível. */
export function PageCinema({ name }: { name: CinemaName }) {
  return (
    <div className="pc" data-scene={name} aria-hidden="true">
      <CinemaLoop name={name} label={CINEMA[name]} className="pc-video" />
    </div>
  );
}
