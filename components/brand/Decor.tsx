/** Elementos gráficos da assinatura Monixing, desenhados a partir do logo: engrenagem, velas e brilho horizontal. */

export function Gear({ className }: { className?: string }) {
  const teeth = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg className={className} viewBox="0 0 200 200" aria-hidden focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.2">
        {teeth.map((a) => (
          <rect key={a} x="92" y="6" width="16" height="22" rx="2" transform={`rotate(${a} 100 100)`} />
        ))}
        <circle cx="100" cy="100" r="74" />
        <circle cx="100" cy="100" r="68" />
        <circle cx="100" cy="100" r="30" />
        <circle cx="100" cy="100" r="25" />
      </g>
    </svg>
  );
}

/** Velas de candle em traço duplo, como as do emblema. Alturas fixas e decorativas, não são dados. */
export function Candles({ className }: { className?: string }) {
  const bars = [
    { x: 8, y: 34, h: 22, w: 10 },
    { x: 30, y: 20, h: 30, w: 6 },
    { x: 52, y: 6, h: 40, w: 8 },
  ];
  return (
    <svg className={className} viewBox="0 0 70 70" aria-hidden focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        {bars.map((b) => (
          <g key={b.x}>
            <line x1={b.x + 3} y1={b.y - 6} x2={b.x + 3} y2={b.y + b.h + 8} />
            <rect x={b.x} y={b.y} width={6} height={b.h} rx="1" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** Linha com brilho no centro, como os feixes de luz atrás do nome no logo. */
export function Flare({ className = "" }: { className?: string }) {
  return <div className={`flare ${className}`} aria-hidden />;
}
