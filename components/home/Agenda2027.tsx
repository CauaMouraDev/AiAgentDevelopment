import Link from "next/link";
import { getMacroPanel } from "@/lib/macro";
import { AGENDA_SOURCES, COPOM_2027 } from "@/content/agenda-2027";
import { todaySP } from "@/lib/calendar";

const n = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dm = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/**
 * Início: o que o mercado espera para 2027 (medianas do Boletim Focus, dados abertos do Banco Central)
 * e a agenda do Copom em 2027 (calendário oficial do BCB).
 */
export async function Agenda2027() {
  const panel = await getMacroPanel().catch(() => null);
  const focus = panel?.focus ?? null;
  const pick = (ind: string) => focus?.find((r) => r.indicador === ind && r.ano === 2027) ?? null;
  const ipca = pick("IPCA"), selic = pick("Selic");
  const focusDate = focus?.[0]?.data.split("-").reverse().join("/");

  const today = todaySP();
  const meetings = COPOM_2027.filter((x) => x.kind === "copom");
  const next = meetings.find((x) => (x.end ?? x.start) >= today) ?? null;

  return (
    <div className="ag27">
      <div className="card ag27-focus" aria-labelledby="ag27-focus-h">
        <span className="ag27-k" id="ag27-focus-h">O mercado espera para 2027</span>
        {ipca || selic ? (
          <ul className="ag27-nums">
            {ipca && <li><span>IPCA em 2027</span><b>{n(ipca.mediana)}%</b><small>inflação do ano, mediana</small></li>}
            {selic && <li><span>Selic no fim de 2027</span><b>{n(selic.mediana)}%</b><small>ao ano, mediana</small></li>}
          </ul>
        ) : (
          <p className="dim">As expectativas do Boletim Focus estão indisponíveis agora.</p>
        )}
        <p className="dim ag27-src">
          Boletim Focus{focusDate ? ` de ${focusDate}` : ""} · Banco Central (dados abertos, expectativas de mercado).
          {" "}São medianas de analistas, não previsões do Banco Central nem do site. <Link href="/indicadores">Ver todas as projeções</Link>
        </p>
      </div>

      <div className="card ag27-cal" aria-labelledby="ag27-cal-h">
        <span className="ag27-k" id="ag27-cal-h">Agenda econômica 2027 · reuniões do Copom</span>
        {next && <p className="ag27-next">Próxima decisão da Selic: <strong>{dm(next.end ?? next.start)}/2027</strong> (reunião de {dm(next.start)} e {dm(next.end ?? next.start)}).</p>}
        <ol className="ag27-list">
          {meetings.map((m) => {
            const end = m.end ?? m.start;
            const month = MONTHS[Number(end.slice(5, 7)) - 1];
            return (
              <li key={m.start} className={end < today ? "is-past" : next?.start === m.start ? "is-next" : undefined}>
                <b>{month}</b>
                <span>{m.start.slice(8, 10)} e {end.slice(8, 10)}</span>
              </li>
            );
          })}
        </ol>
        <p className="dim ag27-src">
          A decisão sai no 2º dia; a ata, em geral na terça-feira seguinte. Relatório de Política Monetária em 25/03, 24/06, 30/09 e 16/12.
          {" "}Fonte: <a href={AGENDA_SOURCES.copom.url} target="_blank" rel="noreferrer">calendário do Banco Central</a>, conferido em {AGENDA_SOURCES.conferidoEm}.
          {" "}O Tesouro Nacional também publicou o <a href={AGENDA_SOURCES.tesouro.url} target="_blank" rel="noreferrer">calendário de divulgações de 2027</a> (resultado das contas públicas e dívida pública), em 21/12/2026.
          {" "}As datas podem mudar ao longo do ano.
        </p>
      </div>
    </div>
  );
}
