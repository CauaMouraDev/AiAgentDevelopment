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
};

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

async function fetchTesouro(): Promise<Result<{ referenceDate: string; bonds: TesouroBond[] }>> {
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
        };
      })
      // Só títulos disponíveis para compra (taxa e preço de compra publicados) e ainda não vencidos.
      .filter((b) => b.buyPrice > 0 && Number.isFinite(b.buyRate) && b.maturity > today)
      .sort((a, b) => a.indexer.localeCompare(b.indexer) || a.maturity.localeCompare(b.maturity));

    return { ok: true, data: { referenceDate: latest, bonds }, source, fetchedAt: new Date().toISOString() };
  } catch (err) {
    return { ok: false, error: `Falha ao consultar o Tesouro: ${err instanceof Error ? err.message : String(err)}`, source };
  }
}

/** Títulos do Tesouro Direto do último dia publicado, em cache por 3 horas. */
export const getTesouroBonds = unstable_cache(fetchTesouro, ["tesouro-direto"], { revalidate: 3 * 60 * 60 });
