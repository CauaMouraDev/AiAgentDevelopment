"use client";

import { useEffect, useState } from "react";
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseEnabled } from "./config";

export type Providers = { email: boolean; google: boolean; apple: boolean };
let cache: Promise<Providers | null> | null = null;

/** Lê no Supabase quais formas de login estão ligadas (endpoint público). null = não deu para saber. */
export function loadProviders(): Promise<Providers | null> {
  if (!supabaseEnabled) return Promise.resolve(null);
  cache ??= fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY } })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j?.external ? { email: Boolean(j.external.email), google: Boolean(j.external.google), apple: Boolean(j.external.apple) } : null))
    .catch(() => { cache = null; return null; });
  return cache;
}

export function useProviders() {
  const [p, setP] = useState<Providers | null>(null);
  useEffect(() => { let on = true; loadProviders().then((v) => on && setP(v)); return () => { on = false; }; }, []);
  return p;
}
