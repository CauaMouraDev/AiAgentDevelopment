"use client";

import type { User } from "@supabase/supabase-js";
import { useState } from "react";

/** Foto escolhida na Monixing (mx_avatar) tem prioridade; "" significa que a pessoa removeu a foto. Senão usa a do Google/Apple. */
export function avatarOf(user: User | null | undefined): string | null {
  const m = user?.user_metadata ?? {};
  if (typeof m.mx_avatar === "string") return m.mx_avatar || null;
  const u = m.avatar_url || m.picture;
  return typeof u === "string" && /^https:\/\//.test(u) ? u : null;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "M";
}

export function Avatar({ user, name, size = 40 }: { user: User | null; name: string; size?: number }) {
  const src = avatarOf(user);
  const [broken, setBroken] = useState<string | null>(null);
  const show = src && broken !== src;
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setBroken(src)} />
      ) : initials(name)}
    </span>
  );
}
