import { unstable_cache } from "next/cache";
import type { Result } from "@/lib/market";

/**
 * Taxas e preços dos títulos do Tesouro Direto, do conjunto de dados oficial do Tesouro Transparente.
 * O CSV completo tem ~15 MB de histórico, mas as linhas mais recentes vêm primeiro:
 * lemos só o início do arquivo e paramos.
 */

const CSV_URL =
  "https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/precotaxatesourodireto.csv";
const MAX_BYTES = 256 * 1024;

export type TesouroIndexer = "Selic" | "Prefixado" | "IPCA+" | "IGP-M+";

export type TesouroBond = {
  name: string; // ex.: "Tesouro IPCA+ 2035"
  type: string; // "Tipo Titulo" do arquivo
  indexer: TesouroIndexer;
  maturity: string; // ISO aaaa-mm-dd
  buyRate: number; // % a.a. (para Selic é o ágio/deságio sobre a Selic)
  sellRate: number;
  buyPrice: number; // PU de compra, R$
  semiannualCoupons: boolean;
  minimum?: number; // investimento mínimo informado pela vitrine
  live: boolean; // true = taxa de agora, da vitrine do Tesouro Direto; false = último fechamento publicado
  asOf: string; // ISO da taxa (com hora quando é a de agora)
};

export type TesouroData = { referenceDate: string; liveTime: string | null; bonds: TesouroBond[] };

/** Rótulo de fonte para exibir junto das taxas. */
export function tesouroSource(d: TesouroData) {
  const date = d.referenceDate.split("-").reverse().join("/");
  return d.liveTime ? `Tesouro Direto · taxas de ${date}, ${d.liveTime}` : `Tesouro Transparente · taxas de ${date}`;
}

function indexerOf(type: string): TesouroIndexer {
  if (type.includes("Selic")) return "Selic";
  if (type.includes("IGPM")) return "IGP-M+";
  if (type.includes("Prefixado")) return "Prefixado";
  return "IPCA+"; // IPCA+, IPCA+ com juros semestrais, Renda+, Educa+
}

const brNumber = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));
const brDateToIso = (s: string) => {
  const [d, m, y] = s.split("/");
  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
};

async function readHead(): Promise<string> {
  const res = await fetch(CSV_URL, { signal: AbortSignal.timeout(20_000), cache: "no-store" });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder("latin1");
  let text = "";
  let bytes = 0;
  while (bytes < MAX_BYTES) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => {});
  return text;
}

const LIVE_URL = "https://www.tesourodireto.com.br/o/rentabilidade/investir";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

