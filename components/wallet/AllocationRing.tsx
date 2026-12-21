"use client";

import { useState } from "react";
import { CLASSES, type ClassKey } from "@/lib/portfolio";
import { kindLabel, type Kind, type Valued } from "@/lib/wallet";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pc = (v: number) => `${v.toFixed(1).replace(".", ",")}%`;

type Seg = { id: string; label: string; v: number; color: string; alpha: number; cls: ClassKey };

/**
 * Rosca em três anéis: produtos (fora), classes atuais (meio) e alvo do perfil (anel fino de dentro).
 * Passar o mouse ou focar uma fatia mostra o rótulo no centro.
 */
export function AllocationRing({ items, target }: { items: Valued[]; target: Record<ClassKey, number> }) {
  const [hover, setHover] = useState<Seg | null>(null);
  const total = items.reduce((s, h) => s + h.v, 0);
  const classes: Seg[] = CLASSES.map((c) => ({ id: c.key, label: c.label, v: items.filter((h) => h.cls === c.key).reduce((s, h) => s + h.v, 0), color: c.color, alpha: 1, cls: c.key })).filter((s) => s.v > 0);
  const kinds: Seg[] = [];
  for (const c of classes) {
    const byKind = new Map<Kind, number>();
    for (const h of items.filter((x) => x.cls === c.cls)) byKind.set(h.kind, (byKind.get(h.kind) ?? 0) + h.v);
    [...byKind].sort((a, b) => b[1] - a[1]).forEach(([k, v], i) => kinds.push({ id: `${c.cls}-${k}`, label: kindLabel(k), v, color: c.color, alpha: i % 2 ? 0.5 : 0.8, cls: c.cls }));
  }
  const targets: Seg[] = CLASSES.filter((c) => target[c.key] > 0).map((c) => ({ id: `t-${c.key}`, label: `Alvo · ${c.label}`, v: target[c.key], color: c.color, alpha: 0.9, cls: c.key }));

  const ring = (segs: Seg[], r: number, w: number, sum: number, gap: number, cls: string) => {
    const C = 2 * Math.PI * r;
    let acc = 0;
    return segs.map((s, i) => {
      const len = (s.v / sum) * C;
      const el = (
        <circle key={s.id} className={`ar-seg ${cls}`} cx="100" cy="100" r={r} fill="none"
          strokeWidth={w} strokeDasharray={`${Math.max(0.01, len - gap)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 100 100)"
          style={{ ["--i" as string]: i, stroke: s.color, strokeOpacity: hover && hover.id !== s.id ? s.alpha * 0.35 : s.alpha }} tabIndex={0} role="img" aria-label={`${s.label}: ${pc((s.v / sum) * 100)}${cls === "ar-t" ? " (alvo)" : `, ${brl(s.v)}`}`}
          onMouseEnter={() => setHover(s)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(s)} onBlur={() => setHover(null)} />
      );
      acc += len;
      return el;
    });
  };

  const isTarget = hover?.id.startsWith("t-");
  return (
    <figure className="ar">
      <svg viewBox="0 0 200 200" className="ar-svg">
        {ring(kinds, 88, 14, total, 1.2, "ar-k")}
        {ring(classes, 68, 20, total, 1.2, "ar-c")}
        {ring(targets, 50, 5, 100, 1, "ar-t")}
        <text x="100" y="92" textAnchor="middle" className="ar-c1">{hover ? (isTarget ? "alvo do perfil" : hover.label.length > 22 ? hover.label.slice(0, 21) + "…" : hover.label) : "patrimônio"}</text>
        <text x="100" y="112" textAnchor="middle" className="ar-c2">{hover ? pc(isTarget ? hover.v : (hover.v / total) * 100) : brl(total)}</text>
        <text x="100" y="126" textAnchor="middle" className="ar-c3">{hover ? (isTarget ? "da carteira-modelo" : brl(hover.v)) : `${items.length} ativo${items.length > 1 ? "s" : ""}`}</text>
      </svg>
      <figcaption className="ar-key">
        <span><i className="k1" />produtos</span><span><i className="k2" />classes hoje</span><span><i className="k3" />alvo do perfil</span>
      </figcaption>
    </figure>
  );
}
