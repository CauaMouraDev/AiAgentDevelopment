import { unstable_cache } from "next/cache";
import { loadSnapshot, saveSnapshot } from "./snapshots";

/**
 * Debêntures negociadas no mercado secundário, com a taxa indicativa diária da ANBIMA
 * (referência oficial do mercado para marcação a mercado). Arquivo público: merc-sec-debentures/arqs/dbAAMMDD.txt
 * Cada papel traz código, emissor, vencimento, indexador, taxa indicativa, PU e duration.
 */
export type Debenture = {
  code: string;
  issuer: string;
  maturity: string; // aaaa-mm-dd
  index: string; // como publicado: "DI + 1,2000%", "IPCA + 6,5000%", "108,0000% do DI"
  kind: "di+" | "di%" | "ipca+" | "pre";
  rate: number; // taxa indicativa: spread (DI+), % do DI, juro real (IPCA+) ou taxa prefixada
  pu: number | null;
  durationDays: number | null;
};

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const n = (s: string | undefined) => {
  const t = (s ?? "").replace(/\s|%/g, "").replace(/\./g, "").replace(",", ".");
  if (!t || /^-+$/.test(t) || /N\/D/i.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
};
const iso = (br: string) => { const m = br.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

export function parseDebentures(txt: string): { refDate: string | null; rows: Debenture[]; legend: string[] } {
  const lines = txt.split(/\r?\n/);
  const h = lines.findIndex((l) => /^C[óo]digo@/i.test(l.trim()));
  const refDate = iso(lines.slice(0, Math.max(h, 0)).join(" ").match(/(\d{2}\/\d{2}\/\d{4})/)?.[1] ?? "");
  const legend = lines.filter((l) => !l.includes("@") && /\(\*+\)/.test(l)).map((l) => l.trim()).slice(0, 6);
  if (h < 0) throw new Error("Arquivo da ANBIMA em formato inesperado");
  const head = lines[h].split("@").map((x) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim());
  const col = (re: RegExp) => head.findIndex((x) => re.test(x));
  const c = { code: 0, name: col(/^nome/), venc: col(/venc/), idx: col(/indice|correcao/), ind: col(/taxa indicativa/), pu: col(/^pu$/), dur: col(/duration/) };
  if (c.ind < 0 || c.venc < 0 || c.idx < 0) throw new Error("Colunas da ANBIMA não encontradas");
  const rows: Debenture[] = [];
  for (const l of lines.slice(h + 1)) {
    const f = l.split("@");
    if (f.length < head.length - 2) continue;
    const code = f[c.code].trim().toUpperCase(), maturity = iso(f[c.venc] ?? ""), index = (f[c.idx] ?? "").trim(), rate = n(f[c.ind]);
    if (!/^[A-Z0-9]{4,}$/.test(code) || !maturity || rate == null) continue;
    const u = index.toUpperCase();
    const kind: Debenture["kind"] | null = /IPCA/.test(u) ? "ipca+" : /%\s*(DO\s*)?DI/.test(u) ? "di%" : /DI\s*\+/.test(u) ? "di+" : /PR[EÉ]|PREFIX/.test(u) ? "pre" : null;
    if (!kind) continue; // IGP-M e outros sem projeção: fora
    rows.push({ code, issuer: (f[c.name] ?? "").trim(), maturity, index, kind, rate, pu: c.pu >= 0 ? n(f[c.pu]) : null, durationDays: c.dur >= 0 ? n(f[c.dur]) : null });
  }
  if (rows.length < 50) throw new Error("Poucas debêntures no arquivo da ANBIMA");
  return { refDate, rows, legend };
}

async function loadLatest() {
  let lastErr: unknown;
  for (let back = 0; back < 8; back++) {
    const d = new Date(Date.now() - back * 86400_000);
    const ymd = d.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(/-/g, "").slice(2);
    try {
      const res = await fetch(`https://www.anbima.com.br/informacoes/merc-sec-debentures/arqs/db${ymd}.txt`, {
        headers: { "User-Agent": UA, Accept: "text/plain,*/*" }, signal: AbortSignal.timeout(15000), cache: "no-store",
      });
      if (!res.ok) { lastErr = new Error(`HTTP ${res.status}`); continue; }
      const txt = new TextDecoder("latin1").decode(await res.arrayBuffer());
      const out = parseDebentures(txt);
      return { ...out, refDate: out.refDate ?? `20${ymd.slice(0, 2)}-${ymd.slice(2, 4)}-${ymd.slice(4, 6)}`, url: res.url, head: txt.split(/\r?\n/).slice(0, 8) };
    } catch (err) { lastErr = err; }
  }
  throw lastErr instanceof Error ? lastErr : new Error("ANBIMA indisponível");
}

export type DebentureSet = { refDate: string | null; rows: Debenture[]; legend: string[]; url: string; head?: string[]; restored?: boolean };

/** Debêntures da ANBIMA (cache de 6 h; reserva no Supabase se a fonte cair). */
export const getDebentures = unstable_cache(async (): Promise<DebentureSet | null> => {
  try {
    const d = await loadLatest();
    await saveSnapshot("anbima:debentures", d);
    return d;
  } catch {
    const snap = await loadSnapshot<DebentureSet>("anbima:debentures");
    return snap ? { ...snap, restored: true } : null;
  }
}, ["anbima-deb-v2"], { revalidate: 6 * 3600 });
