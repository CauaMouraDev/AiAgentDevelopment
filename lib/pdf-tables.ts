/**
 * Reconstrói tabelas a partir do texto de um PDF (extrato da B3, notas e relatórios de corretoras).
 * Recebe os trechos de texto com posição (x, y) e devolve seções no mesmo formato das abas de uma
 * planilha, para usar o mesmo leitor (rowsToHoldings). Função pura: roda no navegador.
 */
import { isHeaderCell, isHeaderRow } from "./wallet";

export type PdfItem = { str: string; x: number; y: number; w: number; page: number };
export type Section = { sheet: string; data: string[][] };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
/** Títulos de seção do extrato de posição da B3 */
const SECTION = /^(acoes|bdrs?|etfs?|fundos? de investimento|fundos imobiliarios|renda fixa|tesouro direto|emprestimos?( de ativos)?|proventos.*|opcoes|termo|futuro)$/;
const NUMERIC = /^[-–]?(r\$\s*)?[\d.]+(,\d+)?%?$|^\d{2}\/\d{2}\/\d{4}$|^[-–]$/i;

type Cell = { text: string; x0: number; x1: number };

type Line = { cells: Cell[]; y: number; page: number };

/** Junta trechos da mesma linha (mesmo y) e separa em células pelos espaços entre eles. */
function linesOf(items: PdfItem[]): Line[] {
  const sorted = items.filter((i) => i.str.trim()).sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  const lines: PdfItem[][] = [];
  for (const it of sorted) {
    const last = lines.at(-1);
    if (last && last[0].page === it.page && Math.abs(last[0].y - it.y) <= 2.5) last.push(it);
    else lines.push([it]);
  }
  return lines.map((l) => {
    l.sort((a, b) => a.x - b.x);
    const cells: Cell[] = [];
    for (const it of l) {
      const c = cells.at(-1);
      const gap = c ? it.x - c.x1 : Infinity;
      if (c && gap < 3.5) { c.text += (gap > 0.8 ? " " : "") + it.str.trim(); c.x1 = Math.max(c.x1, it.x + it.w); }
      else cells.push({ text: it.str.trim(), x0: it.x, x1: it.x + it.w });
    }
    return { cells, y: l[0].y, page: l[0].page };
  });
}

/**
 * Agrupa as linhas em blocos visuais: linhas de uma mesma linha da tabela ficam a um passo de texto uma da outra;
 * entre uma linha da tabela e a seguinte há um respiro maior. Sem respiro (tudo no mesmo passo), cada bloco
 * acaba tendo várias linhas com números e volta a ser lido linha a linha.
 */
function blocksOf(lines: Line[]): { blocks: Line[][]; step: number } {
  const gaps: number[] = [];
  lines.forEach((l, i) => { const p = lines[i - 1]; if (p && p.page === l.page && p.y - l.y >= 3) gaps.push(p.y - l.y); });
  const step = gaps.length ? Math.min(...gaps) : 0;
  const blocks: Line[][] = [];
  lines.forEach((l, i) => {
    const p = lines[i - 1];
    if (p && p.page === l.page && step && p.y - l.y <= step * 1.3) blocks.at(-1)!.push(l);
    else blocks.push([l]);
  });
  return { blocks, step };
}

/** Coluna mais próxima pela sobreposição horizontal com o cabeçalho */
function colOf(c: Cell, head: Cell[]) {
  let best = 0, score = -Infinity;
  head.forEach((h, i) => {
    const overlap = Math.min(c.x1, h.x1) - Math.max(c.x0, h.x0);
    const s = overlap > 0 ? overlap : -Math.abs((c.x0 + c.x1) / 2 - (h.x0 + h.x1) / 2);
    if (s > score) { score = s; best = i; }
  });
  return best;
}

const isNum = (c: Cell) => NUMERIC.test(c.text) && /\d/.test(c.text);

/** Junta duas partes de uma célula quebrada; no cabeçalho, refaz palavra cortada ("Quantidad" + "e"). */
function joinCell(a: string, b: string, header: boolean) {
  if (!a) return b;
  const spaced = `${a} ${b}`, joined = `${a}${b}`;
  return header && !isHeaderCell(spaced) && isHeaderCell(joined) ? joined : spaced;
}

/** Cabeçalho quebrado em várias linhas (centralizado ou não): junta as partes de cada coluna pela posição. */
function headerOf(block: Line[]): Cell[] {
  const cols: Cell[] = [];
  const all = block.flatMap((l) => l.cells.map((c) => ({ ...c }))).sort((a, b) => a.x0 - b.x0);
  for (const c of all) {
    const hit = cols.find((h) => Math.min(c.x1, h.x1) - Math.max(c.x0, h.x0) > 0);
    if (hit) { hit.x0 = Math.min(hit.x0, c.x0); hit.x1 = Math.max(hit.x1, c.x1); }
    else cols.push({ text: "", x0: c.x0, x1: c.x1 });
  }
  cols.sort((a, b) => a.x0 - b.x0);
  for (const l of block) for (const c of l.cells) {
    const h = cols.find((x) => Math.min(c.x1, x.x1) - Math.max(c.x0, x.x0) > 0)!;
    h.text = joinCell(h.text, c.text, true);
  }
  return cols;
}

