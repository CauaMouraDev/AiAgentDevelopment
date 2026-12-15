/**
 * Ícones próprios da Monixing. Desenhados no mesmo traço duplo do logo
 * (uma linha principal e um eco fino deslocado), sem bibliotecas de ícones.
 */
type P = { className?: string };

const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "square" as const,
  strokeLinejoin: "miter" as const,
  "aria-hidden": true,
  focusable: false,
};

/** Carteira: bolso com divisões de alocação */
export function IconCarteira({ className }: P) {
  return (
    <svg {...base} className={className} strokeWidth={1.6}>
      <path d="M3 6h18v12.5l-3 2.5H6l-3-2.5z" />
      <path d="M3 10h18M10 10v11M15 10v11" opacity={0.55} />
      <path d="M5.5 3.5h13" opacity={0.4} strokeWidth={1} />
    </svg>
  );
}

/** Produtos: três velas de candle com pavio */
export function IconProdutos({ className }: P) {
  return (
    <svg {...base} className={className} strokeWidth={1.6}>
      <path d="M5 9h3v8H5zM10.5 5h3v10h-3zM16 11h3v6h-3z" />
      <path d="M6.5 6v3M6.5 17v3M12 2.5V5M12 15v4M17.5 8.5V11M17.5 17v2.5" opacity={0.55} strokeWidth={1.2} />
      <path d="M2.5 21.5h19" opacity={0.4} strokeWidth={1} />
    </svg>
  );
}

/** Indicadores: régua com marcador, como um medidor */
export function IconIndicadores({ className }: P) {
  return (
    <svg {...base} className={className} strokeWidth={1.6}>
      <path d="M3.5 17a8.5 8.5 0 0 1 17 0" />
      <path d="M6 17a6 6 0 0 1 12 0" opacity={0.4} strokeWidth={1} />
      <path d="M12 17l4-6" />
      <path d="M3.5 20.5h17" opacity={0.55} />
    </svg>
  );
}

/** Newsletter: envelope dobrado com linha de cotação */
export function IconDaily({ className }: P) {
  return (
    <svg {...base} className={className} strokeWidth={1.6}>
      <path d="M3 6h18v13H3z" />
      <path d="M3 6l9 7 9-7" opacity={0.55} />
      <path d="M6 3.5h12" opacity={0.4} strokeWidth={1} />
    </svg>
  );
}

/** Seta da marca: haste com corte diagonal, como as pernas do M */
export function Seta({ className }: P) {
  return (
    <svg {...base} viewBox="0 0 20 12" className={className ?? "seta"} strokeWidth={1.6}>
      <path d="M1 6h16M12 1.5L17 6l-5 4.5" />
    </svg>
  );
}

/** Link externo */
export function SetaFora({ className }: P) {
  return (
    <svg {...base} viewBox="0 0 12 12" className={className ?? "seta"} strokeWidth={1.4}>
      <path d="M2 10L10 2M4 2h6v6" />
    </svg>
  );
}

/** Ferramenta em uso pelo FinAgent: chave e engrenagem simplificadas */
export function IconFerramenta({ className }: P) {
  return (
    <svg {...base} viewBox="0 0 16 16" className={className ?? "chip-ico"} strokeWidth={1.4}>
      <path d="M8 2v2M8 12v2M2 8h2M12 8h2M3.8 3.8l1.4 1.4M10.8 10.8l1.4 1.4M3.8 12.2l1.4-1.4M10.8 5.2l1.4-1.4" />
      <path d="M5.5 8a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0" />
    </svg>
  );
}

/** Menu: três linhas desalinhadas, como velas deitadas */
export function IconGestao({ className }: P) {
  return (
    <svg {...base} viewBox="0 0 16 16" className={className ?? "chip-ico"} strokeWidth={1.4}>
      <path d="M2 7.2 8 2.5l6 4.7M3.5 6.2V13.5h9V6.2" />
      <path d="M6 13.5v-2.8a2 2 0 0 1 4 0v2.8M6.2 8.6h3.6" />
    </svg>
  );
}

export function IconMenu({ className }: P) {
  return (
    <svg {...base} viewBox="0 0 20 16" className={className} strokeWidth={1.6} width={20} height={16}>
      <path d="M1 2h18M1 8h12M1 14h18" />
    </svg>
  );
}

/** Confirmação: visto em traço reto, no mesmo desenho dos demais ícones */
export function IconOk({ className }: P) {
  return (
    <svg {...base} className={className} strokeWidth={2}>
      <path d="M4.5 12.5l5 5L19.5 7" />
    </svg>
  );
}
