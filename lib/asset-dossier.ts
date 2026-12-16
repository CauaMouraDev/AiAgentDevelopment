import { unstable_cache } from "next/cache";
import { loadSnapshot, saveSnapshot } from "./snapshots";
import { getDividends } from "./market";

/**
 * Ficha completa de um ativo da B3 a partir de fontes públicas:
 *  - Fundamentus (dados dos balanços enviados à CVM): indicadores, balanço patrimonial, resultados, dados do fundo
 *  - Fundamentus: histórico de proventos (data com, valor, tipo e data de pagamento)
 *  - Fundamentus: links para relatórios gerenciais (FNET/B3) e resultados trimestrais (CVM)
 * Os rótulos e valores são exibidos como a fonte publica; nada é estimado aqui.
 */

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const FUND = "https://www.fundamentus.com.br";

async function fetchText(url: string) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "pt-BR,pt;q=0.9", Referer: `${FUND}/` },
    signal: AbortSignal.timeout(15000), cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  const ct = res.headers.get("content-type") ?? "";
  return new TextDecoder(/utf-?8/i.test(ct) ? "utf-8" : "latin1").decode(buf);
}

const decode = (s: string) => s
  .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/\s+/g, " ").trim();

export type Pair = { label: string; value: string };
export type Section = { title: string; pairs: Pair[] };
export type Table = { head: string[]; rows: string[][] };
export type DocLink = { title: string; date: string | null; url: string };

/**
 * Página de detalhes: as tabelas do Fundamentus são pares "rótulo → valor" (td.label → td.data).
 * O título de cada bloco vem de uma linha com td.nivel1 (ex.: "Dados Balanço Patrimonial").
 */
export function parseDetail(html: string): Section[] {
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
  const sections: Section[] = [];
  const clean = (h: string) => decode(h.replace(/<span[^>]*class="[^"]*help[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ""));
  for (const t of body.match(/<table[\s\S]*?<\/table>/gi) ?? []) {
    // Cabeçalhos podem dividir a tabela em colunas lado a lado (ex.: "Oscilações" | "Indicadores";
    // "Últimos 12 meses" | "Últimos 3 meses"). Cada par rótulo→valor vai para o cabeçalho da sua coluna.
    type Range = { from: number; to: number; title: string };
    let groups: Range[] = [{ from: 0, to: 99, title: "" }];
    let subs: Range[] = [];
    const byTitle = new Map<string, Section>();
    const order: Section[] = [];
    const sec = (title: string) => {
      let x = byTitle.get(title);
      if (!x) { x = { title, pairs: [] }; byTitle.set(title, x); order.push(x); }
      return x;
    };
    for (const row of t.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? []) {
      const cells: Array<{ cls: string; text: string; col: number; span: number }> = [];
      let col = 0;
      for (const m of row.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/gi)) {
        const span = Number(m[1].match(/colspan="?(\d+)/i)?.[1] ?? 1);
        cells.push({ cls: m[1], text: clean(m[2]), col, span });
        col += span;
      }
      const h1 = cells.filter((c) => /nivel1/.test(c.cls));
      const h2 = cells.filter((c) => /nivel2/.test(c.cls));
      if (h1.length) { groups = h1.map((c) => ({ from: c.col, to: c.col + c.span, title: c.text })); subs = []; continue; }
      if (h2.length) { subs = h2.map((c) => ({ from: c.col, to: c.col + c.span, title: c.text })); continue; }
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i], d = cells[i + 1];
        if (!/label/.test(c.cls) || !d || !/data/.test(d.cls)) continue;
        i++;
        const label = c.text.replace(/\s*\?$/, "").trim(), value = d.text;
        if (!label || !value) continue;
        const g = groups.find((r) => c.col >= r.from && c.col < r.to) ?? groups[0];
        const sub = subs.find((r) => c.col >= r.from && c.col < r.to);
        sec(sub ? `${g.title}${g.title ? " · " : ""}${sub.title}` : g.title).pairs.push({ label, value });
      }
    }
    for (const x of order) if (x.pairs.length) sections.push(x);
  }
  // Junta blocos sem título seguidos (cabeçalho do ativo) em um só
  const out: Section[] = [];
  for (const x of sections) {
    const prev = out.at(-1);
    if (prev && prev.title === x.title) prev.pairs.push(...x.pairs); else out.push(x);
  }
  return out;
}

