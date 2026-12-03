/**
 * Curva de juros compostos desenhada no papel milimetrado do hero:
 * R$ 10 mil a 10% a.a. por 20 anos, com velas de cada ano. Decorativa.
 */
export function HeroPlot() {
  const W = 1440, H = 560, years = 20, rate = 0.1;
  const max = Math.pow(1 + rate, years);
  const pt = (t: number) => {
    const x = 40 + (t / years) * (W - 80);
    const y = H - 40 - ((Math.pow(1 + rate, t) - 1) / (max - 1)) * (H - 140);
    return [x, y] as const;
  };
  const line = Array.from({ length: 81 }, (_, i) => pt((i / 80) * years))
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const [ex, ey] = pt(years);
  return (
    <svg className="hero-plot" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden focusable={false}>
      {Array.from({ length: years }, (_, i) => {
        const [x0, y0] = pt(i);
        const [, y1] = pt(i + 1);
        const wick = 10 + (i % 3) * 6;
        return (
          <g key={i} className="hp-candle" style={{ animationDelay: `${0.4 + i * 0.06}s` }}>
            <line x1={x0 + 30} x2={x0 + 30} y1={y1 - wick} y2={y0 + wick} />
            <rect x={x0 + 24} y={y1} width={12} height={Math.max(2, y0 - y1)} />
          </g>
        );
      })}
      <path className="hp-line" pathLength={1} d={line} />
      <path className="hp-line hp-echo" pathLength={1} d={line} transform="translate(0 7)" />
      <circle className="hp-dot" cx={ex} cy={ey} r={5} />
      <line className="hp-scan" x1={0} x2={0} y1={0} y2={H} />
    </svg>
  );
}
