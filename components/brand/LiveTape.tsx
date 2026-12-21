"use client";

import { fmtNum } from "@/lib/format";
import { fmtTape, type LiveSnapshot } from "@/lib/live-types";
import { useLive } from "./useLive";

/** Trilho da faixa de cotações, sincronizado com as fontes a cada 5 s (cripto em tempo real); o valor pisca na cor do movimento. */
export function LiveTape({ initial }: { initial: LiveSnapshot }) {
  const { snap, moves, rev } = useLive(initial);
  const row = (hidden: boolean) => (
    <ul className="tape-row" aria-hidden={hidden || undefined}>
      {snap.tape.map((it) => {
        const mv = moves[it.k];
        return (
          <li key={it.k} title={it.delayed ? "B3: atraso de 15 minutos" : it.src}>
            <span className="tape-k">{it.label}</span>
            <span key={mv ? `${it.k}-${rev}` : it.k} className={`tape-v${mv ? (mv > 0 ? " flash-up" : " flash-down") : ""}`}>{fmtTape(it)}</span>
            {it.chg != null && (
              <span className={it.chg >= 0 ? "up" : "down"}>
                {it.chg >= 0 ? "▲" : "▼"} {fmtNum(Math.abs(it.chg))}%
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="tape-track">
      {row(false)}
      {row(true)}
    </div>
  );
}
