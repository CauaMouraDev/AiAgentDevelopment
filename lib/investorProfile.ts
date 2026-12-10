"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { LEGAL } from "@/content/site";
import type { Answers, Built } from "./portfolio";

/** Perfil de investidor salvo na conta (tabela public.investor_profiles, protegida por RLS). */
export type SavedProfile = { answers: Answers; profile: string; score: number; updated_at: string };

const NUM_KEYS = ["idade", "renda", "gastos", "reserva", "estabilidade", "dependentes", "dividas", "objetivo", "prazo", "inicial", "aporte", "meta",
  "resgates", "queda", "perdaMax", "cenario", "experiencia", "conhecimento"] as const;
const BOOL_KEYS = ["exterior", "cripto", "rendaMensal", "isencao"] as const;
const MAX = 1e10;

/** Só aceita as chaves conhecidas, com tipos e limites válidos (dados vindos do banco ou do formulário). */
export function cleanAnswers(raw: unknown): Answers | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const out: Record<string, number | boolean> = {};
  for (const k of NUM_KEYS) {
    const v = Number(r[k]);
    if (!Number.isFinite(v)) return null;
    out[k] = Math.min(MAX, Math.max(0, v));
  }
  const mask = Number(r.experiencias);
  if (Number.isInteger(mask) && mask > 0 && mask < 128) out.experiencias = mask;
  for (const k of BOOL_KEYS) {
    if (typeof r[k] !== "boolean") return null;
    out[k] = r[k] as boolean;
  }
  return out as Answers;
}

export async function loadProfile(sb: SupabaseClient, userId: string): Promise<SavedProfile | null> {
  const { data } = await sb.from("investor_profiles").select("answers,profile,score,updated_at").eq("user_id", userId).maybeSingle();
  const answers = cleanAnswers(data?.answers);
  return data && answers ? { answers, profile: data.profile, score: data.score, updated_at: data.updated_at } : null;
}

export async function saveProfile(sb: SupabaseClient, userId: string, raw: Answers, b: Built) {
  const a = cleanAnswers(raw);
  if (!a) return { error: "Respostas inválidas." };
  const now = new Date().toISOString();
  const { error } = await sb.from("investor_profiles").upsert({
    user_id: userId,
    profile: b.profile, score: Math.round(b.score), capacity: Math.round(b.capacity), tolerance: Math.round(b.tolerance),
    allocation: b.weights,
    age_band: a.idade, monthly_income: a.renda, monthly_expenses: a.gastos, emergency_reserve: a.reserva,
    income_stability: a.estabilidade, dependents: a.dependentes, debts: a.dividas,
    goal: a.objetivo, horizon_years: a.prazo, initial_amount: a.inicial, monthly_contribution: a.aporte, target_amount: a.meta,
    withdrawals: a.resgates,
    pref_income: a.rendaMensal, pref_tax_exempt: a.isencao, pref_international: a.exterior, pref_crypto: a.cripto,
    answers: a, consent_at: now, policy_version: LEGAL.atualizadoEm, updated_at: now,
  });
  return { error: error?.message ?? null };
}

export async function deleteProfile(sb: SupabaseClient, userId: string) {
  const { error } = await sb.from("investor_profiles").delete().eq("user_id", userId);
  return { error: error?.message ?? null };
}
