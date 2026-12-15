"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { LiveSnapshot } from "@/lib/live-types";

/**
 * Sincronização única do mercado para a página inteira: um só pedido a cada 15 s (aba visível),
 * compartilhado pela faixa de cotações e pelo terminal. Respeita o botão de pausar movimento.
 */
const INTERVAL = 15_000;
type State = { snap: LiveSnapshot | null; syncedAt: number; status: "idle" | "sync" | "error"; moves: Record<string, 1 | -1>; rev: number };
let state: State = { snap: null, syncedAt: 0, status: "idle", moves: {}, rev: 0 };
const subs = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let inflight = false;

const emit = (s: Partial<State>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
const paused = () => document.documentElement.dataset.motion === "off";

function diff(a: LiveSnapshot | null, b: LiveSnapshot) {
  const moves: Record<string, 1 | -1> = {};
  if (!a) return moves;
  const prev = new Map(a.tape.map((i) => [i.k, i.v]));
  for (const i of b.tape) {
    const p = prev.get(i.k);
    if (p != null && p !== i.v) moves[i.k] = i.v > p ? 1 : -1;
  }
  return moves;
}

async function pull() {
  if (inflight || document.visibilityState !== "visible" || paused()) return schedule();
  inflight = true;
  emit({ status: "sync" });
  try {
    const res = await fetch("/api/mercado/ao-vivo", { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const snap = (await res.json()) as LiveSnapshot;
    emit({ snap, moves: diff(state.snap, snap), syncedAt: Date.now(), status: "idle", rev: state.rev + 1 });
  } catch {
    emit({ status: "error" });
  } finally {
    inflight = false;
    schedule();
  }
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = subs.size ? setTimeout(pull, INTERVAL) : null;
}

function subscribe(f: () => void) {
  subs.add(f);
  if (subs.size === 1) {
    document.addEventListener("visibilitychange", onVisible);
    schedule();
  }
  return () => {
    subs.delete(f);
    if (!subs.size) { document.removeEventListener("visibilitychange", onVisible); if (timer) clearTimeout(timer); timer = null; }
  };
}
function onVisible() { if (document.visibilityState === "visible" && Date.now() - state.syncedAt > INTERVAL) pull(); }

const server: State = { snap: null, syncedAt: 0, status: "idle", moves: {}, rev: 0 };

/** Instantâneo mais recente (o do servidor até a primeira sincronização). */
export function useLive(initial: LiveSnapshot) {
  const s = useSyncExternalStore(subscribe, () => state, () => server);
  // Na primeira montagem, o instantâneo do servidor vira a base de comparação
  useEffect(() => {
    if (!state.snap || new Date(initial.ts) > new Date(state.snap.ts)) emit({ snap: initial, syncedAt: Math.max(state.syncedAt, new Date(initial.ts).getTime()) });
  }, [initial]);
  return { snap: s.snap ?? initial, syncedAt: s.syncedAt || new Date(initial.ts).getTime(), status: s.status, moves: s.moves, rev: s.rev, refresh: pull };
}

/** Segundos desde a última sincronização, atualizado a cada segundo. */
export function useAgo(t: number) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  return now ? Math.max(0, Math.round((now - t) / 1000)) : null;
}
