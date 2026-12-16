"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from "react";
import { caretFor, formatMoneyFinal, formatMoneyTyping, parseMoney, significantBefore } from "@/lib/money";

/**
 * Liga um <input> a um valor em reais, formatando como moeda já na digitação ("10000" → "10.000").
 * Ao sair do campo, completa os centavos ("10.000,00"). Setas para cima e para baixo somam `step`.
 * Uso: <input {...useMoneyInput({ value, onChange })} />
 */
export function useMoneyInput({ value, onChange, min = 0, max = Infinity, step = 1, decimals = 2, commit = "change" }: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  /** "change": avisa a cada tecla; "blur": só ao sair do campo (tabelas que recalculam muita coisa). */
  commit?: "change" | "blur";
}) {
  const show = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "" : formatMoneyFinal(v, decimals));
  const [text, setText] = useState(() => show(value));
  const last = useRef<number | null | undefined>(value);
  const ref = useRef<HTMLInputElement | null>(null);
  const caret = useRef<number | null>(null);

  // O valor mudou por fora (preset, botão, outro campo): reescreve o texto.
  useEffect(() => {
    if (value !== last.current) { last.current = value; setText(show(value)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Recoloca o cursor no mesmo dígito depois da formatação.
  useEffect(() => {
    const el = ref.current;
    if (el && caret.current != null && document.activeElement === el) { el.setSelectionRange(caret.current, caret.current); caret.current = null; }
  }, [text]);

  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const emit = (n: number | null) => { last.current = n; onChange(n); };

  return {
    ref,
    value: text,
    inputMode: "decimal" as const,
    autoComplete: "off",
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      const keep = significantBefore(raw, e.target.selectionStart ?? raw.length);
      const next = formatMoneyTyping(raw, decimals, min < 0);
      caret.current = caretFor(next, keep);
      setText(next);
      if (commit === "change") {
        const n = parseMoney(next);
        if (Number.isFinite(n)) emit(clamp(n));
        else if (next === "") emit(null);
      }
    },
    // Ao entrar no campo, seleciona o valor: digitar já troca o número inteiro, sem emendar no antigo.
    onFocus: (e: FocusEvent<HTMLInputElement>) => {
      const el = e.currentTarget;
      requestAnimationFrame(() => { if (document.activeElement === el) el.select(); });
    },
    onBlur: () => {
      const n = parseMoney(text);
      const v = Number.isFinite(n) ? clamp(n) : min > 0 ? min : null; // campo obrigatório vazio volta ao mínimo
      setText(show(v));
      if (commit === "blur" || v !== last.current) emit(v);
    },
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const base = Number.isFinite(parseMoney(text)) ? parseMoney(text) : 0;
      const v = clamp(+(base + (e.key === "ArrowUp" ? step : -step)).toFixed(decimals));
      setText(show(v));
      emit(v);
    },
  };
}