/** Vitrine oficial do Tesouro Direto: taxas de compra de agora (atualizadas ao longo do dia). */
async function fetchLive(): Promise<TesouroBond[]> {
  const res = await fetch(LIVE_URL, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(10_000), cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as Record<string, Array<Record<string, unknown>>>;
  const rate = (s: unknown) => {
    const m = String(s ?? "").match(/(-?\d+(?:,\d+)?)\s*%/);
    return m ? Number(m[1].replace(",", ".")) : NaN;
  };
  const out: TesouroBond[] = [];
  for (const list of Object.values(json)) {
    if (!Array.isArray(list)) continue;
    for (const b of list) {
      const name = String(b.treasuryBondName ?? "").trim();
      const ix = String(b.investmentProfitabilityIndexerName ?? "").toUpperCase();
      const maturity = String(b.maturityDate ?? "").slice(0, 10);
      if (!name || !maturity || /RESERVA/i.test(name)) continue; // Tesouro Reserva: Selic sem ágio, produto à parte
      const indexer: TesouroIndexer = ix.startsWith("SELIC") ? "Selic" : ix.startsWith("IPCA") ? "IPCA+" : ix.startsWith("IGP") ? "IGP-M+" : "Prefixado";
      const buyRate = ix === "SELIC" ? 0 : rate(ix);
      if (!Number.isFinite(buyRate)) continue;
      out.push({
        name, type: name.replace(/\s+\d{4}$/, ""), indexer, maturity, buyRate, sellRate: rate(b.redemptionProfitabilityFeeIndexerName),
        buyPrice: Number(b.unitaryInvestmentValue) || 0, semiannualCoupons: /juros semestrais/i.test(name),
        minimum: Number(b.investmentBondMinimumValue) || undefined,
        live: true, asOf: String(b.lastMarketPricingDate ?? new Date().toISOString()),
      });
    }
  }
  if (!out.length) throw new Error("Vitrine vazia");
  return out;
}

async function fetchTesouro(): Promise<Result<TesouroData>> {
  const [csv, live] = await Promise.allSettled([fetchCsv(), fetchLive()]);
  if (live.status === "rejected" && csv.status === "fulfilled") return csv.value;
  if (live.status === "rejected") return csv.status === "fulfilled" ? csv.value : { ok: false, error: "Tesouro indisponível", source: "Tesouro Direto" };
  const liveBonds = live.value;
  const newest = liveBonds.map((b) => b.asOf).sort().at(-1)!;
  // Títulos fora da vitrine agora (ex.: venda suspensa) ficam com a taxa do último fechamento, marcados como tal
  const base = csv.status === "fulfilled" && csv.value.ok ? csv.value.data.bonds : [];
  const key = (b: TesouroBond) => `${b.indexer}|${b.maturity}|${b.semiannualCoupons}|${/renda|educa/i.test(b.name)}`;
  const liveKeys = new Set(liveBonds.map(key));
  const liveNames = new Set(liveBonds.map((b) => b.name.toLowerCase()));
  // Renda+ e Educa+ têm datas diferentes nas duas fontes (início x fim dos pagamentos): casa também pelo nome
  const bonds = [...liveBonds, ...base.filter((b) => !liveKeys.has(key(b)) && !liveNames.has(b.name.toLowerCase()))]
    .filter((b) => b.maturity > new Date().toISOString().slice(0, 10))
    .sort((a, b) => a.indexer.localeCompare(b.indexer) || a.maturity.localeCompare(b.maturity));
  return {
    ok: true,
    data: { referenceDate: newest.slice(0, 10), liveTime: newest.slice(11, 16), bonds },
    source: "Tesouro Direto (vitrine oficial) e Tesouro Transparente",
    fetchedAt: new Date().toISOString(),
  };
}

async function fetchCsv(): Promise<Result<TesouroData>> {
  const source = "Tesouro Transparente - Taxas dos títulos ofertados pelo Tesouro Direto";
  try {
    const lines = (await readHead()).split(/\r?\n/);
    const header = lines[0].split(";").map((h) => h.trim());
    const col = (name: string) => header.indexOf(name);
    const iType = col("Tipo Titulo");
    const iMat = col("Data Vencimento");
    const iBase = col("Data Base");
    const iBuy = col("Taxa Compra Manha");
    const iSell = col("Taxa Venda Manha");
    const iPu = col("PU Compra Manha");
    if ([iType, iMat, iBase, iBuy, iSell, iPu].some((i) => i < 0)) throw new Error("Formato do arquivo mudou");

    // Ignora a última linha, que pode estar cortada.
    const rows = lines.slice(1, -1).map((l) => l.split(";")).filter((r) => r.length >= header.length);
    const latest = rows.map((r) => brDateToIso(r[iBase])).sort().at(-1);
    if (!latest) throw new Error("Arquivo sem dados");
    const today = new Date().toISOString().slice(0, 10);

    const bonds = rows
      .filter((r) => brDateToIso(r[iBase]) === latest)
      .map((r): TesouroBond => {
        const type = r[iType].trim();
        const maturity = brDateToIso(r[iMat]);
        return {
          name: `${type} ${maturity.slice(0, 4)}`,
          type,
          indexer: indexerOf(type),
          maturity,
          buyRate: brNumber(r[iBuy]),
          sellRate: brNumber(r[iSell]),
          buyPrice: brNumber(r[iPu]),
          semiannualCoupons: type.includes("Juros Semestrais"),
          live: false,
          asOf: brDateToIso(r[iBase]),
        };
      })
      // Só títulos disponíveis para compra (taxa e preço de compra publicados) e ainda não vencidos.
      .filter((b) => b.buyPrice > 0 && Number.isFinite(b.buyRate) && b.maturity > today)
      .sort((a, b) => a.indexer.localeCompare(b.indexer) || a.maturity.localeCompare(b.maturity));

    return { ok: true, data: { referenceDate: latest, liveTime: null, bonds }, source, fetchedAt: new Date().toISOString() };
  } catch (err) {
    return { ok: false, error: `Falha ao consultar o Tesouro: ${err instanceof Error ? err.message : String(err)}`, source };
  }
}

/** Títulos do Tesouro Direto: taxas de agora da vitrine oficial (cache de 5 min) e o último fechamento como reserva. */
export const getTesouroBonds = unstable_cache(fetchTesouro, ["tesouro-direto-v2"], { revalidate: 5 * 60 });
