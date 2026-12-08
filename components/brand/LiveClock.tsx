"use client";

import { useEffect, useState } from "react";

const fmt = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/**
 * Hora atual de Brasília, calculada no navegador de quem visita.
 * O HTML vem do cache da Vercel e pode ter sido gerado minutos ou horas antes;
 * por isso a hora não pode vir do servidor.
 */
export function LiveClock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const d = new Date();
      setNow(d);
      t = setTimeout(tick, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50); // vira junto com o minuto
    };
    tick();
    const onVisible = () => document.visibilityState === "visible" && setNow(new Date());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const text = now ? fmt.format(now) : "--:--";
  return (
    <time dateTime={now?.toISOString()} aria-label={now ? `${text}, horário de Brasília` : "Carregando horário de Brasília"}>
      {text}
    </time>
  );
}
