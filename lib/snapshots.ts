import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Última resposta real de cada fonte, guardada no Supabase (tabela market_snapshots).
 * Serve de reserva quando a fonte está fora do ar: o dado continua real e vem com a data em que foi obtido.
 */
const lastWrite = new Map<string, number>();
const WRITE_EVERY_MS = 10 * 60 * 1000;
/** Respostas que vieram da reserva → quando foram obtidas de verdade */
const restored = new WeakMap<object, string>();

export async function saveSnapshot(key: string, body: unknown) {
  if (!body || typeof body !== "object") return;
  const now = Date.now();
  if (now - (lastWrite.get(key) ?? 0) < WRITE_EVERY_MS) return;
  lastWrite.set(key, now);
  const db = supabaseAdmin();
  if (!db) return;
  try { await db.from("market_snapshots").upsert({ key, body, saved_at: new Date(now).toISOString() }); } catch {}
}

export async function loadSnapshot<T = unknown>(key: string): Promise<T | null> {
  const db = supabaseAdmin();
  if (!db) return null;
  try {
    const { data } = await db.from("market_snapshots").select("body,saved_at").eq("key", key).maybeSingle();
    if (!data?.body || typeof data.body !== "object") return null;
    restored.set(data.body as object, data.saved_at as string);
    return data.body as T;
  } catch { return null; }
}

/** Se a resposta veio da reserva, devolve quando ela foi obtida (ISO); senão, null. */
export function restoredAt(body: unknown): string | null {
  return body && typeof body === "object" ? restored.get(body as object) ?? null : null;
}

/** Últimos registros cujas chaves começam com `prefix` (mais recentes primeiro). */
export async function loadSnapshotsByPrefix<T = unknown>(prefix: string, limit = 90): Promise<Array<{ key: string; body: T }>> {
  const db = supabaseAdmin();
  if (!db) return [];
  try {
    const { data } = await db.from("market_snapshots").select("key,body").like("key", `${prefix}%`).order("key", { ascending: false }).limit(limit);
    return (data ?? []).filter((r) => r.body && typeof r.body === "object") as Array<{ key: string; body: T }>;
  } catch { return []; }
}