export function pdfSections(items: PdfItem[]): Section[] {
  const out: Section[] = [];
  let sheet = "";
  let head: Cell[] | null = null;
  let cur: Section | null = null;
  let prevKind: "head" | "row" | "other" = "other";
  let prevPage = 0;
  const all = linesOf(items);
  const isTitle = (k: number) => {
    const texts = all[k].cells.map((c) => c.text);
    // Título de seção ("Ações", "Renda Fixa"...). Só vale com um cabeçalho logo abaixo:
    // nome de produto quebrado em linhas ("HGLG11 - CSHG LOGÍSTICA / FUNDO DE INVESTIMENTO") não é título
    return texts.length <= 2 && SECTION.test(norm(texts.join(" "))) && all.slice(k + 1, k + 4).some((l) => isHeaderRow(l.cells.map((c) => c.text)));
  };
  const startTable = (h: Cell[]) => {
    // Cabeçalho repetido em nova página: continua a mesma tabela
    if (cur && head && h.map((x) => x.text).join("|") === head.map((x) => x.text).join("|")) { prevKind = "head"; return; }
    head = h; cur = { sheet, data: [head.map((x) => x.text)] }; out.push(cur); prevKind = "head";
  };
  const toRow = (lines: Line[]) => {
    const row: string[] = head!.map(() => "");
    for (const l of lines) for (const c of l.cells) { const i = colOf(c, head!); row[i] = row[i] ? `${row[i]} ${c.text}` : c.text; }
    return row;
  };
  const index = new Map(all.map((l, i) => [l, i]));
  // Número na coluna do produto não faz uma linha nova: é o ano quebrado do nome ("Tesouro IPCA+" / "2035")
  const productCol = () => Math.max(0, head ? head.findIndex((h) => /^(produto|nome|descri|titulo|ativo)/.test(norm(h.text))) : 0);
  const hasNumber = (cells: Cell[]) => cells.some((c) => isNum(c) && !(head && colOf(c, head) === productCol()));

  /** Leitura linha a linha (tabelas sem respiro entre as linhas). */
  const oneLine = (line: Line) => {
    const k = index.get(line)!, texts = line.cells.map((c) => c.text);
    const newPage = line.page !== prevPage; prevPage = line.page;
    if (isTitle(k)) { sheet = texts.join(" "); head = null; cur = null; prevKind = "other"; return; }
    if (isHeaderRow(texts)) { startTable(line.cells.map((c) => ({ ...c }))); return; }
    if (!head || !cur) return;
    const row = toRow([line]);
    // Texto sem número no alto de uma página nova (cabeçalho da página) não continua a linha da página anterior
    if (!hasNumber(line.cells) && prevKind !== "other" && !(newPage && prevKind === "row")) {
      // Texto quebrado em duas linhas: completa o cabeçalho ou a linha anterior
      const target = prevKind === "head" ? cur.data[0] : cur.data.at(-1)!;
      row.forEach((t, i) => { if (t) target[i] = joinCell(target[i] ?? "", t, prevKind === "head"); });
      if (prevKind === "head") head.forEach((h, i) => (h.text = target[i]));
      return;
    }
    if (!hasNumber(line.cells)) { prevKind = "other"; return; }
    cur.data.push(row); prevKind = "row";
  };

  const { blocks, step } = blocksOf(all);
  let lastY = Infinity, lastPage = 0;
  for (const block of blocks) {
    const gap = block[0].page === lastPage ? lastY - block[0].y : Infinity;
    lastY = block.at(-1)!.y; lastPage = block.at(-1)!.page;
    // Linha solta longe da tabela (rodapé "Página 1", data de geração): não completa a linha de cima
    if (block.length === 1 && step && gap > step * 2.5 && gap !== Infinity && !hasNumber(block[0].cells) && !isHeaderRow(block[0].cells.map((c) => c.text)) && !isTitle(index.get(block[0])!)) {
      prevKind = "other"; prevPage = block[0].page; continue;
    }
    const numeric = block.filter((l) => hasNumber(l.cells)).length;
    const headerAt = block.findIndex((l) => isHeaderRow(l.cells.map((c) => c.text)));
    const titleIn = block.some((l) => isTitle(index.get(l)!));
    // Bloco de várias linhas que forma uma só linha da tabela (célula quebrada em cima, embaixo ou centralizada)
    if (block.length > 1 && !titleIn && headerAt >= 0 && numeric === 0) { prevPage = block.at(-1)!.page; startTable(headerOf(block)); continue; }
    if (block.length > 1 && !titleIn && headerAt < 0 && numeric === 1 && head && cur) {
      prevPage = block.at(-1)!.page;
      (cur as Section).data.push(toRow(block)); prevKind = "row"; continue;
    }
    block.forEach(oneLine);
  }
  return out.filter((s) => s.data.length > 1);
}

/** Linhas de texto do PDF, na ordem de leitura (para a leitura linha a linha). */
export const pdfLines = (items: PdfItem[]) => linesOf(items).map((l) => l.cells.map((c) => c.text).join("  "));

/** Lê um arquivo PDF no navegador e devolve as seções com tabelas e as linhas de texto. */
export async function readPdf(file: Blob): Promise<{ sections: Section[]; lines: string[] }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  const items: PdfItem[] = [];
  for (let p = 1; p <= Math.min(doc.numPages, 60); p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    for (const it of tc.items) {
      if (!("str" in it)) continue;
      items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, page: p });
    }
  }
  await task.destroy();
  return { sections: pdfSections(items), lines: pdfLines(items) };
}
