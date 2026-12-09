/** Elementos gráficos da assinatura Monixing, desenhados a partir do logo: engrenagem de 10 dentes, velas e brilho horizontal. */

/** Contorno da engrenagem de 10 dentes do logo (mesmas proporções do desenho em canvas). */
export function gearPath(cx: number, cy: number, R: number) {
  const n = 10, outer = R * 0.98, root = R * 0.82, step = (Math.PI * 2) / n;
  const pt = (a: number, r: number) => `${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`;
  let d = "";
  for (let i = 0; i < n; i++) {
    const b = i * step - Math.PI / 2;
    d += `${i ? "L" : "M"}${pt(b - step * 0.3, root)} L${pt(b - step * 0.19, outer)} L${pt(b + step * 0.19, outer)} L${pt(b + step * 0.3, root)} A${root.toFixed(2)} ${root.toFixed(2)} 0 0 1 ${pt(b + step * 0.7, root)} `;
  }
  return d + "Z";
}

export function Gear({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 200" aria-hidden focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.2">
        <path d={gearPath(100, 100, 96)} />
        <circle cx="100" cy="100" r={96 * 0.82 * 0.905} />
        <circle cx="100" cy="100" r={96 * 0.62} />
        <circle cx="100" cy="100" r={96 * 0.565 * 0.965} strokeDasharray="2 4" />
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
