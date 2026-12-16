/**
 * Horários das bolsas com fuso IANA (horário de verão automático), feriados e intervalos.
 * Grades de negociação de ações à vista (sessão regular). Feriados calculados por regra para cada ano.
 * Limitações conhecidas (documentadas em docs/FONTES_DE_DADOS.md): feriados de Tóquio e Hong Kong (calendários
 * lunares e nacionais variáveis) só incluem o fim de ano; sessões especiais extraordinárias não são previstas.
 */

export type Phase = "pre" | "open" | "break" | "closing" | "closed";
export type Session = {
  id: string; name: string; city: string; tz: string;
  /** grade do dia em minutos locais; null = sem pregão (fim de semana ou feriado) */
  grade: (ymd: string, wd: number) => { pre?: number; open: number; close: number; closingCall?: number; breaks?: Array<[number, number]>; note?: string } | null;
  holiday: (ymd: string) => string | null;
};

const pad = (n: number) => String(n).padStart(2, "0");
const ymdOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const wdOf = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay();

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymdOf(y, month, day);
}
/** n-ésima ocorrência (1..5) do dia da semana `wd` no mês; n = -1 = última. */
function nth(y: number, m: number, wd: number, n: number) {
  if (n > 0) { const first = wdOf(ymdOf(y, m, 1)); return ymdOf(y, m, 1 + ((wd - first + 7) % 7) + (n - 1) * 7); }
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate(); const lw = wdOf(ymdOf(y, m, lastDay));
  return ymdOf(y, m, lastDay - ((lw - wd + 7) % 7));
}
/** Feriado em fim de semana: sábado → sexta, domingo → segunda (regra americana). */
const usObserved = (ymd: string) => (wdOf(ymd) === 6 ? addDays(ymd, -1) : wdOf(ymd) === 0 ? addDays(ymd, 1) : ymd);

function b3Holidays(y: number): Record<string, string> {
  const e = easter(y);
  return {
    [ymdOf(y, 1, 1)]: "Confraternização Universal", [addDays(e, -48)]: "Carnaval", [addDays(e, -47)]: "Carnaval",
    [addDays(e, -2)]: "Sexta-feira Santa", [ymdOf(y, 4, 21)]: "Tiradentes", [ymdOf(y, 5, 1)]: "Dia do Trabalho",
    [addDays(e, 60)]: "Corpus Christi", [ymdOf(y, 9, 7)]: "Independência", [ymdOf(y, 10, 12)]: "Nossa Senhora Aparecida",
    [ymdOf(y, 11, 2)]: "Finados", [ymdOf(y, 11, 15)]: "Proclamação da República", [ymdOf(y, 11, 20)]: "Consciência Negra",
    [ymdOf(y, 12, 24)]: "Véspera de Natal (sem pregão)", [ymdOf(y, 12, 25)]: "Natal", [ymdOf(y, 12, 31)]: "Último dia do ano (sem pregão)",
  };
}
function nyseHolidays(y: number): Record<string, string> {
  const e = easter(y);
  const h: Record<string, string> = {
    [nth(y, 1, 1, 3)]: "Martin Luther King Jr. Day", [nth(y, 2, 1, 3)]: "Presidents' Day", [addDays(e, -2)]: "Good Friday",
    [nth(y, 5, 1, -1)]: "Memorial Day", [usObserved(ymdOf(y, 6, 19))]: "Juneteenth", [usObserved(ymdOf(y, 7, 4))]: "Independence Day",
    [nth(y, 9, 1, 1)]: "Labor Day", [nth(y, 11, 4, 4)]: "Thanksgiving", [usObserved(ymdOf(y, 12, 25))]: "Christmas",
  };
  const ny = ymdOf(y, 1, 1); if (wdOf(ny) !== 6) h[usObserved(ny)] = "New Year's Day"; // NYSE não antecipa para 31/12
  return h;
}
function nyseEarly(y: number): Record<string, string> {
  const out: Record<string, string> = {};
  const jul3 = ymdOf(y, 7, 3); if (wdOf(jul3) >= 1 && wdOf(jul3) <= 4) out[jul3] = "véspera da Independência";
  out[addDays(nth(y, 11, 4, 4), 1)] = "dia seguinte ao Thanksgiving";
  const dec24 = ymdOf(y, 12, 24); if (wdOf(dec24) >= 1 && wdOf(dec24) <= 4) out[dec24] = "véspera de Natal";
  return out;
}
function ukHolidays(y: number): Record<string, string> {
  const e = easter(y);
  const sub = (ymd: string) => (wdOf(ymd) === 6 ? addDays(ymd, 2) : wdOf(ymd) === 0 ? addDays(ymd, 1) : ymd);
  const xmas = ymdOf(y, 12, 25), boxing = ymdOf(y, 12, 26);
  const xs = sub(xmas); let bs = sub(boxing); if (bs === xs) bs = addDays(xs, 1);
  return {
    [sub(ymdOf(y, 1, 1))]: "New Year's Day", [addDays(e, -2)]: "Good Friday", [addDays(e, 1)]: "Easter Monday",
    [nth(y, 5, 1, 1)]: "Early May bank holiday", [nth(y, 5, 1, -1)]: "Spring bank holiday", [nth(y, 8, 1, -1)]: "Summer bank holiday",
    [xs]: "Christmas Day", [bs]: "Boxing Day",
  };
}
function xetraHolidays(y: number): Record<string, string> {
  const e = easter(y);
  return {
    [ymdOf(y, 1, 1)]: "Neujahr", [addDays(e, -2)]: "Karfreitag", [addDays(e, 1)]: "Ostermontag", [ymdOf(y, 5, 1)]: "Tag der Arbeit",
    [ymdOf(y, 12, 24)]: "Heiligabend", [ymdOf(y, 12, 25)]: "1. Weihnachtstag", [ymdOf(y, 12, 26)]: "2. Weihnachtstag", [ymdOf(y, 12, 31)]: "Silvester",
  };
}
const tseYearEnd = (y: number): Record<string, string> => ({ [ymdOf(y, 1, 1)]: "Ano-Novo", [ymdOf(y, 1, 2)]: "Ano-Novo", [ymdOf(y, 1, 3)]: "Ano-Novo", [ymdOf(y, 12, 31)]: "Fim de ano" });
const hkYearEnd = (y: number): Record<string, string> => ({ [ymdOf(y, 1, 1)]: "Ano-Novo", [ymdOf(y, 12, 25)]: "Natal", [ymdOf(y, 12, 26)]: "Natal" });

