/**
 * Calendário financeiro brasileiro (feriados nacionais usados pela ANBIMA para
 * contagem de dias úteis). Calculado por regra — não depende de rede.
 *
 * Feriados: 1/1, Carnaval (segunda e terça), Sexta-feira Santa, Tiradentes (21/4),
 * Dia do Trabalho (1/5), Corpus Christi, Independência (7/9), Nossa Senhora
 * Aparecida (12/10), Finados (2/11), Proclamação da República (15/11),
 * Consciência Negra (20/11, nacional desde 2024) e Natal (25/12).
 * 24/12 e 31/12 não são feriados bancários (só não há pregão na B3).
 */
import { easter } from "./market-hours";

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const parseYmd = (s: string) => new Date(`${s}T12:00:00Z`);
export const addDaysYmd = (s: string, n: number) => {
  const d = parseYmd(s); d.setUTCDate(d.getUTCDate() + n); return ymd(d);
};
/** Soma meses mantendo o dia (31/01 + 1 mês → 28 ou 29/02). */
export const addMonthsYmd = (s: string, n: number) => {
  const d = parseYmd(s); const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return ymd(d);
};
export const calendarDaysBetween = (a: string, b: string) => Math.round((parseYmd(b).getTime() - parseYmd(a).getTime()) / 86_400_000);

const cache = new Map<number, Map<string, string>>();
export function nationalHolidays(y: number): Map<string, string> {
  const hit = cache.get(y); if (hit) return hit;
  const e = easter(y);
  const m = new Map<string, string>([
    [`${y}-01-01`, "Confraternização Universal"], [addDaysYmd(e, -48), "Carnaval"], [addDaysYmd(e, -47), "Carnaval"],
    [addDaysYmd(e, -2), "Sexta-feira Santa"], [`${y}-04-21`, "Tiradentes"], [`${y}-05-01`, "Dia do Trabalho"],
    [addDaysYmd(e, 60), "Corpus Christi"], [`${y}-09-07`, "Independência do Brasil"], [`${y}-10-12`, "Nossa Senhora Aparecida"],
    [`${y}-11-02`, "Finados"], [`${y}-11-15`, "Proclamação da República"], [`${y}-12-25`, "Natal"],
  ]);
  if (y >= 2024) m.set(`${y}-11-20`, "Dia Nacional de Zumbi e da Consciência Negra");
  cache.set(y, m);
  return m;
}
export const holidayName = (s: string) => nationalHolidays(Number(s.slice(0, 4))).get(s) ?? null;

/* Contagem rápida: datas viram números de dia (dias desde 1970-01-01) e os feriados ficam num conjunto por ano. */
const dayNum = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86_400_000;
const holidayDays = new Map<number, Set<number>>();
function holidaySet(y: number) {
  let h = holidayDays.get(y);
  if (!h) { h = new Set([...nationalHolidays(y).keys()].map(dayNum)); holidayDays.set(y, h); }
  return h;
}
const yearOf = (dn: number) => new Date(dn * 86_400_000).getUTCFullYear();
/** 1970-01-01 foi quinta-feira: (dn + 4) % 7 dá o dia da semana (0 = domingo). */
const isBusinessDn = (dn: number, y = yearOf(dn)) => { const wd = (((dn + 4) % 7) + 7) % 7; return wd !== 0 && wd !== 6 && !holidaySet(y).has(dn); };

export function isBusinessDay(s: string) {
  return isBusinessDn(dayNum(s), +s.slice(0, 4));
}
/** Próximo dia útil (o próprio dia, se já for útil). */
export function nextBusinessDay(s: string) {
  let d = s; while (!isBusinessDay(d)) d = addDaysYmd(d, 1); return d;
}
/**
 * Dias úteis entre duas datas na convenção ANBIMA: conta do dia inicial
 * (inclusive) ao final (exclusive). Ex.: aplicação numa segunda, resgate na
 * terça = 1 dia útil de rendimento.
 */
export function businessDaysBetween(start: string, end: string) {
  if (end <= start) return 0;
  const a = dayNum(start), b = dayNum(end);
  let n = 0, y = +start.slice(0, 4), yEnd = Date.UTC(y + 1, 0, 1) / 86_400_000;
  for (let d = a; d < b; d++) {
    if (d >= yEnd) { y++; yEnd = Date.UTC(y + 1, 0, 1) / 86_400_000; }
    if (isBusinessDn(d, y)) n++;
  }
  return n;
}
/** Data de hoje no fuso de São Paulo (AAAA-MM-DD). */
export const todaySP = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
