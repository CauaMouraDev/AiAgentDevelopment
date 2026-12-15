"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Progresso de estudo (indicadores e aulas concluídos), salvo só neste navegador. */
const KEY = "mx-learn-v1";
const EVT = "mx-learn";
let cache: Set<string> | null = null;
const EMPTY = new Set<string>();

function read(): Set<string> {
  if (cache) return cache;
  try { cache = new Set(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { cache = new Set(); }
  return cache;
}
function subscribe(f: () => void) {
  const on = (e: Event) => { if (e instanceof StorageEvent && e.key !== KEY) return; cache = null; f(); };
  window.addEventListener("storage", on);
  window.addEventListener(EVT, on);
  return () => { window.removeEventListener("storage", on); window.removeEventListener(EVT, on); };
}

export function useLearned() {
  const done = useSyncExternalStore(subscribe, read, () => EMPTY);
  const set = useCallback((id: string, on: boolean) => {
    const next = new Set(read());
    if (on) next.add(id); else next.delete(id);
    try { localStorage.setItem(KEY, JSON.stringify([...next])); } catch { /* armazenamento indisponível */ }
    cache = null;
    window.dispatchEvent(new Event(EVT));
  }, []);
  const reset = useCallback((ids: string[]) => {
    const next = new Set(read());
    ids.forEach((i) => next.delete(i));
    try { localStorage.setItem(KEY, JSON.stringify([...next])); } catch { /* */ }
    cache = null;
    window.dispatchEvent(new Event(EVT));
  }, []);
  return { done, set, reset };
}
