import type { TesouroBond } from "@/lib/tesouro";

type Pt = { year: number; rate: number; name: string };

/** Curva de juros do Tesouro: taxa de compra de cada vencimento, Prefixado e IPCA+. */
export function YieldCurve({ bonds }: { bonds: TesouroBond[] }) {
  const series = [
    { k: "Prefixado", cls: "yc-pre", label: "Prefixado (% a.a.)", re: /^Tesouro Prefixado \d{4}$/ },
    { k: "IPCA+", cls: "yc-ipca", label: "IPCA+ (acima da inflação)", re: /^Tesouro IPCA\+ \d{4}$/ },
  ].map((s) => ({
    ...s,
    pts: bonds
      .filter((b) => s.re.test(b.name))
      .map<Pt>((b) => ({ year: Number(b.maturity.slice(0, 4)) + Number(b.maturity.slice(5, 7)) / 12, rate: b.buyRate, name: b.name }))
      .sort((a, b) => a.year - b.year),
  })).filter((s) => s.pts.length >= 2);

  if (!series.length) return <p className="dim">Curva indisponível agora.</p>;

  const all = series.flatMap((s) => s.pts);
  const x0 = Math.floor(Math.min(...all.map((p) => p.year)));
  const x1 = Math.ceil(Math.max(...all.map((p) => p.year)));
  const y0 = Math.max(0, Math.floor(Math.min(...all.map((p) => p.rate)) - 1));
  const y1 = Math.ceil(Math.max(...all.map((p) => p.rate)) + 1);
  const W = 360, H = 210, L = 30, R = 10, T = 10, B = 22;
  const X = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R);
  const Y = (v: number) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
  const yTicks = Array.from({ length: 4 }, (_, i) => y0 + ((y1 - y0) * i) / 3);
  const xStep = Math.max(1, Math.ceil((x1 - x0) / 5));
  const xTicks = Array.from({ length: Math.floor((x1 - x0) / xStep) + 1 }, (_, i) => x0 + i * xStep);

  // Inflação implícita: prefixado mais longo contra o IPCA+ de vencimento mais próximo
  const pre = series.find((s) => s.k === "Prefixado")?.pts;
  const ipca = series.find((s) => s.k === "IPCA+")?.pts;
  let implied: { year: number; v: number } | null = null;
  if (pre && ipca) {
    const p = pre.at(-1)!;
    const i = [...ipca].sort((a, b) => Math.abs(a.year - p.year) - Math.abs(b.year - p.year))[0];
    implied = { year: Math.floor(p.year), v: ((1 + p.rate / 100) / (1 + i.rate / 100) - 1) * 100 };
  }
  const f2 = (v: number) => v.toFixed(2).replace(".", ",");

  return (
    <>
      <div className="yc-legend">
        {series.map((s) => <span key={s.k} className={s.cls}><i />{s.label}</span>)}
      </div>
      <svg className="yc" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => `${s.k}: ${s.pts.map((p) => `${p.name.slice(-4)} ${p.rate.toFixed(2)}%`).join(", ")}`).join(". ")}>
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="yc-grid" />
            <text x={L - 6} y={Y(v) + 3} textAnchor="end" className="yc-ax">{v.toFixed(0)}%</text>
          </g>
        ))}
        {xTicks.map((v) => <text key={v} x={X(v)} y={H - 6} textAnchor="middle" className="yc-ax">{v}</text>)}
        {series.map((s) => {
          const d = s.pts.map((p, i) => `${i ? "L" : "M"}${X(p.year).toFixed(1)} ${Y(p.rate).toFixed(1)}`).join(" ");
          return (
            <g key={s.k} className={s.cls}>
              <path d={d} pathLength={1} className="draw yc-line" />
              {s.pts.map((p, i) => (
                <circle key={p.name} cx={X(p.year)} cy={Y(p.rate)} r={3.2} className="yc-dot" style={{ animationDelay: `${0.5 + i * 0.06}s` }}>
                  <title>{`${p.name}: ${p.rate.toFixed(2).replace(".", ",")}% a.a.`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
      <ul className="yc-stats">
        {pre && <li><span className="dim">Prefixado</span><strong>{f2(pre[0].rate)}% → {f2(pre.at(-1)!.rate)}%</strong></li>}
        {ipca && <li><span className="dim">IPCA+ real</span><strong>{f2(Math.min(...ipca.map((p) => p.rate)))}% a {f2(Math.max(...ipca.map((p) => p.rate)))}%</strong></li>}
        {implied && <li><span className="dim">Inflação implícita até {implied.year}</span><strong>≈ {f2(implied.v)}% a.a.</strong></li>}
      </ul>
    </>
  );
}
