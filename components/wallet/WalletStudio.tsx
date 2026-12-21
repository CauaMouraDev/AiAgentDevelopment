"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { scoreFii, scoreStock, type FiiData, type StockData } from "@/lib/fundamentals-score";
import { buildPortfolio, CLASSES, modelWeights, PROFILES, type ClassKey, type ProfileId } from "@/lib/portfolio";
import { loadProfile } from "@/lib/investorProfile";
import { supabaseBrowser } from "@/lib/supabase/client";
import {
  CSV_TEMPLATE, INDEXERS, KINDS, classOf, cryptoIdOf, fitReport, fitZone, isRF, isRV, kindLabel, missingInfo, mergeHoldings, kindSummary, parseCsv, rfEstimate, parseSentence, rowsToHoldings, textHoldings, tradesToHoldings, uid,
  type Holding, type Indexer, type Kind, type Quality, type TesouroLite, type Valued,
} from "@/lib/wallet";
import { AllocationRing } from "./AllocationRing";
import { useMoneyInput } from "@/components/useMoneyInput";
import { formatMoneyTyping } from "@/lib/money";
import { BrokerPicker } from "./BrokerPicker";
import { Criteria, FiiTable, StockTable } from "./FundamentalsTables";
import { MaturityPlan } from "./MaturityPlan";
import { Performance } from "./Performance";
import type { PerfResponse } from "@/app/api/carteira/desempenho/route";

type Quote = { price: number | null; kind: "acao" | "fii" | "etf" | "bdr" | null; fundType?: "FII" | "Fiagro" | "FI-Infra" | null; name?: string | null; source: string };
type Api = { stocks: Record<string, StockData>; fiis: Record<string, FiiData>; quotes: Record<string, Quote>; unknown: string[]; sources: Array<{ id: string; label: string; url: string; ok: boolean; restored?: boolean }>; asOf: string };

const LS_H = "mx-wallet-v1", LS_B = "mx-brokers-v1", LS_P = "mx-wallet-profile";
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const pc = (v: number, d = 1) => `${v.toFixed(d).replace(".", ",")}%`;
/** Campo em reais dentro da tabela da carteira: formata como moeda já na digitação. */
function BrlCell({ value, onChange, className, label, commit = "change" }: { value: number | null; onChange: (v: number | null) => void; className?: string; label?: string; commit?: "change" | "blur" }) {
  const money = useMoneyInput({ value, onChange, min: 0, step: 100, commit });
  return <input className={className} aria-label={label} {...money} />;
}
const num = (v: string) => { const n = Number(v.replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) && v.trim() ? n : null; };
const today = () => new Date().toISOString().slice(0, 10);
type Draft = { qty: string; avgPrice: string; buyDate: string; broker: string; issuer: string; invested: string; value: string; indexer: Indexer | ""; rate: string; maturity: string; incentivada: boolean };
const EMPTY_DRAFT: Draft = { qty: "", avgPrice: "", buyDate: "", broker: "", issuer: "", invested: "", value: "", indexer: "", rate: "", maturity: "", incentivada: false };
const EXAMPLE = "Tenho um LCI de 95% do CDI que vence em 30 dias, R$ 20 mil no Banco Inter\n100 PETR4, 50 ITUB4, 30 HGLG11\nTesouro IPCA+ 2035 com R$ 15 mil\nCDB de 110% do CDI, R$ 10 mil, vence em 15/12/2027";

