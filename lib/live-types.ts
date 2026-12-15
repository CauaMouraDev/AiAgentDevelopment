/** Tipos e formatação do instantâneo ao vivo (usados no servidor e no navegador). */
import { fmtBRL, fmtBRLCompact, fmtNum, fmtPct } from "./format";

export type Ind = { v: number; ref: string } | null;

export type TapeItem = {
  k: string; // chave estável (ex.: "USDBRL", "PETR4", "BTC")
  label: string;
  v: number;
  fmt: "pct" | "brl" | "brl4" | "brlc" | "pts";
  chg: number | null; // variação % (dia ou 24h)
  t: string | null; // horário da informação (ISO)
  delayed?: boolean; // dados da B3: atraso de 15 min
};

export type LiveSnapshot = {
  ts: string; // quando o servidor montou o instantâneo
  tape: TapeItem[];
  term: {
    selic: Ind; cdi: Ind; ipca: Ind; poupanca: Ind; dolar: Ind; ibov: Ind;
    cripto: Array<{ sym: string; name: string; price: number; chg: number | null }>;
    tesouro: Array<{ name: string; label: string; live: boolean }>;
  };
};

export const fmtTape = (it: Pick<TapeItem, "v" | "fmt">) =>
  it.fmt === "pct" ? fmtPct(it.v) : it.fmt === "brl4" ? fmtBRL(it.v, 4) : it.fmt === "brlc" ? fmtBRLCompact(it.v) : it.fmt === "pts" ? `${fmtNum(it.v, 0)} pts` : fmtBRL(it.v);
