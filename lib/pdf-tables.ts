/**
 * Reconstrói tabelas a partir do texto de um PDF (extrato da B3, notas e relatórios de corretoras).
 * Recebe os trechos de texto com posição (x, y) e devolve seções no mesmo formato das abas de uma
 * planilha, para usar o mesmo leitor (rowsToHoldings). Função pura: roda no navegador.
 */
import { isHeaderCell, isHeaderRow } from "./wallet";

export type PdfItem = { str: string; x: number; y: number; w: number; page: number };
/** Pequena forma colorida desenhada na página (ícone de seta de entrada/saída no extrato de movimentação da B3). */
export type PdfMark = { x: number; y: number; w: number; h: number; page: number; color: string };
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

// ───────────────────────── Extrato de movimentação da B3 (PDF) ─────────────────────────

const MONTHS_PT = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** "14 de dezembro de 2026" → "14/12/2026" */
function dateLine(text: string): string | null {
  const m = norm(text).match(/^(\d{1,2}) de ([a-z]+) de (\d{4})$/);
  const mi = m ? MONTHS_PT.indexOf(m[2]) : -1;
  return m && mi >= 0 ? `${m[1].padStart(2, "0")}/${String(mi + 1).padStart(2, "0")}/${m[3]}` : null;
}
/** Palavras do cabeçalho da tabela de movimentação, que no PDF vem quebrado em até três linhas */
const MOV_HEAD_WORD = /^(entrada\/?saida|entrada|saida|data|movimentacao|tipo de movimentacao|produto|instituicao|quantidade|preco|unitario|preco unitario|valor|valor da|operacao|valor da operacao)$/;
const isMovHead = (l: Line) => l.cells.length > 0 && l.cells.every((c) => MOV_HEAD_WORD.test(norm(c.text)));
/** Seta verde = entrada (crédito); laranja ou vermelha = saída (débito). Cinza, azul e preto não dizem nada. */
function markDir(color: string): "Credito" | "Debito" | "" {
  const m = color.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return "";
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16));
  if (g > r + 40 && g > b) return "Credito";
  if (r > g + 40 && r > b + 40) return "Debito";
  return "";
}

/**
 * Extrato de Movimentação da B3 em PDF: uma tabela por dia ("14 de dezembro de 2026"), com cabeçalho repetido,
 * células quebradas em várias linhas e, à esquerda de cada linha, uma seta colorida que diz se foi entrada ou saída.
 * Devolve uma seção no formato da planilha de movimentação da B3 (Entrada/Saída, Data, Movimentação, Produto...),
 * lida depois por tradesToHoldings. Sem o título "Movimentação" no cabeçalho, devolve null.
 */
