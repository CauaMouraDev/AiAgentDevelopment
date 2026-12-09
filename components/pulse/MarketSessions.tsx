"use client";

import { useEffect, useState } from "react";

/** Horário regular de negociação de cada bolsa, no fuso local dela. Não considera feriados nem leilões. */
const SESSIONS = [
  { id: "b3", name: "B3", city: "São Paulo", tz: "America/Sao_Paulo", open: 10 * 60, close: 17 * 60 },
  { id: "nyse", name: "NYSE", city: "Nova York", tz: "America/New_York", open: 9 * 60 + 30, close: 16 * 60 },
  { id: "lse", name: "LSE", city: "Londres", tz: "Europe/London", open: 8 * 60, close: 16 * 60 + 30 },
  { id: "xetra", name: "Xetra", city: "Frankfurt", tz: "Europe/Berlin", open: 9 * 60, close: 17 * 60 + 30 },
  { id: "tse", name: "TSE", city: "Tóquio", tz: "Asia/Tokyo", open: 9 * 60, close: 15 * 60 + 30 },
  { id: "hkex", name: "HKEX", city: "Hong Kong", tz: "Asia/Hong_Kong", open: 9 * 60 + 30, close: 16 * 60 },
] as const;

const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function local(tz: string, now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { wd: WD[parts.weekday], min: Number(parts.hour) * 60 + Number(parts.minute) + Number(parts.second) / 60, hhmm: `${parts.hour}:${parts.minute}` };
}

const dur = (m: number) => {
  const h = Math.floor(m / 60);
  const mm = Math.floor(m % 60);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h ${String(mm).padStart(2, "0")}min` : `${mm}min`;
};

function status(s: (typeof SESSIONS)[number], now: Date) {
  const { wd, min, hhmm } = local(s.tz, now);
  const weekday = wd >= 1 && wd <= 5;
  if (weekday && min >= s.open && min < s.close) {
    return { open: true, hhmm, progress: (min - s.open) / (s.close - s.open), label: `fecha em ${dur(s.close - min)}` };
  }
  // próxima abertura: hoje (antes do horário) ou no próximo dia útil
  let days = 0;
  let d = wd;
  if (!(weekday && min < s.open)) {
    do { days++; d = (d + 1) % 7; } while (d === 0 || d === 6);
  }
  return { open: false, hhmm, progress: 0, label: `abre em ${dur(days * 1440 + s.open - min)}` };
}

/** Relógio das bolsas pelo mundo: aberta ou fechada, quanto do pregão já passou e quanto falta. */
export function MarketSessions() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const rows = now ? SESSIONS.map((s) => ({ s, st: status(s, now) })) : null;
  const openN = rows?.filter((r) => r.st.open).length ?? 0;

  return (
    <>
      <p className="sess-sum">
        {rows ? <><strong>{openN}</strong> de {SESSIONS.length} bolsas abertas agora · cripto negocia 24 h</> : "Calculando horários…"}
      </p>
      <ul className="sess">
        {SESSIONS.map((s, i) => {
          const st = rows?.[i].st;
          return (
            <li key={s.id} className={st?.open ? "is-open" : ""}>
              <span className="sess-led" aria-hidden />
              <span className="sess-name"><strong>{s.name}</strong><span className="dim">{s.city}</span></span>
              <span className="sess-time mono">{st?.hhmm ?? "--:--"}</span>
              <span className="sess-track" aria-hidden><i style={{ transform: `scaleX(${st?.progress ?? 0})` }} /></span>
              <span className="sess-state">
                <span className={st?.open ? "up" : "dim"}>{st ? (st.open ? "Aberta" : "Fechada") : "…"}</span>
                <span className="dim">{st?.label ?? ""}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
