"use client";

import { useEffect, useRef, useState } from "react";
import { Markdown } from "./Markdown";
import { IconFerramenta } from "./brand/Icons";

type ChatMessage = { role: "user" | "assistant"; content: string; tools?: string[]; error?: boolean };

const SUGGESTIONS = [
  "Quanto rende R$ 10 mil em um CDB de 110% do CDI por 2 anos, líquido de IR?",
  "O que é P/VP e como uso para analisar FIIs?",
  "Compare LCI 90% do CDI com CDB 105% do CDI em 1 ano",
  "Se eu investir R$ 500 por mês a 10% a.a. por 20 anos, quanto terei em valor real?",
  "Qual a cotação de PETR4 e o que significa o P/L dela?",
  "Como montar uma carteira para um perfil moderado?",
];

export function Chat({ compact = false }: { compact?: boolean }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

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

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setInput("");
    setBusy(true);

    const history = [...messages.filter((m) => !m.error && m.content), { role: "user" as const, content: question }];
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
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const raw of events) {
          if (!raw.startsWith("data: ")) continue;
          const event = JSON.parse(raw.slice(6));
          if (event.type === "text") update((m) => ({ ...m, content: m.content + event.text }));
          else if (event.type === "tool") update((m) => ({ ...m, tools: [...(m.tools ?? []), event.label] }));
          else if (event.type === "error") update((m) => ({ ...m, content: event.message, error: true }));
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        update((m) => ({ ...m, content: err instanceof Error ? err.message : "Erro inesperado.", error: true }));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat">
      <div className="chat-messages" ref={listRef} aria-live="polite">
        {messages.length === 0 && (
          <div className="msg msg-assistant">
            <div className="prose">
              <p>
                Olá! Eu sou o <strong>FinAgent AI</strong> da Monixing. Posso explicar conceitos e indicadores, calcular
                juros compostos, comparar investimentos e consultar cotações e taxas oficiais.
              </p>
              <p className="dim">Sou um assistente educacional: não faço recomendação de compra ou venda.</p>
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
                {m.content ? (
                  m.error ? m.content : <Markdown>{m.content}</Markdown>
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
        <button className="btn btn-primary" disabled={busy || !input.trim()} type="submit">Enviar</button>
      </form>
      <div className="chat-disclaimer">Respostas geradas por IA, educacionais, sem recomendação de investimento. Não envie CPF, senhas ou dados bancários. <a href="/privacidade">Privacidade</a></div>
    </div>
  );
}