export function pdfMovements(items: PdfItem[], marks: PdfMark[] = []): Section | null {
  const all = linesOf(items);
  if (!all.some((l) => isMovHead(l) && l.cells.some((c) => /^movimentacao$/.test(norm(c.text))) && l.cells.some((c) => norm(c.text) === "produto"))) return null;
  const OUT_HEAD = ["Entrada/Saída", "Data", "Movimentação", "Produto", "Instituição", "Quantidade", "Preço unitário", "Valor da Operação"];
  const data: string[][] = [OUT_HEAD];
  // Distância entre as linhas de uma mesma célula quebrada; entre uma linha da tabela e a seguinte, o respiro é maior
  const gaps: number[] = [];
  all.forEach((l, i) => { const p = all[i - 1]; if (p && p.page === l.page && p.y - l.y >= 2) gaps.push(p.y - l.y); });
  const step = gaps.length ? Math.min(...gaps) : 6;
  let date = "", head: Cell[] | null = null, keys: string[] = [];
  let headBlock: Line[] = [], row: Line[] = [];
  const flushHead = () => {
    if (!headBlock.length) return;
    head = headerOf(headBlock);
    keys = head.map((h) => { const t = norm(h.text); return /entrada|saida/.test(t) ? "dir" : /^data/.test(t) ? "date" : /movimenta/.test(t) ? "type" : /produto/.test(t) ? "product" : /instituic/.test(t) ? "broker" : /quantidade/.test(t) ? "qty" : /preco|unitario/.test(t) ? "price" : /valor|operacao/.test(t) ? "value" : ""; });
    headBlock = [];
  };
  const flushRow = () => {
    if (!row.length || !head) { row = []; return; }
    const cols: Record<string, string> = {};
    for (const l of row) for (const c of l.cells) {
      const k = keys[colOf(c, head)];
      if (k) cols[k] = cols[k] ? `${cols[k]} ${c.text}` : c.text;
    }
    const top = Math.max(...row.map((l) => l.y)), bottom = Math.min(...row.map((l) => l.y)), page = row[0].page;
    const productX = head[keys.indexOf("product")]?.x0 ?? Infinity;
    // A seta fica à esquerda da linha, entre a primeira e a última linha de texto dela
    const mark = marks.find((m) => m.page === page && m.x + m.w <= productX && m.y + m.h / 2 >= bottom - step && m.y + m.h / 2 <= top + step * 2 && markDir(m.color));
    const dir = cols.dir ?? (mark ? markDir(mark.color) : "");
    if (cols.product && cols.qty) data.push([dir, cols.date ?? date, (cols.type ?? "").replace(/\s*-\s*/g, " - ").replace(/\s*\/\s*/g, " / "), cols.product, cols.broker ?? "", cols.qty, cols.price ?? "", cols.value ?? ""]);
    row = [];
  };
  let prev: Line | null = null;
  for (const l of all) {
    const text = l.cells.map((c) => c.text).join(" ");
    const gap = prev && prev.page === l.page ? prev.y - l.y : Infinity;
    prev = l;
    const d = dateLine(text);
    if (d) { flushRow(); flushHead(); date = d; continue; }
    if (isMovHead(l)) { flushRow(); headBlock.push(l); continue; }
    flushHead();
    // Título repetido no alto da página, rodapé ("acesse investidor.b3.com.br", "1/3") e dados do investidor
    if (!head || /^extrato de movimenta|investidor\.b3|^\d+\s*\/\s*\d+$/.test(norm(text))) { flushRow(); continue; }
    if (row.length && (gap > step * 2.2 || l.page !== row[0].page)) flushRow();
    row.push(l);
  }
  flushRow();
  return data.length > 1 ? { sheet: "Movimentação", data } : null;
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
  const marks: PdfMark[] = [];
  for (let p = 1; p <= Math.min(doc.numPages, 60); p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    for (const it of tc.items) {
      if (!("str" in it)) continue;
      items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, page: p });
    }
    // Setas coloridas de entrada e saída (extrato de movimentação): só as cores, sem desenhar a página
    try { marks.push(...shapesOf(await page.getOperatorList(), pdfjs.OPS, p)); } catch { /* sem as setas, a leitura segue pelo tipo de movimentação */ }
  }
  await task.destroy();
  const mov = pdfMovements(items, marks);
  return { sections: mov ? [mov] : pdfSections(items), lines: pdfLines(items) };
}

type M6 = [number, number, number, number, number, number];
const mul = (m: M6, n: M6): M6 => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

/**
 * Formas pequenas preenchidas com cor da lista de operações do pdf.js (caixa de cada caminho na página).
 * Acompanha save/restore, transform e os XObjects de formulário, onde o extrato da B3 desenha a tabela.
 */
function shapesOf(ops: { fnArray: number[]; argsArray: unknown[][] }, OPS: Record<string, number>, page: number): PdfMark[] {
  const out: PdfMark[] = [];
  let ctm: M6 = [1, 0, 0, 1, 0, 0], fill = "#000000";
  const stack: Array<{ ctm: M6; fill: string }> = [];
  ops.fnArray.forEach((fn, i) => {
    const a = ops.argsArray[i] ?? [];
    if (fn === OPS.save) stack.push({ ctm, fill });
    else if (fn === OPS.restore) { const s = stack.pop(); if (s) ({ ctm, fill } = s); }
    else if (fn === OPS.transform) ctm = mul(ctm, a as M6);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push({ ctm, fill }); if (Array.isArray(a[0]) || ArrayBuffer.isView(a[0])) ctm = mul(ctm, Array.from(a[0] as ArrayLike<number>) as M6); }
    else if (fn === OPS.paintFormXObjectEnd) { const s = stack.pop(); if (s) ({ ctm, fill } = s); }
    else if (fn === OPS.setFillRGBColor && typeof a[0] === "string") fill = a[0];
    else if (fn === OPS.constructPath) {
      const mm = a.at(-1) as ArrayLike<number> | undefined;
      if (!mm || mm.length !== 4) return;
      const pts = [[mm[0], mm[1]], [mm[2], mm[3]], [mm[0], mm[3]], [mm[2], mm[1]]].map(([x, y]) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]]);
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
      if (w > 0.5 && h > 0.5 && w < 14 && h < 14 && markDir(fill)) out.push({ x, y, w, h, page, color: fill });
    }
  });
  return out;
}
