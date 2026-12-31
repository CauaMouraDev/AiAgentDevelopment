import { CinemaLoop } from "@/components/home/CinemaLoop";

/** Cenas 3D (Blender) disponíveis em public/media. */
export const CINEMA = {
  "carteira-fatias": "Animação 3D holográfica de uma carteira dividida em quatro fatias, renda fixa, ações, FIIs e exterior, girando em volta de uma moeda dourada de real",
  "robo-assistente": "Animação 3D do robô do FinAgent, com a engrenagem da Monixing no peito, lendo contas com dúvida, marcando cada uma como resolvida e empilhando tudo em ordem",
  "encaixe-certo": "Animação 3D de opções de investimento com formatos diferentes sendo testadas no encaixe do seu objetivo, até a que tem o formato certo entrar",
  "noticias-globo": "Animação 3D de cartões de notícia sobre juros, câmbio, empresas e economia girando em volta do globo e enviando sinais a ele",
  "escada-saber": "Animação 3D de uma esfera de luz saindo de um livro e subindo uma escada, do degrau zero ao avançado, até um capelo",
  calculadora: "Animação 3D de uma calculadora holográfica resolvendo mil vezes um vírgula um, com resultado de 1.100 reais",
  "bolso-furado": "Animação 3D de um bolso furado perdendo moedas; ao clicar, a engrenagem da Monixing tapa o furo e ele volta a encher",
  "edicao-envelope": "Animação 3D da edição da Monixing Daily saindo de um envelope, com um relógio dando a volta ao fundo",
  "radar-classes": "Animação 3D de um radar que, ao girar, faz surgir renda fixa, ações, FIIs e cripto",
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
