import type { Di1Curve, IfixQuote } from "@/lib/b3";
import { liquidVertices } from "@/lib/b3";

const n = (v: number, d = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const venc = (ymd: string) => `${MES[Number(ymd.slice(5, 7)) - 1]}/${ymd.slice(2, 4)}`;

/** IFIX e curva de juros futuros (DI1) com os números publicados pela B3, atraso de 15 min. */
export function FuturesPanel({ ifix, curve }: { ifix: IfixQuote | null; curve: Di1Curve | null }) {
  const pts = curve ? liquidVertices(curve.contracts) : [];
  return (
    <div className="fut">
      <div className="fut-side">
        <article className="card fut-ifix" aria-labelledby="fut-ifix-h">
          <span className="macro-k" id="fut-ifix-h">IFIX · fundos imobiliários</span>
          {ifix ? (
            <>
              <b className="fut-big">{n(ifix.value)} <small>pts</small></b>
              {ifix.changePct != null && <span className={ifix.changePct >= 0 ? "up" : "down"}>{ifix.changePct > 0 ? "+" : ""}{n(ifix.changePct)}% no dia</span>}
              {ifix.min != null && ifix.max != null && <small className="dim">Mínima {n(ifix.min)} · máxima {n(ifix.max)}</small>}
              <small className="macro-src">{ifix.source} · {when(ifix.time)} · atraso de 15 min</small>
            </>
          ) : <p className="notice">IFIX indisponível agora: a B3 e a fonte reserva não responderam. Tente de novo em instantes.</p>}
        </article>
        {curve && pts.length > 0 && (
          <article className="card fut-ifix" aria-labelledby="fut-di-h">
            <span className="macro-k" id="fut-di-h">DI futuro mais curto</span>
            <b className="fut-big">{n(pts[0].rate, 3)}% <small>a.a.</small></b>
            <small className="dim">{pts[0].symb}, vence em {venc(pts[0].maturity)} ({pts[0].du} dias úteis)</small>
            <small className="macro-src">B3 · {when(curve.time)} · atraso de 15 min</small>
          </article>
        )}
      </div>
      {curve && pts.length >= 3 ? <DiChart curve={curve} pts={pts} /> : (
        <p className="notice">Curva de DI futuro indisponível agora: a B3 não respondeu. Os demais dados seguem na página.</p>
      )}
    </div>
  );
}

function DiChart({ curve, pts }: { curve: Di1Curve; pts: Di1Curve["contracts"] }) {
  const W = 720, H = 270, L = 46, R = 30, T = 16, B = 34;
  const xs = pts.map((p) => p.du / 252);
  const ys = pts.flatMap((p) => [p.rate, p.prevAdj ?? p.rate]);
  const x0 = 0, x1 = Math.max(1, Math.ceil(Math.max(...xs)));
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = Math.max(0.15, (y1 - y0) * 0.15); y0 -= pad; y1 += pad;
  const X = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const Y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const path = (get: (p: (typeof pts)[0]) => number | null) =>
    pts.filter((p) => get(p) != null).map((p, i) => `${i ? "L" : "M"}${X(p.du / 252).toFixed(1)},${Y(get(p)!).toFixed(1)}`).join(" ");
  const yt = Array.from({ length: 5 }, (_, i) => y0 + ((y1 - y0) * i) / 4);
  const step = x1 > 8 ? 2 : 1;
  const xt = Array.from({ length: Math.floor(x1 / step) + 1 }, (_, i) => i * step).filter((v) => X(v) <= W - 24);
  const first = pts[0], last = pts[pts.length - 1];
  const summary = `Curva de DI futuro: ${n(first.rate, 3)}% a.a. em ${venc(first.maturity)} e ${n(last.rate, 3)}% a.a. em ${venc(last.maturity)}.`;
  return (
    <figure className="card fut-chart">
      <figcaption>
        <strong>Curva de juros futuros (DI1)</strong>
        <span className="fut-legend"><i className="fut-k now" /> taxa do pregão <i className="fut-k prev" /> ajuste do pregão anterior</span>
      </figcaption>
      <div className="fut-svg"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
        {yt.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="fut-grid" />
            <text x={L - 6} y={Y(v) + 4} textAnchor="end" className="fut-ax">{n(v, 1)}%</text>
          </g>
        ))}
        {xt.map((v) => <text key={v} x={X(v)} y={H - 12} textAnchor="middle" className="fut-ax">{v === 0 ? "hoje" : `${v} ${v === 1 ? "ano" : "anos"}`}</text>)}
        <path d={path((p) => p.prevAdj)} className="fut-prev" />
        <path d={path((p) => p.rate)} className="fut-now" />
        {pts.map((p) => (
          <circle key={p.symb} cx={X(p.du / 252)} cy={Y(p.rate)} r={3.4} className={p.traded ? "fut-dot" : "fut-dot idle"}>
            <title>{`${p.symb} (${venc(p.maturity)}): ${n(p.rate, 3)}% a.a.${p.traded ? "" : ", sem negócio hoje (ajuste anterior)"}`}</title>
          </circle>
        ))}
      </svg></div>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Contratos de DI futuro">
        <table>
          <caption className="sr-only">Taxas dos contratos de DI futuro</caption>
          <thead><tr><th>Contrato</th><th>Vencimento</th><th className="num">Dias úteis</th><th className="num">Taxa (% a.a.)</th><th className="num">Ajuste anterior</th><th className="num">Variação</th><th className="num">Em aberto</th></tr></thead>
          <tbody>{pts.map((p) => {
            const bps = p.prevAdj != null ? (p.rate - p.prevAdj) * 100 : null;
            return (
              <tr key={p.symb}>
                <td>{p.symb}</td><td>{venc(p.maturity)}</td><td className="num">{p.du}</td>
                <td className="num">{n(p.rate, 3)}{p.traded ? "" : " *"}</td>
                <td className="num">{p.prevAdj != null ? n(p.prevAdj, 3) : "—"}</td>
                <td className="num">{bps == null ? "—" : `${bps > 0 ? "+" : ""}${n(bps, 1)} pb`}</td>
                <td className="num">{p.openInterest != null ? p.openInterest.toLocaleString("pt-BR") : "—"}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <p className="dim fut-foot">
        Taxa: último negócio do dia; * sem negócio hoje, vale o ajuste do pregão anterior. pb = pontos-base (0,01 ponto percentual).
        Mostramos os três vencimentos mais curtos e os contratos de janeiro com ao menos mil contratos em aberto. A curva embute
        prêmio de risco: não é uma previsão exata da Selic. Fonte: B3, {when(curve.time)}, atraso de 15 min.
      </p>
    </figure>
  );
}