export function WalletStudio({ cdi, ipca, cdiLive, tesouro, tesouroAsOf }: { cdi: number; ipca: number; cdiLive: boolean; tesouro: TesouroLite[]; tesouroAsOf: string | null }) {
  const [hs, setHs] = useState<Holding[]>([]);
  const [brokers, setBrokers] = useState<string[]>([]);
  const [profile, setProfile] = useState<ProfileId>("moderado");
  const [savedWeights, setSavedWeights] = useState<Record<ClassKey, number> | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [api, setApi] = useState<Api | null>(null);
  const [apiState, setApiState] = useState<"idle" | "loading" | "error">("idle");
  const [tab, setTab] = useState<"file" | "text" | "manual">("file");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [text, setText] = useState("");
  const [manualKind, setManualKind] = useState<Kind>("acao");
  const [manualName, setManualName] = useState("");
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [perf, setPerf] = useState<PerfResponse | null>(null);
  const [perfState, setPerfState] = useState<"idle" | "loading" | "error">("idle");
  const [perfTick, setPerfTick] = useState(0);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gUrl, setGUrl] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // Carrega do navegador e, se houver conta com perfil salvo, usa o perfil do estudo
  useEffect(() => {
    try {
      const h = JSON.parse(localStorage.getItem(LS_H) ?? "[]"); if (Array.isArray(h)) setHs(h);
      const b = JSON.parse(localStorage.getItem(LS_B) ?? "[]"); if (Array.isArray(b)) setBrokers(b);
      const p = localStorage.getItem(LS_P); if (p && PROFILES.some((x) => x.id === p)) setProfile(p as ProfileId);
    } catch {}
    setLoaded(true);
    const sb = supabaseBrowser();
    if (!sb) return;
    (async () => {
      const { data } = await sb.auth.getUser();
      if (!data.user) return;
      const saved = await loadProfile(sb, data.user.id);
      if (!saved) return;
      const b = buildPortfolio(saved.answers);
      setProfile(b.profile); setSavedWeights(b.weights);
    })().catch(() => {});
  }, []);
  useEffect(() => { if (loaded) try { localStorage.setItem(LS_H, JSON.stringify(hs)); } catch {} }, [hs, loaded]);
  useEffect(() => { if (loaded) try { localStorage.setItem(LS_B, JSON.stringify(brokers)); } catch {} }, [brokers, loaded]);
  useEffect(() => { if (loaded) try { localStorage.setItem(LS_P, profile); } catch {} }, [profile, loaded]);

  // Busca cotações e indicadores quando muda a lista de códigos
  const tickers = useMemo(() => [...new Set(hs.filter((h) => isRV(h.kind)).map((h) => h.name.toUpperCase()))].sort(), [hs]);
  const tKey = tickers.join(",");
  useEffect(() => {
    if (!tKey) { setApi(null); return; }
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setApiState("loading");
      try {
        const res = await fetch(`/api/carteira/ativos?t=${encodeURIComponent(tKey)}`, { signal: ctl.signal });
        if (!res.ok) throw new Error();
        setApi(await res.json()); setApiState("idle");
      } catch { if (!ctl.signal.aborted) setApiState("error"); }
    }, 500);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [tKey]);

  // Desempenho com dados de mercado: renova a cada 60 s com a aba visível
  const cryptoIds = useMemo(() => [...new Set(hs.filter((h) => h.kind === "cripto").map((h) => cryptoIdOf(h.name)).filter(Boolean) as string[])].sort(), [hs]);
  const pKey = `${tKey}|${cryptoIds.join(",")}`;
  useEffect(() => {
    if (pKey === "|") { setPerf(null); return; }
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const pull = async () => {
      if (document.visibilityState !== "visible") { timer = setTimeout(pull, 60_000); return; }
      setPerfState("loading");
      try {
        const res = await fetch(`/api/carteira/desempenho?rv=${encodeURIComponent(tKey)}&cr=${encodeURIComponent(cryptoIds.join(","))}`, { signal: ctl.signal, cache: "no-store" });
        if (!res.ok) throw new Error();
        setPerf(await res.json()); setPerfState("idle");
      } catch { if (!ctl.signal.aborted) setPerfState("error"); }
      if (!ctl.signal.aborted) timer = setTimeout(pull, 60_000);
    };
    timer = setTimeout(pull, 400);
    const onVis = () => { if (document.visibilityState === "visible") { clearTimeout(timer); pull(); } };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearTimeout(timer); ctl.abort(); document.removeEventListener("visibilitychange", onVis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pKey, perfTick]);

  const target = savedWeights ?? modelWeights(profile);

  // O tipo oficial da B3 corrige o palpite da planilha (ex.: SNAG11 é Fiagro, não ação; final 11 pode ser FII, ETF ou unit)
  useEffect(() => {
    if (!api) return;
    setHs((cur) => {
      let changed = false;
      const next = cur.map((h) => {
        const q = isRV(h.kind) ? api.quotes[h.name.toUpperCase()] : undefined;
        if (!q?.kind || q.kind === h.kind) return h;
        changed = true;
        return { ...h, kind: q.kind };
      });
      return changed ? next : cur;
    });
  }, [api]);
  const labelOf = (h: Holding) => api?.quotes[h.name.toUpperCase()]?.fundType ?? kindLabel(h.kind);

  // Valor e classe de cada posição (bolsa: quantidade × cotação do dia)
  const valued: Valued[] = useMemo(() => hs.flatMap((h) => {
    let kind = h.kind;
    let v = h.value ?? 0;
    if (isRV(h.kind)) {
      const q = api?.quotes[h.name.toUpperCase()];
      const live = perf?.assets[h.name.toUpperCase()]?.price;
      if (q?.kind) kind = q.kind;
      const price = live ?? q?.price;
      if (price && h.qty) v = price * h.qty;
    } else if (h.kind === "cripto" && h.qty) {
      const id = cryptoIdOf(h.name);
      const c = id ? perf?.crypto[id] : undefined;
      if (c) v = c.price * h.qty;
    }
    if (!v && h.invested) v = rfEstimate(h, perf?.macro.cdi ? perf.macro.cdi.v / 100 : cdi, perf?.macro.ipca ? perf.macro.ipca.v / 100 : ipca)?.gross ?? h.invested;
    const hh = { ...h, kind };
    return v > 0 ? [{ ...hh, cls: classOf(hh), v }] : [];
  }), [hs, api, perf, cdi, ipca]);
  const missing = hs.filter((h) => !valued.some((v) => v.id === h.id));

  const stockRows = api ? Object.values(api.stocks).filter((s) => tickers.includes(s.ticker)) : [];
  const fiiRows = api ? Object.values(api.fiis).filter((s) => tickers.includes(s.ticker)) : [];
  const quality = useMemo(() => {
    const q: Record<string, Quality> = {};
    for (const s of stockRows) q[s.ticker] = scoreStock(s).verdict;
    for (const f of fiiRows) q[f.ticker] = scoreFii(f, cdi).verdict;
    return q;
  }, [stockRows, fiiRows, cdi]);
  const report = useMemo(() => fitReport(valued, target, profile, cdi * 100, ipca * 100, quality), [valued, target, profile, cdi, ipca, quality]);
  const weightsByTicker = Object.fromEntries(valued.filter((h) => isRV(h.kind)).map((h) => [h.name.toUpperCase(), report ? (h.v / report.total) * 100 : 0]));

  const add = (list: Holding[], how: string) => {
    if (!list.length) { setMsg({ ok: false, text: `Não encontrei ativos ${how}. Confira o formato ou use o modelo.` }); return; }
    setHs((cur) => [...cur, ...list]);
    setMsg({ ok: true, text: `${list.length} ${list.length > 1 ? "ativos adicionados" : "ativo adicionado"} ${how}.` });
  };

  /** Arquivos (B3, corretoras): reimportar atualiza as posições em vez de duplicar. */
  const addFile = (list: Holding[], how: string) => {
    if (!list.length) { setMsg({ ok: false, text: `Não encontrei ativos ${how}. Confira o formato ou use o modelo.` }); return; }
    const { list: next, added, updated } = mergeHoldings(hs, list);
    setHs(next);
    const rf = list.filter((h) => isRF(h.kind) && h.kind !== "tesouro" && h.rate == null).length;
    const rv = list.filter((h) => isRV(h.kind)).length;
    const parts = [added && `${added} ${added > 1 ? "novos" : "novo"}`, updated && `${updated} ${updated > 1 ? "atualizados" : "atualizado"} (já estavam na carteira)`].filter(Boolean).join(" e ");
    const todo = [rf && `a taxa contratada de ${rf} ${rf > 1 ? "títulos" : "título"} de renda fixa`, rv && "o preço médio das ações e fundos, se quiser ver o lucro"].filter(Boolean).join(" e ");
    setMsg({ ok: true, text: `${list.length} ${list.length > 1 ? "ativos lidos" : "ativo lido"} ${how}: ${kindSummary(list)}. ${parts}.${todo ? ` O extrato não traz ${todo}: complete em “Detalhes” na tabela abaixo.` : ""}` });
  };

  const B3_SHEET = /^(acoes|renda fixa|tesouro direto|fundo de investimento)$/i;
  const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  /** Posição (abas Ações, Renda Fixa...) e, se não houver, extratos de negociação ou movimentação. */
  const fromSheets = (sheets: Array<{ sheet: string; data: unknown[][] }>) => {
    const pos = sheets.flatMap((s) => rowsToHoldings(s.data, s.sheet));
    if (pos.length) return { list: pos, how: "" };
    const trades = sheets.flatMap((s) => tradesToHoldings(s.data));
    // Extrato de movimentação ou negociação: só aparecem os ativos que tiveram alguma operação ou provento no período
    return { list: trades, how: trades.length ? " (montada pelas movimentações e proventos do período; ativos sem movimento nas datas do extrato não aparecem nele, e a carteira completa vem do extrato de Posição)" : "" };
  };
  async function readSheets(f: Blob, origin: string) {
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    const sheets = (await readXlsxFile(f)) as Array<{ sheet: string; data: unknown[][] }>;
    const b3 = sheets.some((s) => B3_SHEET.test(plain(s.sheet)) || /movimenta|negocia/i.test(plain(s.sheet)));
    const { list, how } = fromSheets(sheets);
    if (!list.length) { setMsg({ ok: false, text: noneMsg(sheets.map((s) => s.sheet)) }); return; }
    addFile(list, `${b3 ? "do extrato da B3" : "da planilha"}${origin}${how}`);
  }
  const noneMsg = (names: string[]) =>
    `Não encontrei posições nesse arquivo${names.length ? ` (abas lidas: ${names.slice(0, 6).join(", ")})` : ""}. Na Área do Investidor da B3, use Extratos > Posição (ou Negociação/Movimentação) e baixe em Excel. Se preferir, escreva os ativos na aba “Escrever”.`;
  async function readFile(f: File) {
    setMsg(null);
    try {
      if (/\.(xlsx|xlsm)$/i.test(f.name)) await readSheets(f, "");
      else if (/\.pdf$/i.test(f.name)) {
        setBusy(true);
        const { readPdf } = await import("@/lib/pdf-tables");
        const { sections, lines } = await readPdf(f);
        if (!lines.length) { setMsg({ ok: false, text: "Esse PDF não tem texto (parece uma imagem escaneada). Baixe o extrato em Excel (.xlsx) na Área do Investidor da B3." }); return; }
        const b3 = sections.some((s) => B3_SHEET.test(plain(s.sheet))) || lines.some((l) => /\bB3\b|[ÁA]rea do Investidor/i.test(l));
        let { list, how } = fromSheets(sections);
        if (!list.length) { list = textHoldings(lines); how = list.length ? " (lido linha a linha; confira as quantidades)" : ""; }
        if (!list.length) { setMsg({ ok: false, text: noneMsg([]) }); return; }
        addFile(list, `${b3 ? "do PDF da B3" : "do PDF"}${how}`);
      } else if (/\.(csv|txt|tsv)$/i.test(f.name)) {
        const rows = parseCsv(await f.text());
        const { list, how } = fromSheets([{ sheet: "", data: rows }]);
        addFile(list, `do arquivo${how}`);
      } else setMsg({ ok: false, text: "Use um arquivo .xlsx (Excel), .pdf ou .csv." });
    } catch { setMsg({ ok: false, text: "Não consegui ler esse arquivo. Tente exportar de novo ou use o modelo CSV." }); }
    finally { setBusy(false); }
  }
  async function readGoogle() {
    setMsg(null); setBusy(true);
    try {
      const r = await fetch(`/api/carteira/planilha?u=${encodeURIComponent(gUrl.trim())}`);
      if (!r.ok) { const j = await r.json().catch(() => null); setMsg({ ok: false, text: j?.error ?? "Não consegui abrir a planilha." }); return; }
      await readSheets(await r.blob(), " do Google Sheets");
      setGUrl("");
    } catch { setMsg({ ok: false, text: "Não consegui ler a planilha. Tente de novo ou baixe como .xlsx (Arquivo > Fazer download)." }); }
    finally { setBusy(false); }
  }
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) readFile(f); };
  const patch = (id: string, p: Partial<Holding>) => setHs((cur) => cur.map((h) => (h.id === id ? { ...h, ...p } : h)));
  const template = () => {
    const url = URL.createObjectURL(new Blob(["﻿" + CSV_TEMPLATE], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "modelo-carteira-monixing.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const rfItems = valued.filter((h) => isRF(h.kind));
  const score = report ? Math.round(report.score) : null;

  return (
    <div className="ws">
      {/* 1. Entrada */}
      <section className="ws-card ws-in" aria-labelledby="ws-in-t">
        <header className="ws-head">
          <span className="ws-step">01</span>
          <div><h3 id="ws-in-t">Anexe ou descreva sua carteira</h3>
            <p className="dim">O arquivo é lido aqui no seu navegador e a carteira fica salva só neste aparelho. Para buscar cotações e indicadores, enviamos apenas os códigos dos ativos (ex.: PETR4).</p></div>
        </header>
        <div className="ws-tabs" role="tablist" aria-label="Como adicionar">
          {([["file", "Anexar arquivo"], ["text", "Escrever"], ["manual", "Adicionar um a um"]] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" id={`ws-tab-${k}`} aria-selected={tab === k} aria-controls={`ws-p-${k}`} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
        {tab === "file" && (
          <div id="ws-p-file" role="tabpanel" aria-labelledby="ws-tab-file">
            <div className={`ws-drop${drag ? " is-drag" : ""}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
              <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden><path d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
              <p><b>Arraste o arquivo aqui</b> ou</p>
              <button type="button" className="btn" onClick={() => fileRef.current?.click()}>Escolher arquivo</button>
              <input ref={fileRef} type="file" accept=".xlsx,.xlsm,.pdf,.csv,.tsv,.txt" className="sr-only" aria-label="Arquivo da carteira" onChange={(e) => { const f = e.target.files?.[0]; if (f) readFile(f); e.target.value = ""; }} />
              <small className="dim">Aceita o extrato de posição da <b>Área do Investidor da B3</b> em Excel (.xlsx) ou PDF, planilhas da sua corretora e CSV.{busy && <span role="status"> Lendo o arquivo...</span>} <button type="button" className="ws-link" onClick={template}>Baixar modelo CSV</button></small>
            </div>
            <form className="ws-gs" onSubmit={(e) => { e.preventDefault(); if (gUrl.trim()) readGoogle(); }}>
              <label htmlFor="ws-gs-url">Ou cole o link de uma planilha do Google Sheets</label>
              <div className="ws-row">
                <input id="ws-gs-url" type="url" inputMode="url" value={gUrl} onChange={(e) => setGUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/..." />
                <button type="submit" className="btn" disabled={!gUrl.trim() || busy}>Importar planilha</button>
              </div>
              <small className="dim">A planilha precisa estar em “Compartilhar &gt; Qualquer pessoa com o link: leitor”. Ela passa pelo nosso servidor só para ser repassada ao seu navegador, sem ser salva; depois de importar, você pode voltar o compartilhamento para restrito. Funciona com o extrato da B3 aberto no Google Sheets e com planilhas no formato do modelo CSV.</small>
            </form>
            <details className="ws-howto">
              <summary>Como baixar o extrato na B3</summary>
              <ol>
                <li>Entre na Área do Investidor da B3 (investidor.b3.com.br) com sua conta gov.br ou login da B3.</li>
                <li>No menu, abra <b>Extratos</b> e escolha <b>Posição</b> (os nomes podem mudar um pouco quando a B3 atualiza o site).</li>
                <li>Escolha a data mais recente e clique em <b>Baixar</b>, em Excel (.xlsx) ou PDF. O Excel é mais preciso; o PDF é lido pela posição do texto nas tabelas.</li>
                <li>Arraste o arquivo para cá. Ele é lido só neste navegador: nome, CPF e valores não saem do seu aparelho.</li>
              </ol>
              <p className="dim">O extrato reúne ações, FIIs, ETFs, BDRs, Tesouro Direto e a renda fixa registrada na B3, de todas as corretoras. Não inclui poupança, cripto nem fundos que não são negociados em bolsa. Os empréstimos de ações são ignorados para não contar o mesmo papel duas vezes. Importar de novo atualiza as posições em vez de duplicar.</p>
            </details>
          </div>
        )}
        {tab === "text" && (
          <div id="ws-p-text" role="tabpanel" aria-labelledby="ws-tab-text" className="ws-text">
            <label htmlFor="ws-sentence" className="sr-only">Descreva seus investimentos</label>
            <textarea id="ws-sentence" rows={5} value={text} placeholder={EXAMPLE} onChange={(e) => setText(e.target.value)} />
            <div className="ws-row">
              <button type="button" className="btn btn-primary" onClick={() => { add(parseSentence(text), "pela frase"); setText(""); }} disabled={!text.trim()}>Adicionar</button>
              <button type="button" className="ws-link" onClick={() => setText(EXAMPLE)}>Usar exemplo</button>
              <small className="dim">Uma linha por investimento. Entende “% do CDI”, “IPCA + 6%”, “prefixado de 13%”, “vence em 30 dias”, “R$ 20 mil” e quantidades como “100 PETR4”.</small>
            </div>
          </div>
        )}
        {tab === "manual" && (() => {
          const rv = isRV(manualKind), cr = manualKind === "cripto", rf = isRF(manualKind), pp = manualKind === "poupanca";
          const d = draft, setD = (p: Partial<Draft>) => setDraft((x) => ({ ...x, ...p }));
          const valid = !!manualName.trim() && (rv || cr ? !!num(d.qty) : rf ? !!(num(d.invested) || num(d.value)) : !!num(d.value));
          return (
            <form id="ws-p-manual" role="tabpanel" aria-labelledby="ws-tab-manual" className="ws-manual ws-manual-x" onSubmit={(e) => {
              e.preventDefault();
              const name = manualName.trim();
              if (!valid) return;
              const h: Holding = {
                id: uid(), kind: manualKind, name: rv || cr ? name.toUpperCase() : name,
                qty: rv || cr ? num(d.qty) : null, avgPrice: rv || cr ? num(d.avgPrice) : null,
                buyDate: d.buyDate || null, broker: d.broker.trim() || null,
                invested: rf || !(rv || cr) ? num(d.invested) : null,
                value: rf || !(rv || cr) ? num(d.value) : null,
                issuer: rf ? d.issuer.trim() || null : null,
                indexer: rf && !pp ? (d.indexer || (manualKind === "tesouro" && /selic/i.test(name) ? "selic" : null)) : null,
                rate: rf && !pp && d.indexer !== "selic" ? num(d.rate) : null,
                maturity: rf && !pp ? d.maturity || null : null,
                incentivada: manualKind === "debenture" ? d.incentivada : undefined,
              };
              add([h], "à carteira");
              setManualName(""); setDraft(EMPTY_DRAFT);
            }}>
              <fieldset className="wm-row">
                <legend className="sr-only">Ativo</legend>
                <label><span>Tipo</span>
                  <select value={manualKind} onChange={(e) => setManualKind(e.target.value as Kind)}>
                    {KINDS.map((k) => <option key={k.k} value={k.k}>{k.label}</option>)}
                  </select></label>
                <label><span>{rv ? "Código de negociação" : cr ? "Símbolo (ex.: BTC)" : "Nome do produto"}</span>
                  <input required value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder={rv ? "PETR4" : cr ? "BTC" : manualKind === "tesouro" ? "Tesouro IPCA+ 2035" : "CDB Banco X"} /></label>
              </fieldset>
              {(rv || cr) && (
                <fieldset className="wm-row">
                  <legend>Posição</legend>
                  <label><span>Quantidade *</span><input inputMode="decimal" value={d.qty} onChange={(e) => setD({ qty: e.target.value })} placeholder={cr ? "0,015" : "100"} /></label>
                  <label><span>Preço médio de compra (R$)</span><input inputMode="decimal" value={d.avgPrice} onChange={(e) => setD({ avgPrice: formatMoneyTyping(e.target.value, 2) })} placeholder={cr ? "350.000,00" : "32,50"} /></label>
                  <label><span>Data da primeira compra</span><input type="date" max={today()} value={d.buyDate} onChange={(e) => setD({ buyDate: e.target.value })} /></label>
                  <label><span>Corretora</span><input value={d.broker} onChange={(e) => setD({ broker: e.target.value })} placeholder="opcional" /></label>
                </fieldset>
              )}
              {rf && (
                <fieldset className="wm-row">
                  <legend>Aplicação</legend>
                  {!pp && <label><span>Emissor</span><input value={d.issuer} onChange={(e) => setD({ issuer: e.target.value })} placeholder={manualKind === "tesouro" ? "Tesouro Nacional" : "Banco X"} /></label>}
                  <label><span>Valor aplicado (R$) *</span><input inputMode="decimal" value={d.invested} onChange={(e) => setD({ invested: formatMoneyTyping(e.target.value, 2) })} placeholder="10.000,00" /></label>
                  <label><span>Data da aplicação</span><input type="date" max={today()} value={d.buyDate} onChange={(e) => setD({ buyDate: e.target.value })} /></label>
                  <label><span>Valor atual no extrato (R$)</span><input inputMode="decimal" value={d.value} onChange={(e) => setD({ value: formatMoneyTyping(e.target.value, 2) })} placeholder="opcional" /></label>
                </fieldset>
              )}
              {rf && !pp && (
                <fieldset className="wm-row">
                  <legend>Remuneração</legend>
                  <label><span>Indexador</span>
                    <select value={d.indexer} onChange={(e) => setD({ indexer: e.target.value as Indexer | "" })}>
                      <option value="">escolha</option>{INDEXERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select></label>
                  {d.indexer !== "selic" && <label><span>{d.indexer === "cdi" ? "% do CDI" : d.indexer === "pre" ? "Taxa (% a.a.)" : "Taxa adicional (% a.a.)"}</span><input inputMode="decimal" value={d.rate} onChange={(e) => setD({ rate: e.target.value })} placeholder={d.indexer === "cdi" ? "110" : "6,2"} /></label>}
                  <label><span>Vencimento</span><input type="date" value={d.maturity} onChange={(e) => setD({ maturity: e.target.value })} /></label>
                  {manualKind === "debenture" && <label className="wm-check"><input type="checkbox" checked={d.incentivada} onChange={(e) => setD({ incentivada: e.target.checked })} /><span>Incentivada (isenta de IR)</span></label>}
                </fieldset>
              )}
              {!rv && !cr && !rf && (
                <fieldset className="wm-row">
                  <legend>Posição</legend>
                  <label><span>Valor atual (R$) *</span><input inputMode="decimal" value={d.value} onChange={(e) => setD({ value: formatMoneyTyping(e.target.value, 2) })} placeholder="5.000,00" /></label>
                  <label><span>Valor aplicado (R$)</span><input inputMode="decimal" value={d.invested} onChange={(e) => setD({ invested: formatMoneyTyping(e.target.value, 2) })} placeholder="opcional" /></label>
                  <label><span>Data da aplicação</span><input type="date" max={today()} value={d.buyDate} onChange={(e) => setD({ buyDate: e.target.value })} /></label>
                </fieldset>
              )}
              <div className="wm-foot">
                <p className="dim">{rv || cr ? "Com preço médio e data, calculamos o seu resultado com a cotação de mercado." : rf ? "Com valor aplicado, data e taxa, estimamos o valor de hoje e o IR com o CDI e o IPCA oficiais." : "Informe o valor para entrar no cálculo da carteira."} * obrigatório</p>
                <button type="submit" className="btn btn-primary" disabled={!valid}>Adicionar à carteira</button>
              </div>
            </form>
          );
        })()}
        {msg && <p className={`ws-msg ${msg.ok ? "ok" : "err"}`} role="status">{msg.text}</p>}
      </section>

      {/* 2. Ativos */}
      {hs.length > 0 && (
        <section className="ws-card" aria-labelledby="ws-h-t">
          <header className="ws-head">
            <span className="ws-step">02</span>
            <div><h3 id="ws-h-t">Seus ativos ({hs.length})</h3>
              <p className="dim">Ações, FIIs, ETFs e BDRs são avaliados pela cotação do dia × quantidade. Na renda fixa, informe valor, taxa e vencimento.</p></div>
            <button type="button" className="ws-link ws-clear" onClick={() => { if (confirm("Remover todos os ativos desta carteira?")) setHs([]); }}>Limpar carteira</button>
          </header>
          <div className="ws-table-wrap" role="region" aria-label="Tabela de ativos" tabIndex={0}>
            <table className="ws-table">
              <thead><tr><th scope="col">Ativo</th><th scope="col">Tipo</th><th scope="col">Qtd. / valor</th><th scope="col">Taxa</th><th scope="col">Vencimento</th><th scope="col">Valor hoje</th><th scope="col"><span className="sr-only">Remover</span></th></tr></thead>
              <tbody>
                {hs.map((h) => {
                  const val = valued.find((v) => v.id === h.id);
                  const q = api?.quotes[h.name.toUpperCase()];
                  return [
                    <tr key={h.id} className={val ? "" : "is-missing"}>
                      <th scope="row">
                        <input className="ws-i ws-i-name" aria-label="Nome ou código" value={h.name} onChange={(e) => patch(h.id, { name: isRV(h.kind) ? e.target.value.toUpperCase() : e.target.value })} />
                        {q?.name && <small className="dim">{q.name}</small>}
                        {isRV(h.kind) && api && !q && apiState !== "loading" && <small className="down">código não encontrado</small>}
                        {missingInfo(h).length > 0 && <small className="ws-miss">faltam: {missingInfo(h).join(", ")}</small>}
                        <button type="button" className="ws-link ws-more" aria-expanded={openRow === h.id} onClick={() => setOpenRow(openRow === h.id ? null : h.id)}>{openRow === h.id ? "Fechar detalhes" : "Detalhes"}</button>
                      </th>
                      <td><select className="ws-i" aria-label={`Tipo de ${h.name}`} value={val?.kind ?? h.kind} onChange={(e) => patch(h.id, { kind: e.target.value as Kind })}>
                        {KINDS.map((k) => <option key={k.k} value={k.k}>{k.label}</option>)}</select></td>
                      <td>{isRV(h.kind) || h.kind === "cripto"
                        ? <input className="ws-i ws-i-num" inputMode="decimal" aria-label={`Quantidade de ${h.name}`} value={h.qty ?? ""} onChange={(e) => patch(h.id, { qty: Number(e.target.value.replace(/\./g, "").replace(",", ".")) || 0 })} />
                        : <span className="ws-money">R$<BrlCell className="ws-i ws-i-num" label={`Valor de ${h.name}`} value={h.value ?? null} onChange={(v) => patch(h.id, { value: v ?? 0 })} /></span>}</td>
                      <td>{isRF(h.kind) && h.kind !== "poupanca" ? (
                        <span className="ws-rate">
                          <select className="ws-i" aria-label={`Indexador de ${h.name}`} value={h.indexer ?? ""} onChange={(e) => patch(h.id, { indexer: (e.target.value || null) as Indexer | null })}>
                            <option value="">indexador</option>{INDEXERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                          </select>
                          {h.indexer !== "selic" && <input className="ws-i ws-i-rate" inputMode="decimal" aria-label={`Taxa de ${h.name}`} placeholder="taxa" value={h.rate ?? ""} onChange={(e) => patch(h.id, { rate: Number(e.target.value.replace(",", ".")) || null })} />}
                        </span>) : <span className="dim">—</span>}</td>
                      <td>{isRF(h.kind) && h.kind !== "poupanca" ? <input type="date" className="ws-i" aria-label={`Vencimento de ${h.name}`} value={h.maturity ?? ""} onChange={(e) => patch(h.id, { maturity: e.target.value || null })} /> : <span className="dim">—</span>}</td>
                      <td className="ws-num">{val ? brl(val.v) : <span className="dim">{isRV(h.kind) ? (apiState === "loading" ? "buscando..." : "sem cotação") : "informe o valor"}</span>}</td>
                      <td><button type="button" className="ws-del" aria-label={`Remover ${h.name}`} onClick={() => setHs((c) => c.filter((x) => x.id !== h.id))}>×</button></td>
                    </tr>,
                    openRow === h.id && (
                      <tr key={`${h.id}-d`} className="ws-detail">
                        <td colSpan={7}>
                          <div className="ws-detail-grid">
                            {(isRV(h.kind) || h.kind === "cripto") && <>
                              <label><span>Preço médio (R$)</span><BrlCell className="ws-i" commit="blur" value={h.avgPrice ?? null} onChange={(v) => patch(h.id, { avgPrice: v })} /></label>
                              <label><span>Data da primeira compra</span><input className="ws-i" type="date" max={today()} value={h.buyDate ?? ""} onChange={(e) => patch(h.id, { buyDate: e.target.value || null })} /></label>
                            </>}
                            {!isRV(h.kind) && h.kind !== "cripto" && <>
                              <label><span>Valor aplicado (R$)</span><BrlCell className="ws-i" commit="blur" value={h.invested ?? null} onChange={(v) => patch(h.id, { invested: v })} /></label>
                              <label><span>Data da aplicação</span><input className="ws-i" type="date" max={today()} value={h.buyDate ?? ""} onChange={(e) => patch(h.id, { buyDate: e.target.value || null })} /></label>
                            </>}
                            {isRF(h.kind) && h.kind !== "poupanca" && <label><span>Emissor</span><input className="ws-i" defaultValue={h.issuer ?? ""} onBlur={(e) => patch(h.id, { issuer: e.target.value.trim() || null })} /></label>}
                            <label><span>Corretora ou banco</span><input className="ws-i" defaultValue={h.broker ?? ""} onBlur={(e) => patch(h.id, { broker: e.target.value.trim() || null })} /></label>
                            {h.kind === "debenture" && <label className="wm-check"><input type="checkbox" checked={!!h.incentivada} onChange={(e) => patch(h.id, { incentivada: e.target.checked })} /><span>Incentivada (isenta de IR)</span></label>}
                          </div>
                        </td>
                      </tr>
                    ),
                  ];
                })}
              </tbody>
            </table>
          </div>
          {missing.length > 0 && <p className="dim ws-note">{missing.length} ativo{missing.length > 1 ? "s" : ""} ainda sem valor ficam fora do cálculo.</p>}
        </section>
      )}

      {/* 2b. Desempenho */}
      {(tickers.length > 0 || hs.some((h) => h.kind === "cripto" || isRF(h.kind))) && (
        <section className="ws-card" aria-labelledby="ws-pf-t">
          <header className="ws-head">
            <span className="ws-step">03</span>
            <div><h3 id="ws-pf-t">Desempenho dos ativos</h3>
              <p className="dim">Como cada ativo está se comportando, com preços da B3, da CoinGecko e taxas do Banco Central, e o seu resultado pelo preço médio ou valor aplicado.</p></div>
          </header>
          <Performance holdings={hs} labelOf={labelOf} perf={perf} state={perfState} cdi={cdi} ipca={ipca} onRefresh={() => setPerfTick((n) => n + 1)} />
        </section>
      )}

      {/* 3. Perfil e instituições */}
      <section className="ws-card ws-cfg" aria-labelledby="ws-cfg-t">
        <header className="ws-head">
          <span className="ws-step">{hs.length ? "04" : "02"}</span>
          <div><h3 id="ws-cfg-t">Seu perfil e onde você investe</h3>
            <p className="dim">{savedWeights ? "Usando a carteira-modelo do perfil salvo na sua conta." : "Faça o estudo de perfil acima para uma carteira-modelo personalizada, ou escolha um perfil."}</p></div>
        </header>
        <div className="ws-cfg-grid">
          <label className="ws-field"><span>Perfil de investidor</span>
            <select value={profile} onChange={(e) => { setProfile(e.target.value as ProfileId); setSavedWeights(null); }}>
              {PROFILES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select></label>
          <div className="ws-field"><span id="ws-br-l">Bancos e corretoras que você usa</span><BrokerPicker value={brokers} onChange={setBrokers} /></div>
        </div>
      </section>

      {/* 4. Raio-X */}
      {report && (
        <section className="ws-card ws-x" aria-labelledby="ws-x-t">
          <header className="ws-head">
            <span className="ws-step">{hs.length ? "05" : "03"}</span>
            <div><h3 id="ws-x-t">Raio-X da alocação</h3><p className="dim">Comparado com a carteira-modelo do perfil {PROFILES.find((p) => p.id === profile)?.label.toLowerCase()}.</p></div>
          </header>
          <div className="ws-x-grid">
            <AllocationRing items={valued} target={target} />
            <div className="ws-fyp">
              <div className="ws-fyp-top">
                <span className="ws-fyp-k">Índice <abbr title="Fix your pocket">FYP</abbr> de aderência</span>
                <strong className={`ws-fyp-n ${score! >= 85 ? "is-a" : score! >= 70 ? "is-b" : score! >= 50 ? "is-c" : "is-d"}`}>{score}</strong>
                <span className="ws-fyp-z">{fitZone(report.score)}</span>
              </div>
              <ul className="ws-comps">
                {report.comps.map((c) => (
                  <li key={c.id}>
                    <span className="ws-c-l">{c.label}<small>peso {c.weight}</small></span>
                    <span className="ws-c-bar" aria-hidden><i style={{ width: `${c.score}%` }} className={c.score >= 75 ? "g" : c.score >= 50 ? "m" : "b"} /></span>
                    <span className="ws-c-v">{Math.round(c.score)}</span>
                    <small className="ws-c-d">{c.detail}</small>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="ws-bands" role="table" aria-label="Classes: atual, alvo e banda de rebalanceamento">
            <div role="row" className="ws-b-h"><span role="columnheader">Classe</span><span role="columnheader">Atual × alvo</span><span role="columnheader">Desvio</span><span role="columnheader">Ajuste</span></div>
            {report.rows.filter((r) => r.actual > 0 || r.target > 0).map((r) => (
              <div role="row" key={r.key} className={r.out ? "is-out" : ""}>
                <span role="cell" className="ws-b-l"><i style={{ background: r.color }} />{r.label}</span>
                <span role="cell" className="ws-b-viz" aria-label={`Atual ${pc(r.actual)}, alvo ${pc(r.target)}`}>
                  <span className="ws-b-track"><span className="ws-b-band" style={{ left: `${Math.max(0, r.target - r.band)}%`, width: `${Math.min(100, r.target + r.band) - Math.max(0, r.target - r.band)}%` }} />
                    <i className="ws-b-act" style={{ width: `${Math.min(100, r.actual)}%`, background: r.color }} /><b className="ws-b-tg" style={{ left: `${r.target}%` }} /></span>
                  <small>{pc(r.actual)} × {pc(r.target, 0)}</small>
                </span>
                <span role="cell" className={`ws-b-d ${r.out ? (r.diff > 0 ? "up" : "down") : ""}`}>{r.diff > 0 ? "+" : ""}{r.diff.toFixed(1).replace(".", ",")} p.p.{r.out && <small>fora da banda</small>}</span>
                <span role="cell" className="ws-b-a">{Math.abs(r.amount) < report.total * 0.005 ? <span className="dim">ok</span> : r.amount > 0 ? <span className="up">+ {brl(r.amount)}</span> : <span className="down">− {brl(-r.amount)}</span>}</span>
              </div>
            ))}
          </div>

          <div className="ws-advice">
            <h4>Como rebalancear</h4>
            <ul>
              {report.rows.filter((r) => r.out).length === 0 ? <li>Todas as classes estão dentro da banda de tolerância (5 p.p. ou 25% do alvo): não há necessidade de rebalancear agora.</li> : <>
                <li><b>Prefira os novos aportes:</b> direcione o dinheiro novo para {report.rows.filter((r) => r.out && r.diff < 0).map((r) => r.label.toLowerCase()).join(", ") || "as classes abaixo do alvo"}. Assim você ajusta sem vender e sem pagar IR.</li>
                {report.rows.some((r) => r.out && r.diff > 0 && r.key === "acoes") && <li><b>Se precisar vender ações:</b> vendas de até R$ 20 mil por mês no mercado à vista são isentas de IR sobre o ganho (exceto day trade). Distribua as vendas entre os meses.</li>}
                {report.rows.some((r) => r.out && r.diff > 0 && r.key === "fiis") && <li><b>FIIs:</b> o ganho na venda de cotas paga 20% de IR (sem isenção por valor); os rendimentos mensais seguem isentos.</li>}
                <li>Rebalanceie só as classes marcadas como “fora da banda”: mexer em desvios pequenos gera custo e imposto sem ganho de risco.</li>
              </>}
              {report.overFgc > 0 && <li className="down"><b>FGC:</b> {report.fgc.filter((x) => x.over > 0).map((x) => `${x.issuer} (${brl(x.total)})`).join(", ")} passa{report.fgc.filter((x) => x.over > 0).length > 1 ? "m" : ""} do limite de R$ 250 mil por instituição. Divida entre emissores diferentes. Lembre também do teto global de R$ 1 milhão a cada 4 anos.</li>}
              {report.noIssuer > 250_000 && <li><b>FGC:</b> {brl(report.noIssuer)} em CDB, LCI, LCA ou LC sem banco emissor informado. Informe o emissor em “Detalhes” para conferir o limite de R$ 250 mil por instituição.</li>}
              {report.maxPos > 15 && <li><b>Concentração:</b> uma única posição de risco passa de 15% do patrimônio. O risco de um evento específico daquela empresa ou fundo pesa demais.</li>}
            </ul>
            <details className="ws-method">
              <summary>Como o Índice FYP de aderência é calculado</summary>
              <ol>
                <li><b>Alocação (35%):</b> desvio total da carteira-modelo (metade da soma dos desvios por classe) e regra de bandas 5/25: uma classe está fora quando se afasta do alvo mais de 5 p.p. ou de 25% do próprio alvo.</li>
                <li><b>Risco (20%):</b> volatilidade estimada da carteira (premissas por classe e correlação de 0,3 entre ativos de risco) contra a do perfil, na escala logarítmica.</li>
                <li><b>Concentração (15%):</b> maior posição de risco (até 10% do patrimônio é ideal) e número efetivo de ativos, 1 ÷ índice Herfindahl-Hirschman (10 ou mais é diversificado).</li>
                <li><b>Crédito (10%):</b> valores acima da garantia do FGC por instituição e fatia em crédito privado sem FGC (debêntures, CRI, CRA) acima do limite do perfil.</li>
                <li><b>Qualidade (20%):</b> leitura fundamentalista das ações e FIIs (abaixo), ponderada pelo valor de cada um.</li>
              </ol>
              <p className="dim">Premissas de volatilidade: liquidez {report.assumptions.pos.vol}%, renda fixa {report.assumptions.rf.vol}%, ações {report.assumptions.acoes.vol}%, FIIs {report.assumptions.fiis.vol}%, internacional {report.assumptions.intl.vol}%, cripto {report.assumptions.cripto.vol}% ao ano. Educativo, não é recomendação.</p>
            </details>
          </div>
        </section>
      )}

      {/* 5. Fundamentos */}
      {tickers.length > 0 && (
        <section className="ws-card" aria-labelledby="ws-f-t">
          <header className="ws-head">
            <span className="ws-step">{hs.length ? "06" : "04"}</span>
            <div><h3 id="ws-f-t">Ações e FIIs: indicadores fundamentalistas</h3>
              <p className="dim">Valuation, rentabilidade, endividamento, balanço e governança de cada ativo. Passe o mouse no cabeçalho para ver o critério.</p></div>
          </header>
          <p className="ft-legend" aria-hidden><span className="is-good"><i />bom</span><span className="is-mid"><i />neutro</span><span className="is-bad"><i />ruim</span><span className="is-na"><i />não se aplica</span></p>
          {apiState === "loading" && !api && <p className="dim" role="status">Buscando indicadores...</p>}
          {apiState === "error" && <p className="down" role="status">Não foi possível buscar os indicadores agora. Tente de novo em alguns minutos.</p>}
          {stockRows.length > 0 && <><h4 className="ws-sub">Ações</h4><StockTable rows={stockRows} weights={weightsByTicker} /><Criteria kind="acoes" cdi={cdi} /></>}
          {fiiRows.length > 0 && <><h4 className="ws-sub">Fundos imobiliários</h4><FiiTable rows={fiiRows} weights={weightsByTicker} cdi={cdi} /><Criteria kind="fiis" cdi={cdi} /></>}
          {api && api.unknown.length > 0 && <p className="dim ws-note">Sem indicadores fundamentalistas (ETF, BDR ou código não encontrado): {api.unknown.join(", ")}.</p>}
          {api && (
            <p className="ws-src dim">Fontes: {api.sources.map((s, i) => <span key={s.id}>{i ? " · " : ""}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>{!s.ok ? " (fora do ar)" : s.restored ? " (último dado salvo)" : ""}</span>)}. Educativo, não é recomendação de compra ou venda.</p>
          )}
        </section>
      )}

      {/* 6. Renda fixa */}
      {hs.some((h) => isRF(h.kind)) && (
        <section className="ws-card" aria-labelledby="ws-rf-t">
          <header className="ws-head">
            <span className="ws-step">{hs.length ? "07" : "05"}</span>
            <div><h3 id="ws-rf-t">Renda fixa: vencimentos e reinvestimento</h3>
              <p className="dim">Títulos que vencem em até 90 dias ganham um plano para continuar rendendo, com as taxas de hoje do Tesouro Direto e o alvo mínimo para ofertas de banco.</p></div>
          </header>
          <MaturityPlan items={rfItems} tesouro={tesouro} tesouroAsOf={tesouroAsOf} cdi={cdi} ipca={ipca} brokers={brokers} />
        </section>
      )}

      <p className="ws-foot dim">CDI {pc(cdi * 100, 2)} a.a. e IPCA 12 meses {pc(ipca * 100, 2)} {cdiLive ? "(Banco Central)" : "(valores de referência: fonte indisponível agora)"}.
        {" "}Análise educativa a partir das informações que você forneceu; não é recomendação de investimento. Classes da carteira-modelo: {CLASSES.map((c) => c.label).join(", ")}.</p>
    </div>
  );
}
