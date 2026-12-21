import { RADAR } from "@/content/radar";
import { getCryptoSparks, getLiveQuotes, getMacroIndicators, getPoupanca, getSpotDollar, type LiveQuote } from "./market";
import { getTesouroBonds } from "./tesouro";
import { benchmarkDi, getDi1Curve, getIfix } from "./b3";
import type { LiveSnapshot, TapeItem } from "./live-types";

const fmtRef = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Tudo o que se mexe no mercado, num único instantâneo: juros e inflação (BCB), câmbio à vista,
 * Ibovespa e ações do radar (B3 via Yahoo Finance), cripto (CoinGecko) e Tesouro Direto (vitrine oficial).
 * Cada item leva o horário da própria fonte.
 */
export async function getLiveSnapshot(): Promise<LiveSnapshot> {
  const tickers = [...RADAR.acoes.map((a) => a.ticker), ...RADAR.fiis.map((f) => f.ticker)];
  const [macro, poup, usd, live, crypto, td, ifix, di] = await Promise.all([
    getMacroIndicators(),
    getPoupanca().catch(() => null),
    getSpotDollar(5).catch(() => null),
    getLiveQuotes(["EURBRL=X", "^BVSP", ...tickers], 5).catch(() => ({} as Record<string, LiveQuote>)),
    getCryptoSparks(RADAR.cripto.map((c) => c.id), 20).catch(() => null),
    getTesouroBonds().catch(() => null),
    getIfix().catch(() => null),
    getDi1Curve().catch(() => null),
  ]);
  const di1 = di ? benchmarkDi(di.contracts) : null;

  const tape: TapeItem[] = [];
  if (macro.selic.ok) tape.push({ k: "SELIC", label: "SELIC", v: macro.selic.data.value, fmt: "pct", chg: null, t: null });
  if (macro.cdi.ok) tape.push({ k: "CDI", label: "CDI", v: macro.cdi.data.value, fmt: "pct", chg: null, t: null });
  if (macro.ipca12m.ok) tape.push({ k: "IPCA", label: "IPCA 12M", v: macro.ipca12m.data.value, fmt: "pct", chg: null, t: null });
  if (usd?.ok) tape.push({ k: "USDBRL", label: "USD/BRL", v: usd.data.price, fmt: "brl4", chg: usd.data.changePercent, t: usd.data.time });
  const eur = live["EURBRL=X"];
  if (eur) tape.push({ k: "EURBRL", label: "EUR/BRL", v: eur.price, fmt: "brl4", chg: eur.changePercent, t: eur.time });
  const ibov = live["^BVSP"];
  if (ibov) tape.push({ k: "IBOV", label: "IBOV", v: ibov.price, fmt: "pts", chg: ibov.changePercent, t: ibov.time, delayed: true });
  if (ifix) tape.push({ k: "IFIX", label: "IFIX", v: ifix.value, fmt: "pts", chg: ifix.changePct, t: ifix.time, delayed: true, src: ifix.source });
  if (di && di1) tape.push({ k: "DI1", label: di1.symb, v: di1.rate, fmt: "pct", chg: null, t: di.time, delayed: true, src: "B3 (DI futuro)" });
  for (const t of tickers) {
    const q = live[t];
    if (q) tape.push({ k: t, label: t, v: q.price, fmt: "brl", chg: q.changePercent, t: q.time, delayed: true });
  }
  const cr = crypto?.ok ? crypto.data : [];
  for (const c of cr) {
    const sym = RADAR.cripto.find((x) => x.id === c.id)?.simbolo ?? c.symbol;
    tape.push({ k: sym, label: sym, v: c.price, fmt: "brl", chg: c.change24h, t: crypto?.ok ? crypto.fetchedAt : null, src: "CoinGecko" });
  }

  const ind = (r: typeof macro.selic) => (r.ok ? { v: r.data.value, ref: r.data.referenceDate } : null);
  const best = (re: RegExp) => {
    if (!td?.ok) return undefined;
    return [...td.data.bonds].filter((b) => re.test(b.name)).sort((a, b) => Number(b.live) - Number(a.live) || b.buyRate - a.buyRate)[0];
  };
  const ipcaPlus = best(/^Tesouro IPCA\+ \d{4}$/), pre = best(/^Tesouro Prefixado \d{4}$/), selicB = best(/^Tesouro Selic \d{4}$/);
  const f2 = (n: number) => n.toFixed(2).replace(".", ",");

  return {
    ts: new Date().toISOString(),
    tape,
    term: {
      selic: ind(macro.selic),
      cdi: ind(macro.cdi),
      ipca: ind(macro.ipca12m),
      poupanca: poup?.ok ? { v: poup.data.annualized, ref: poup.data.periodStart } : null,
      dolar: usd?.ok ? { v: usd.data.price, ref: fmtRef(usd.data.time) } : null,
      ibov: ibov ? { v: ibov.price, ref: `${fmtRef(ibov.time)} (atraso de 15 min)` } : null,
      ifix: ifix ? { v: ifix.value, ref: `${fmtRef(ifix.time)} (atraso de 15 min)` } : null,
      di1: di && di1 ? { symb: di1.symb, v: di1.rate, ref: `${fmtRef(di.time)} (atraso de 15 min)` } : null,
      cripto: cr.map((c) => ({ sym: RADAR.cripto.find((x) => x.id === c.id)?.simbolo ?? c.symbol, name: c.name, price: c.price, chg: c.change24h, src: "CoinGecko" })),
      tesouro: [
        selicB && { name: selicB.name, label: `Selic + ${f2(selicB.buyRate)}%`, live: selicB.live },
        pre && { name: pre.name, label: `${f2(pre.buyRate)}% a.a.`, live: pre.live },
        ipcaPlus && { name: ipcaPlus.name, label: `IPCA + ${f2(ipcaPlus.buyRate)}%`, live: ipcaPlus.live },
      ].filter(Boolean) as LiveSnapshot["term"]["tesouro"],
    },
  };
}