/** Primeira tabela com cabeçalho (th) e linhas (td), já como texto. */
export function parseTable(html: string): Table | null {
  const t = (html.match(/<table[^>]*id="resultado[^"]*"[\s\S]*?<\/table>/i) ?? html.match(/<table[\s\S]*?<thead[\s\S]*?<\/table>/i))?.[0];
  if (!t) return null;
  const head = [...t.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => decode(m[1]));
  const body = t.match(/<tbody[\s\S]*?<\/tbody>/i)?.[0] ?? t;
  const rows = [...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
    .map((r) => [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => decode(c[1])))
    .filter((r) => r.length && r.some(Boolean));
  return head.length || rows.length ? { head, rows } : null;
}

/** Links de documentos (relatórios gerenciais, demonstrações, releases) em uma página de listagem. */
export function parseDocs(html: string, base: string): DocLink[] {
  const out: DocLink[] = [];
  for (const r of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? []) {
    const links = [...r.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
    if (!links.length) continue;
    const cells = [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => decode(c[1]));
    const date = cells.find((c) => /^\d{2}\/\d{2}\/\d{4}/.test(c)) ?? null;
    for (const [, href, text] of links) {
      let url: string;
      try { url = new URL(href.replace(/&amp;/g, "&"), base).toString(); } catch { continue; }
      if (!/^https:\/\//.test(url) || url.endsWith("#") || /javascript:/i.test(href)) continue;
      const title = decode(text) || cells.filter((c) => c && c !== date).join(" · ");
      if (!title || /^(ver|baixar|download|exibir)$/i.test(title) && !cells.length) continue;
      out.push({ title: title === "Exibir" || title === "Ver" || title === "Download" ? cells.filter((c) => c && c !== date && c !== title).join(" · ") || title : title, date, url });
    }
  }
  return out.slice(0, 12);
}

export type Dossier = {
  ticker: string;
  type: "acao" | "fii";
  sections: Section[];
  dividends: Table | null;
  docs: DocLink[];
  docsLabel: string;
  links: Array<{ label: string; url: string }>;
  sources: Array<{ label: string; url: string; ok: boolean }>;
  /** Data do último demonstrativo processado pela fonte (dd/mm/aaaa) e se está defasado (> 7 meses). */
  refDate: string | null;
  stale: boolean;
  /** Proventos por data ex (B3 via Yahoo Finance) e dividend yield de 12 meses calculado com eles. */
  paid: { rows: Array<{ exDate: string; amount: number }>; sum12: number; price: number | null; dy12: number | null; source: string } | null;
  notes: string[];
  fetchedAt: string;
};

const brDate = (v: string) => { const m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? new Date(`${m[3]}-${m[2]}-${m[1]}T12:00:00-03:00`) : null; };

/** Arruma a leitura das tabelas de fundos e remove zeros que a fonte não registrou (não afirmar o que não se sabe). */
function tidy(sections: Section[], type: "acao" | "fii", notes: string[], hasDy = false): Section[] {
  const out = sections.map((x) => ({ title: x.title, pairs: [...x.pairs] }));
  const osc = out.find((x) => /oscila/i.test(x.title));
  for (const x of out) {
    if (/resultado/i.test(x.title) && !/·/.test(x.title)) {
      // Fundos: anos vão para Oscilações; rótulos repetidos são as colunas "últimos 12 meses" e "últimos 3 meses"
      const years = x.pairs.filter((p) => /^\d{4}$/.test(p.label));
      if (years.length && osc) { osc.pairs.push(...years); x.pairs = x.pairs.filter((p) => !years.includes(p)); }
      const seen = new Map<string, number>();
      const n = new Map<string, number>();
      for (const p of x.pairs) n.set(p.label, (n.get(p.label) ?? 0) + 1);
      x.pairs = x.pairs.map((p) => {
        if (n.get(p.label) !== 2) return p;
        const i = seen.get(p.label) ?? 0; seen.set(p.label, i + 1);
        return { label: `${p.label} (${i ? "últimos 3 meses" : "últimos 12 meses"})`, value: p.value };
      });
    }
  }
  if (type === "fii") {
    const zero = (v: string) => /^0+(,0+)?%?$/.test(v.trim());
    let dropped = false;
    for (const x of out) {
      const before = x.pairs.length;
      x.pairs = x.pairs.filter((p) => !(/div\. yield|dividendo\/cota|rend\. distribu/i.test(p.label) && zero(p.value)));
      if (x.pairs.length < before) dropped = true;
    }
    if (dropped && !hasDy) notes.push("No Fundamentus, os campos de rendimento distribuído e dividend yield deste fundo aparecem zerados, o que não reflete os pagamentos. Por isso foram omitidos. Confira os rendimentos nos informes mensais do fundo no FNET da B3 (link abaixo).");
  }
  return out.filter((x) => x.pairs.length);
}

async function settle<T>(p: Promise<T>): Promise<{ ok: true; v: T } | { ok: false }> {
  try { return { ok: true, v: await p }; } catch { return { ok: false }; }
}

async function build(ticker: string): Promise<Dossier> {
  const t = encodeURIComponent(ticker);
  // FII/Fiagro/FI-Infra têm página própria; tenta como fundo quando o final é 11 e a página de ação não serve
  const stockUrl = `${FUND}/detalhes.php?papel=${t}`, fiiUrl = `${FUND}/fii_detalhes.php?papel=${t}`;
  let type: "acao" | "fii" = "acao";
  let detail = await settle(fetchText(stockUrl).then(parseDetail));
  const looksEmpty = (s: Section[]) => s.reduce((n, x) => n + x.pairs.length, 0) < 6;
  if (/11B?$/.test(ticker) && (!detail.ok || looksEmpty(detail.v))) {
    const f = await settle(fetchText(fiiUrl).then(parseDetail));
    if (f.ok && !looksEmpty(f.v)) { detail = f; type = "fii"; }
  }
  if (!detail.ok || looksEmpty(detail.v)) throw new Error("Ativo não encontrado no Fundamentus");
  // A página de ações também atende fundos: o primeiro rótulo diz "FII"
  if (detail.v[0]?.pairs[0]?.label === "FII") type = "fii";
  const all = detail.v.flatMap((x) => x.pairs);
  const refDate = all.find((p) => /últ(\.|imo)? (info trimestral|balanço processado)|ult balanco processado/i.test(p.label))?.value ?? null;
  const ref = refDate ? brDate(refDate) : null;
  const stale = !!ref && Date.now() - ref.getTime() > 213 * 86400_000;
  const notes: string[] = [];

  const provUrl = type === "fii" ? `${FUND}/fii_proventos.php?papel=${t}&tipo=2` : `${FUND}/proventos.php?papel=${t}&tipo=2`;
  const docsUrl = type === "fii" ? `${FUND}/fii_relatorios.php?papel=${t}` : `${FUND}/resultados_trimestrais.php?papel=${t}`;
  const [prov, docs, yd] = await Promise.all([
    settle(fetchText(provUrl).then(parseTable)),
    settle(fetchText(docsUrl).then((h) => parseDocs(h, FUND))),
    getDividends(ticker).catch(() => null),
  ]);
  const priceTxt = detail.v.flatMap((x) => x.pairs).find((p) => p.label === "Cotação")?.value;
  const fPrice = priceTxt ? Number(priceTxt.replace(/\./g, "").replace(",", ".")) : NaN;
  let paid: Dossier["paid"] = null;
  if (yd && yd.events.length) {
    const cut = new Date(Date.now() - 365 * 86400_000).toISOString().slice(0, 10);
    const sum12 = yd.events.filter((e) => e.exDate >= cut).reduce((a, e) => a + e.amount, 0);
    const price = yd.price ?? (Number.isFinite(fPrice) ? fPrice : null);
    paid = { rows: yd.events.slice(0, 24), sum12, price, dy12: price && sum12 > 0 ? (sum12 / price) * 100 : null, source: "B3 via Yahoo Finance" };
  }
  const dividends = prov.ok && prov.v ? { head: prov.v.head, rows: prov.v.rows.slice(0, 24) } : null;
  if (dividends && type === "fii") {
    // Fundos costumam pagar todo mês: histórico parado há meses indica fonte desatualizada, não fundo sem pagamentos
    const last = Math.max(...dividends.rows.flat().map((c) => brDate(c)?.getTime() ?? 0));
    const lastY = paid?.rows[0] ? +new Date(`${paid.rows[0].exDate}T12:00:00-03:00`) : 0;
    if (last > 0 && Date.now() - last > 75 * 86400_000)
      notes.push(lastY > last
        ? `O histórico de proventos do Fundamentus termina em ${new Date(last).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}; os pagamentos mais recentes estão na tabela de proventos por data ex, acima.`
        : `O histórico de proventos desta fonte termina em ${new Date(last).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} e pode estar desatualizado. Os rendimentos mais recentes estão nos informes do fundo no FNET da B3.`);
  }

  const root = ticker.slice(0, 4);
  return {
    ticker, type, sections: tidy(detail.v, type, notes, !!paid?.dy12), dividends, paid, refDate, stale, notes,
    docs: docs.ok ? docs.v : [],
    docsLabel: type === "fii" ? "Relatório gerencial, informes e governança do fundo" : "Demonstrações, releases e governança",
    links: type === "fii"
      ? [
        { label: "Relatórios gerenciais e informes do fundo (lista do Fundamentus)", url: docsUrl },
        { label: "FNET da B3: relatório gerencial, informe mensal, fatos relevantes e regulamento (busque pelo código)", url: "https://fnet.bmfbovespa.com.br/fnet/publico/abrirGerenciadorDocumentosCVM" },
        { label: "Fundos listados na B3 (administrador e dados de registro)", url: "https://www.b3.com.br/pt_br/produtos-e-servicos/negociacao/renda-variavel/fundos-de-investimentos/fii/fiis-listados/" },
      ]
      : [
        { label: "Resultados trimestrais e releases (lista do Fundamentus)", url: docsUrl },
        { label: "Empresa na B3: segmento de governança, eventos corporativos e documentos", url: `https://sistemaswebb3-listados.b3.com.br/listedCompaniesPage/?language=pt-br#/search?query=${root}` },
        { label: "CVM: ITR, DFP, formulário de referência (governança e administração) e fatos relevantes", url: "https://www.rad.cvm.gov.br/ENET/frmConsultaExternaCVM.aspx" },
      ],
    sources: [
      { label: "Fundamentus · indicadores e balanços (dados da CVM)", url: type === "fii" ? fiiUrl : stockUrl, ok: true },
      { label: "Fundamentus · proventos", url: provUrl, ok: !!dividends },
      { label: "B3 via Yahoo Finance · proventos por data ex", url: `https://finance.yahoo.com/quote/${t}.SA/history/?filter=div`, ok: !!paid },
      { label: type === "fii" ? "Fundamentus · relatórios do fundo" : "Fundamentus · resultados trimestrais", url: docsUrl, ok: docs.ok },
    ],
    fetchedAt: new Date().toISOString(),
  };
}

/** Ficha do ativo com cache de 6 h e reserva da última leitura boa se a fonte cair. */
export async function getDossier(ticker: string): Promise<Dossier & { restored?: boolean }> {
  const key = `dossie:${ticker}`;
  return unstable_cache(async () => {
    try {
      const d = await build(ticker);
      await saveSnapshot(key, d);
      return d;
    } catch (err) {
      const snap = await loadSnapshot<Dossier>(key);
      if (snap) return { ...snap, restored: true };
      throw err;
    }
  }, ["dossie-v5", ticker], { revalidate: 6 * 3600 })();
}
