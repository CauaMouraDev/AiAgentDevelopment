/**
 * Curva de juros compostos desenhada no papel milimetrado do hero:
 * R$ 10 mil a 10% a.a. por 20 anos, com velas de cada ano. Decorativa.
 */
export function HeroPlot() {
  const W = 1440, H = 560, years = 20, rate = 0.1;
  const max = Math.pow(1 + rate, years);
  const pt = (t: number) => {
    const x = 40 + (t / years) * (W - 100); // termina a 60 da borda: o ponto final não é cortado
    const y = H - 40 - ((Math.pow(1 + rate, t) - 1) / (max - 1)) * (H - 190); // topo em y=150, longe do corte do slice
    return [x, y] as const;
  };
  const pts = Array.from({ length: 81 }, (_, i) => pt((i / 80) * years));
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  // Comprimento real da curva, em unidades do desenho: o traço é revelado com dasharray desse tamanho.
  // (pathLength={1} com vector-effect: non-scaling-stroke fazia o Chrome parar o traço no meio, deixando as velas soltas.)
  const len = Math.ceil(pts.reduce((s, [x, y], i) => (i ? s + Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]) : 0), 0)) + 2;
  const dash = { ["--len" as string]: len } as React.CSSProperties;
  const [ex, ey] = pt(years);
  return (
    <svg className="hero-plot" overflow="visible" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden focusable={false}>
      {Array.from({ length: years }, (_, i) => {
        const [x0, y0] = pt(i);
        const [x1, y1] = pt(i + 1);
        const cx = (x0 + x1) / 2; // vela no meio do ano, onde a curva passa por dentro do corpo
        const wick = 10 + (i % 3) * 6;
        return (
          <g key={i} className="hp-candle" style={{ animationDelay: `${0.4 + i * 0.06}s` }}>
            <line x1={cx} x2={cx} y1={y1 - wick} y2={y0 + wick} />
            <rect x={cx - 6} y={y1} width={12} height={Math.max(2, y0 - y1)} />
          </g>
        );
      })}
      <path className="hp-line" style={dash} d={line} />
      <path className="hp-line hp-echo" style={dash} d={line} transform="translate(0 7)" />
      <circle className="hp-dot" cx={ex} cy={ey} r={5} />
      <line className="hp-scan" x1={0} x2={0} y1={0} y2={H} />
    </svg>
  );
}