const byYear = (f: (y: number) => Record<string, string>) => (ymd: string) => f(Number(ymd.slice(0, 4)))[ymd] ?? null;
const weekday = (wd: number) => wd >= 1 && wd <= 5;

/** A grade da B3 acompanha o horário de verão dos EUA: com Nova York em UTC−5 (horário padrão), o pregão vai até 18h. */
function usStandardTime(ymd: string) {
  const noonUtc = new Date(`${ymd}T17:00:00Z`);
  const ny = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", hourCycle: "h23" }).format(noonUtc));
  return ny === 12; // 17h UTC = 12h em Nova York só no horário padrão (UTC−5)
}

export const SESSIONS: Session[] = [
  {
    id: "b3", name: "B3", city: "São Paulo", tz: "America/Sao_Paulo", holiday: byYear(b3Holidays),
    grade: (ymd, wd) => {
      if (!weekday(wd)) return null;
      const late = usStandardTime(ymd); // nov–mar: 10h–17h55 + leilão até 18h; mar–nov: 10h–16h55 + leilão até 17h
      const close = late ? 18 * 60 : 17 * 60;
      const ash = addDays(easter(Number(ymd.slice(0, 4))), -46) === ymd; // Quarta-feira de Cinzas: abre às 13h
      return { pre: ash ? 12 * 60 + 45 : 9 * 60 + 45, open: ash ? 13 * 60 : 10 * 60, close, closingCall: close - 5, note: ash ? "Quarta-feira de Cinzas: pregão a partir das 13h" : undefined };
    },
  },
  {
    id: "nyse", name: "NYSE", city: "Nova York", tz: "America/New_York", holiday: byYear(nyseHolidays),
    grade: (ymd, wd) => {
      if (!weekday(wd)) return null;
      const early = nyseEarly(Number(ymd.slice(0, 4)))[ymd];
      return { open: 9 * 60 + 30, close: early ? 13 * 60 : 16 * 60, note: early ? `fechamento antecipado (${early})` : undefined };
    },
  },
  {
    id: "lse", name: "LSE", city: "Londres", tz: "Europe/London", holiday: byYear(ukHolidays),
    grade: (ymd, wd) => {
      if (!weekday(wd)) return null;
      const early = ymd.endsWith("-12-24") || ymd.endsWith("-12-31");
      return { pre: 7 * 60 + 50, open: 8 * 60, close: early ? 12 * 60 + 35 : 16 * 60 + 35, closingCall: early ? 12 * 60 + 30 : 16 * 60 + 30, note: early ? "fechamento antecipado" : undefined };
    },
  },
  { id: "xetra", name: "Xetra", city: "Frankfurt", tz: "Europe/Berlin", holiday: byYear(xetraHolidays), grade: (_, wd) => (weekday(wd) ? { open: 9 * 60, close: 17 * 60 + 35, closingCall: 17 * 60 + 30 } : null) },
  { id: "tse", name: "TSE", city: "Tóquio", tz: "Asia/Tokyo", holiday: byYear(tseYearEnd), grade: (_, wd) => (weekday(wd) ? { open: 9 * 60, close: 15 * 60 + 30, closingCall: 15 * 60 + 25, breaks: [[11 * 60 + 30, 12 * 60 + 30]] } : null) },
  { id: "hkex", name: "HKEX", city: "Hong Kong", tz: "Asia/Hong_Kong", holiday: byYear(hkYearEnd), grade: (_, wd) => (weekday(wd) ? { pre: 9 * 60, open: 9 * 60 + 30, close: 16 * 60 + 10, closingCall: 16 * 60, breaks: [[12 * 60, 13 * 60]] } : null) },
];

