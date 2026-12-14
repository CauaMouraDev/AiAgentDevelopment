import { getSentiment } from "@/lib/sentiment";
import { SentimentTerminal, type TerminalItem } from "./SentimentTerminal";

/** Terminal de medo e ganância: B3 (cálculo aberto), EUA (CNN) e cripto (Alternative.me), na mesma régua. */
export async function FearGreed() {
  const s = await getSentiment();
  const items: TerminalItem[] = [
    { key: "b3", code: "B3", name: "Bolsa brasileira", g: s.b3.ok ? s.b3.data : null, source: s.b3.ok ? s.b3.data.source : s.b3.source },
    { key: "eua", code: "EUA", name: "Bolsa americana", g: s.eua.ok ? s.eua.data : null, source: s.eua.ok ? s.eua.data.source : s.eua.source },
    { key: "cripto", code: "CRIPTO", name: "Criptoativos", g: s.cripto.ok ? s.cripto.data : null, source: s.cripto.ok ? s.cripto.data.source : s.cripto.source },
  ];
  return <SentimentTerminal items={items} />;
}
