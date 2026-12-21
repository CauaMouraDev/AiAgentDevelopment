"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { LiveSnapshot } from "@/lib/live-types";

/**
 * Sincronização única do mercado para a página inteira: um só pedido a cada 5 s (aba visível),
 * compartilhado pela faixa de cotações e pelo terminal. Cripto chega em tempo real, negócio a negócio,
 * pelo fluxo público da Binance (pares em reais). Respeita o botão de pausar movimento.
 */
const INTERVAL = 5_000;
/** Pares em reais negociados na Binance. Os preços chegam a cada negócio fechado. */
const WS_PAIRS: Record<string, string> = { BTC: "BTCBRL", ETH: "ETHBRL", SOL: "SOLBRL" };
const WS_SRC = "Binance (BRL), tempo real";
type Tick = { v: number; chg: number | null; t: number };
let ticks: Record<string, Tick> = {};
let ws: WebSocket | null = null;
let wsRetry: ReturnType<typeof setTimeout> | null = null;
let applyTimer: ReturnType<typeof setTimeout> | null = null;

/** Aplica os negócios recentes da Binance por cima do instantâneo (sobrepõe o CoinGecko, que é agregado e mais lento). */
function withTicks(snap: LiveSnapshot): LiveSnapshot {
  const fresh = Object.entries(ticks).filter(([, k]) => Date.now() - k.t < 60_000);
  if (!fresh.length) return snap;
  const map = Object.fromEntries(fresh);
  return {
    ...snap,
    tape: snap.tape.map((i) => (map[i.k] ? { ...i, v: map[i.k].v, chg: map[i.k].chg, t: new Date(map[i.k].t).toISOString(), src: WS_SRC } : i)),
    term: { ...snap.term, cripto: snap.term.cripto.map((c) => (map[c.sym] ? { ...c, price: map[c.sym].v, chg: map[c.sym].chg, src: WS_SRC } : c)) },
  };
}

function applyTicks() {
  if (applyTimer || !state.snap) return;
  applyTimer = setTimeout(() => {
    applyTimer = null;
    if (!state.snap) return;
    const next = withTicks(state.snap);
    emit({ snap: next, moves: diff(state.snap, next), rev: state.rev + 1 });
  }, 400); // no máximo ~2 atualizações por segundo na tela
}

function openWs() {
  if (ws || !subs.size || paused() || document.visibilityState !== "visible" || typeof WebSocket === "undefined") return;
  const streams = Object.values(WS_PAIRS).map((p) => `${p.toLowerCase()}@miniTicker`).join("/");
  try {
    ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);
  } catch {
    ws = null;
    return;
  }
  ws.onmessage = (e) => {
    try {
      const d = (JSON.parse(String(e.data)) as { data?: { s?: string; c?: string; o?: string; E?: number } }).data;
      const sym = d?.s && Object.keys(WS_PAIRS).find((k) => WS_PAIRS[k] === d.s);
      const c = Number(d?.c), o = Number(d?.o);
      if (!sym || !Number.isFinite(c) || c <= 0) return;
      ticks = { ...ticks, [sym]: { v: c, chg: o > 0 ? (c / o - 1) * 100 : null, t: d?.E ?? Date.now() } };
      applyTicks();
    } catch { /* mensagem inválida: ignora */ }
  };
  ws.onclose = () => {
    ws = null;
    if (subs.size && !wsRetry) wsRetry = setTimeout(() => { wsRetry = null; openWs(); }, 5_000);
  };
  ws.onerror = () => ws?.close();
}
function closeWs() {
  if (wsRetry) { clearTimeout(wsRetry); wsRetry = null; }
  const w = ws;
  ws = null;
  if (w) { w.onclose = null; w.close(); }
}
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
    const snap = withTicks((await res.json()) as LiveSnapshot);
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
  if (subs.size && !paused() && document.visibilityState === "visible") openWs();
  else closeWs();
}

function subscribe(f: () => void) {
  subs.add(f);
  if (subs.size === 1) {
    document.addEventListener("visibilitychange", onVisible);
    schedule();
  }
  return () => {
    subs.delete(f);
    if (!subs.size) { document.removeEventListener("visibilitychange", onVisible); if (timer) clearTimeout(timer); timer = null; closeWs(); }
  };
}
function onVisible() {
  if (document.visibilityState !== "visible") return closeWs();
  openWs();
  if (Date.now() - state.syncedAt > INTERVAL) pull();
}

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
