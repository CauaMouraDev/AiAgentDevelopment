/** Tipos e formatação do instantâneo ao vivo (usados no servidor e no navegador). */
import { fmtBRL, fmtPct, fmtPts, fmtQuote } from "./format";

export type Ind = { v: number; ref: string } | null;

export type TapeItem = {
  k: string; // chave estável (ex.: "USDBRL", "PETR4", "BTC")
  label: string;
  v: number;
  fmt: "pct" | "brl" | "brl4" | "brlc" | "pts";
  chg: number | null; // variação % (dia ou 24h)
  t: string | null; // horário da informação (ISO)
  delayed?: boolean; // dados da B3: atraso de 15 min
  src?: string; // fonte do último valor (ex.: "Binance, tempo real")
};

export type LiveSnapshot = {
  ts: string; // quando o servidor montou o instantâneo
  tape: TapeItem[];
  term: {
    selic: Ind; cdi: Ind; ipca: Ind; poupanca: Ind; dolar: Ind; ibov: Ind;
    ifix?: Ind;
    di1?: { symb: string; v: number; ref: string } | null;
    cripto: Array<{ sym: string; name: string; price: number; chg: number | null; src?: string }>;
    tesouro: Array<{ name: string; label: string; live: boolean }>;
  };
};

export const fmtTape = (it: Pick<TapeItem, "v" | "fmt">) =>
  it.fmt === "pct" ? fmtPct(it.v) : it.fmt === "brl4" ? fmtBRL(it.v, 4) : it.fmt === "brlc" ? fmtQuote(it.v) : it.fmt === "pts" ? fmtPts(it.v) : fmtQuote(it.v);
