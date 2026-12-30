"use client";

import { useEffect, useRef, useState } from "react";
import { plainMath } from "@/lib/plain-math";
import { Markdown } from "./Markdown";
import { IconFerramenta } from "./brand/Icons";
import { CalcCard, PREFILL_KEY, type RFCalcData } from "./chat/CalcCard";

type Check = { checked: number; unverified: string[] };
type Calc = { data: RFCalcData; product: string | null; fallback: string };
type ChatMessage = { role: "user" | "assistant"; content: string; tools?: string[]; error?: boolean; check?: Check; calc?: Calc; incomplete?: boolean };
type Conversation = { id: string; title: string; updatedAt: number; messages: ChatMessage[] };
type Store = { current: string | null; list: Conversation[] };

// Conversas ficam só neste navegador; só somem pela própria interface (Limpar conversa)
const KEY = "mx-finagent-v1";
const MAX_CONVERSATIONS = 15;
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
function readStore(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Store | null;
    if (raw && Array.isArray(raw.list)) return raw;
  } catch {}
  return { current: null, list: [] };
}
function writeStore(st: Store) {
  try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {}
}
const titleOf = (msgs: ChatMessage[]) => {
  const first = msgs.find((m) => m.role === "user")?.content.trim() ?? "Nova conversa";
  return first.length > 60 ? first.slice(0, 57) + "…" : first;
};
const when = (t: number) => new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Nomes internos de ferramentas que escapem para o texto viram linguagem simples. */
const TOOL_WORDS: Record<string, string> = {
  calcular_juros_compostos: "simulador de juros compostos",
  simular_renda_fixa: "simulador de renda fixa",
  comparar_renda_fixa: "comparador de renda fixa",
  indicadores_macro: "consulta ao Banco Central",
  consultar_cotacao: "consulta de cotações",
  consultar_cripto: "consulta de criptoativos",
  ultimas_noticias: "leitura de notícias",
  produtos_renda_fixa: "catálogo de renda fixa",
};
const plain = (s: string) => s.replace(/`?\b(calcular_juros_compostos|simular_renda_fixa|comparar_renda_fixa|indicadores_macro|consultar_cotacao|consultar_cripto|ultimas_noticias|produtos_renda_fixa)\b`?/g, (_, k: string) => TOOL_WORDS[k]);

const SUGGESTIONS = [
  "Quanto rende R$ 10 mil em um CDB de 110% do CDI por 2 anos, líquido de IR?",
  "O que é P/VP e como uso para analisar FIIs?",
  "Compare uma LCI 90% do CDI emitida em 2027 (IR de 5%) com um CDB 105% do CDI em 1 ano",
  "Se eu investir R$ 500 por mês a 10% a.a. por 20 anos, quanto terei em valor real?",
  "Qual a cotação de PETR4 e o que significa o P/L dela?",
  "Como montar uma carteira para um perfil moderado?",
];

