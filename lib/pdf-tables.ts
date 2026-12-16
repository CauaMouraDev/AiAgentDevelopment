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

/** Junta trechos da mesma linha (mesmo y) e separa em células pelos espaços entre eles. */
function linesOf(items: PdfItem[]): Cell[][] {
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
    return cells;
  });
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

export function pdfSections(items: PdfItem[]): Section[] {
  const out: Section[] = [];
  let sheet = "";
  let head: Cell[] | null = null;
  let cur: Section | null = null;
  let prevKind: "head" | "row" | "other" = "other";
  for (const line of linesOf(items)) {
    const texts = line.map((c) => c.text);
    // Título de seção ("Ações", "Renda Fixa"...): fecha a tabela anterior
    if (line.length <= 2 && SECTION.test(norm(texts.join(" ")))) { sheet = texts.join(" "); head = null; cur = null; prevKind = "other"; continue; }
    if (isHeaderRow(texts)) {
      // Cabeçalho repetido em nova página: continua a mesma tabela
      if (cur && head && texts.join("|") === head.map((h) => h.text).join("|")) { prevKind = "head"; continue; }
      head = line.map((c) => ({ ...c })); cur = { sheet, data: [head.map((h) => h.text)] }; out.push(cur); prevKind = "head"; continue;
    }
    if (!head || !cur) continue;
    const row: string[] = head.map(() => "");
    for (const c of line) { const i = colOf(c, head); row[i] = row[i] ? `${row[i]} ${c.text}` : c.text; }
    const hasNumber = line.some((c) => NUMERIC.test(c.text) && /\d/.test(c.text));
    if (!hasNumber && prevKind !== "other") {
      // Texto quebrado em duas linhas: completa o cabeçalho ou a linha anterior
      const target = prevKind === "head" ? cur.data[0] : cur.data.at(-1)!;
      row.forEach((t, i) => {
        if (!t) return;
        const spaced = target[i] ? `${target[i]} ${t}` : t, joined = `${target[i] ?? ""}${t}`;
        // Palavra cortada no meio pela quebra de linha ("Quantidad" + "e")
        target[i] = prevKind === "head" && !isHeaderCell(spaced) && isHeaderCell(joined) ? joined : spaced;
      });
      if (prevKind === "head") head.forEach((h, i) => (h.text = target[i]));
      continue;
    }
    if (!hasNumber) { prevKind = "other"; continue; }
    cur.data.push(row); prevKind = "row";
  }
  return out.filter((s) => s.data.length > 1);
}

/** Linhas de texto do PDF, na ordem de leitura (para a leitura linha a linha). */
export const pdfLines = (items: PdfItem[]) => linesOf(items).map((l) => l.map((c) => c.text).join("  "));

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