const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
export function localTime(tz: string, now: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
    .formatToParts(now).map((x) => [x.type, x.value]));
  const wd = WD[p.weekday] ?? wdOf(`${p.year}-${p.month}-${p.day}`);
  return { ymd: `${p.year}-${p.month}-${p.day}`, wd, min: Number(p.hour) * 60 + Number(p.minute) + Number(p.second) / 60, hhmm: `${p.hour}:${p.minute}` };
}

const dur = (m: number) => {
  const h = Math.floor(m / 60), mm = Math.floor(m % 60);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h ${String(mm).padStart(2, "0")}min` : `${mm}min`;
};
const fmtMin = (m: number) => `${pad(Math.floor(m / 60))}h${m % 60 ? pad(m % 60) : ""}`;

export type SessionStatus = { phase: Phase; open: boolean; hhmm: string; progress: number; label: string; detail: string };

/** Estado da bolsa num instante: pré-abertura, aberta, intervalo, leilão de fechamento ou fechada (com o motivo). */
export function sessionStatus(s: Session, now: Date): SessionStatus {
  const { ymd, wd, min, hhmm } = localTime(s.tz, now);
  const hol = s.holiday(ymd);
  const g = hol ? null : s.grade(ymd, wd);
  if (g) {
    const range = `pregão ${fmtMin(g.open)}–${fmtMin(g.close)}${g.note ? ` · ${g.note}` : ""}`;
    const inBreak = g.breaks?.find(([a, b]) => min >= a && min < b);
    if (min >= g.open && min < g.close) {
      const progress = (min - g.open) / (g.close - g.open);
      if (inBreak) return { phase: "break", open: false, hhmm, progress, label: `intervalo, volta em ${dur(inBreak[1] - min)}`, detail: range };
      if (g.closingCall != null && min >= g.closingCall) return { phase: "closing", open: true, hhmm, progress, label: `leilão de fechamento, termina em ${dur(g.close - min)}`, detail: range };
      return { phase: "open", open: true, hhmm, progress, label: `fecha em ${dur(g.close - min)}`, detail: range };
    }
    if (g.pre != null && min >= g.pre && min < g.open) return { phase: "pre", open: false, hhmm, progress: 0, label: `pré-abertura, abre em ${dur(g.open - min)}`, detail: range };
    if (min < g.open) return { phase: "closed", open: false, hhmm, progress: 0, label: `abre em ${dur(g.open - min)}`, detail: range };
  }
  // próximo pregão
  let day = ymd, ahead = 0;
  for (let k = 1; k <= 14; k++) {
    day = addDays(ymd, k);
    const ng = s.holiday(day) ? null : s.grade(day, wdOf(day));
    if (ng) { ahead = k * 1440 + ng.open - min; break; }
  }
  return { phase: "closed", open: false, hhmm, progress: 0, label: `abre em ${dur(ahead)}`, detail: hol ? `feriado: ${hol}` : wd === 0 || wd === 6 ? "fim de semana" : "pregão encerrado" };
}