export function Chat({ compact = false }: { compact?: boolean }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);
  const [past, setPast] = useState<Conversation[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const uid = compact ? "w" : "p";

  // Restaura a conversa ao carregar a página e acompanha mudanças feitas em outra aba
  useEffect(() => {
    const load = () => {
      const st = readStore();
      const cur = st.list.find((c) => c.id === st.current);
      setConvId(cur?.id ?? null);
      setMessages(cur?.messages ?? []);
      setPast(st.list);
    };
    load();
    setLoaded(true);
    const onStorage = (e: StorageEvent) => { if (e.key === KEY && !abortRef.current) load(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Salva a cada mudança (respostas interrompidas por recarregar ficam marcadas como incompletas)
  const savedCount = useRef(-1);
  useEffect(() => {
    if (!loaded) return;
    // Enquanto a resposta chega, grava só quando entra mensagem nova (não a cada pedaço de texto)
    if (busy && messages.length === savedCount.current) return;
    savedCount.current = messages.length;
    const st = readStore();
    if (!messages.length) { if (st.current !== null && !convId) writeStore({ ...st, current: null }); return; }
    const id = convId ?? newId();
    if (!convId) setConvId(id);
    const clean = messages.filter((m) => m.content || m.role === "user");
    const conv: Conversation = { id, title: titleOf(clean), updatedAt: Date.now(), messages: clean };
    const list = [conv, ...st.list.filter((c) => c.id !== id)].slice(0, MAX_CONVERSATIONS);
    writeStore({ current: id, list });
    setPast(list);
  }, [messages, convId, loaded, busy]);

  function stop() {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    // Resposta interrompida antes do primeiro texto não deixa os "pontinhos" na tela
    setMessages((prev) => {
      const last = prev.at(-1);
      return last?.role === "assistant" && !last.content && !last.error ? prev.slice(0, -1) : prev;
    });
  }

  function newChat() {
    stop();
    setConfirmClear(false);
    setMessages([]);
    setConvId(null);
    writeStore({ ...readStore(), current: null });
    document.getElementById(compact ? "chat-input-w" : "chat-input")?.focus();
  }

  function openConversation(id: string) {
    const c = readStore().list.find((x) => x.id === id);
    if (!c) return;
    stop();
    setConfirmClear(false);
    setConvId(c.id);
    setMessages(c.messages);
    writeStore({ ...readStore(), current: c.id });
  }

  function clearConversation() {
    stop();
    const st = readStore();
    const list = st.list.filter((c) => c.id !== convId);
    writeStore({ current: null, list });
    setPast(list);
    setMessages([]);
    setConvId(null);
    setConfirmClear(false);
  }

  // Rolagem suave só quando entra uma mensagem nova; enquanto a resposta chega, acompanha sem animar
  const count = messages.length;
  const lastCount = useRef(0);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const smooth = count !== lastCount.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    lastCount.current = count;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, [messages, count]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Caminho inverso: a calculadora deixa uma pergunta pronta nesta aba (sem valores na URL)
  useEffect(() => {
    try {
      const q = sessionStorage.getItem(PREFILL_KEY);
      if (q) { sessionStorage.removeItem(PREFILL_KEY); setInput(q); }
    } catch { /* sem storage */ }
  }, []);

  async function send(text: string, base: ChatMessage[] = messages) {
    const question = text.trim();
    if (!question || busy) return;
    setInput("");
    setBusy(true);

    const history = [...base.filter((m) => !m.error && m.content), { role: "user" as const, content: question }];
    setMessages([...history, { role: "assistant", content: "", tools: [] }]);

    const update = (fn: (m: ChatMessage) => ChatMessage) =>
      setMessages((prev) => [...prev.slice(0, -1), fn(prev[prev.length - 1])]);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role, content })).slice(-20) }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Não foi possível falar com o FinAgent agora.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false, gotText = false, gotCalc = false, gotError = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const raw of events) {
          if (!raw.startsWith("data: ")) continue;
          let event: { type: string; [k: string]: unknown };
          try { event = JSON.parse(raw.slice(6)); } catch { continue; }
          if (event.type === "text") { gotText = true; update((m) => ({ ...m, content: m.content + (event.text as string) })); }
          else if (event.type === "tool") update((m) => ({ ...m, tools: [...(m.tools ?? []), event.label as string] }));
          else if (event.type === "calc") { gotCalc = true; update((m) => ({ ...m, calc: { data: event.data as RFCalcData, product: (event.product as string) ?? null, fallback: event.fallback as string } })); }
          else if (event.type === "check") update((m) => ({ ...m, check: { checked: event.checked as number, unverified: event.unverified as string[] } }));
          else if (event.type === "done") finished = true;
          else if (event.type === "error") { gotError = true; update((m) => ({ ...m, content: event.message as string, error: true })); }
        }
      }
      if (!finished && !gotError && !controller.signal.aborted) {
        // Conexão caiu ou o servidor encerrou sem concluir: mantém o que chegou e oferece nova tentativa
        if (!gotText && !gotCalc) throw new Error("A resposta veio vazia ou foi interrompida. Sua pergunta foi mantida.");
        update((m) => (m.content || m.calc ? { ...m, content: m.content || m.calc?.fallback || "", incomplete: true } : m));
      } else if (finished && !gotText && !gotCalc) {
        throw new Error("O FinAgent não devolveu texto desta vez. Sua pergunta foi mantida.");
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        update((m) => ({ ...m, content: err instanceof Error ? err.message : "Erro inesperado.", error: true }));
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  }

  /** Reenvia a última pergunta depois de um erro (tira a pergunta e o erro da tela antes). */
  function retry() {
    const lastUser = messages.map((m) => m.role).lastIndexOf("user");
    if (lastUser < 0) return;
    send(messages[lastUser].content, messages.slice(0, lastUser));
  }

  return (
    <div className="chat">
      <div className="chat-bar">
        <button type="button" className="chat-bar-btn" onClick={newChat} disabled={!messages.length && !busy}>
          <span aria-hidden>+</span> Novo chat
        </button>
        {past.filter((c) => c.id !== convId).length > 0 && (
          <>
            <label htmlFor={`chat-hist-${uid}`} className="sr-only">Abrir conversa anterior</label>
            <select id={`chat-hist-${uid}`} className="chat-bar-select" value="" onChange={(e) => e.target.value && openConversation(e.target.value)}>
              <option value="">Conversas anteriores ({past.filter((c) => c.id !== convId).length})</option>
              {past.filter((c) => c.id !== convId).map((c) => <option key={c.id} value={c.id}>{when(c.updatedAt)} · {c.title}</option>)}
            </select>
          </>
        )}
        {messages.length > 0 && (confirmClear ? (
          <span className="chat-bar-confirm" role="group" aria-label="Confirmar limpeza">
            Apagar esta conversa?
            <button type="button" className="chat-bar-btn is-danger" onClick={clearConversation} autoFocus>Apagar</button>
            <button type="button" className="chat-bar-btn" onClick={() => setConfirmClear(false)}>Manter</button>
          </span>
        ) : (
          <button type="button" className="chat-bar-btn chat-bar-clear" onClick={() => setConfirmClear(true)}>Limpar conversa</button>
        ))}
      </div>
      <div className="chat-messages" ref={listRef} aria-live="polite" aria-busy={busy}>
        {messages.length === 0 && (
          <div className="msg msg-assistant">
            <div className="prose">
              <p>
                Olá! Eu sou o <strong>FinAgent AI</strong> da Monixing. Posso explicar conceitos e indicadores, calcular
                juros compostos, comparar investimentos e consultar cotações e taxas oficiais.
              </p>
              <p className="dim">Sou um assistente educacional: não faço recomendação de compra ou venda. Orientação personalizada sobre investimentos é papel de um consultor de valores mobiliários registrado na CVM.</p>
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role === "user" ? "msg-user" : m.error ? "msg-error" : "msg-assistant"}`}>
            {m.role === "user" ? (
              m.content
            ) : (
              <>
                {m.tools && m.tools.length > 0 && (
                  <div>
                    {[...new Set(m.tools)].map((t) => (
                      <span key={t} className="tool-chip"><IconFerramenta /> {t}</span>
                    ))}
                  </div>
                )}
                {m.calc && !m.error && <CalcCard data={m.calc.data} product={m.calc.product} />}
                {m.content ? (
                  m.error ? (
                    <>
                      {m.content}
                      {i === messages.length - 1 && !busy && (
                        <button type="button" className="chat-bar-btn chat-retry" onClick={retry}>Tentar de novo</button>
                      )}
                    </>
                  ) : (
                    <>
                      {m.calc && m.check && m.check.unverified.length > 0 ? (
                        // A conferência achou números sem origem: mostra a explicação montada só com o cálculo
                        <>
                          <Markdown>{m.calc.fallback}</Markdown>
                          <p className="chat-check warn">⚠️ O texto gerado pela IA trazia valores sem correspondência com o cálculo ({m.check.unverified.slice(0, 4).join(", ")}) e foi substituído pela explicação acima, montada só com os números calculados.</p>
                        </>
                      ) : (
                        <>
                          <Markdown>{plainMath(plain(m.content))}</Markdown>
                          {m.check && m.check.checked > 0 && <CheckNote check={m.check} />}
                        </>
                      )}
                      {m.incomplete && (
                        <p className="chat-check warn">
                          ⚠️ A resposta foi interrompida antes do fim.{" "}
                          {i === messages.length - 1 && !busy && <button type="button" className="chat-bar-btn chat-retry" onClick={retry}>Tentar de novo</button>}
                        </p>
                      )}
                    </>
                  )
                ) : (
                  <span className="typing" aria-label="FinAgent está pensando"><span /><span /><span /></span>
                )}
              </>
            )}
          </div>
        ))}
      </div>
      {messages.length === 0 && (
        <div className="chat-suggestions">
          {SUGGESTIONS.slice(0, compact ? 3 : 6).map((s) => (
            <button key={s} className="choice" onClick={() => send(s)}>{s}</button>
          ))}
        </div>
      )}
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <label htmlFor={compact ? "chat-input-w" : "chat-input"} className="sr-only">Sua pergunta</label>
        <textarea
          id={compact ? "chat-input-w" : "chat-input"}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); }
          }}
          placeholder="Pergunte sobre investimentos..."
          maxLength={4000}
          rows={1}
        />
        {busy ? (
          <button className="btn" type="button" onClick={stop}>Parar</button>
        ) : (
          <button className="btn btn-primary" disabled={!input.trim()} type="submit">Enviar</button>
        )}
      </form>
      <div className="chat-disclaimer">Respostas geradas por IA, educacionais, sem recomendação de investimento. Orientação personalizada é papel de consultor registrado na CVM (Resolução CVM 19/2021). Não envie CPF, senhas ou dados bancários. <a href="/privacidade">Privacidade</a></div>
    </div>
  );
}

/** Selo da conferência automática: quantos valores batem com os cálculos e as fontes, e quais não. */
function CheckNote({ check }: { check: Check }) {
  const ok = check.checked - check.unverified.length;
  if (!check.unverified.length) {
    return <p className="chat-check ok">✅ {check.checked === 1 ? "O valor desta resposta foi conferido" : `Os ${check.checked} valores desta resposta foram conferidos`} com os cálculos da Monixing e as fontes oficiais.</p>;
  }
  return (
    <p className="chat-check warn">
      ⚠️ Conferência automática: {ok} de {check.checked} valores batem com os cálculos e as fontes. Não encontramos a origem de{" "}
      {check.unverified.slice(0, 6).join(", ")}{check.unverified.length > 6 ? " e outros" : ""}. Confira esses números nas ferramentas do site antes de decidir.
    </p>
  );
}
