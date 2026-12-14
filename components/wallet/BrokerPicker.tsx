"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BROKERS } from "@/lib/wallet";

/** Lista suspensa com busca e várias escolhas: bancos e corretoras que a pessoa usa. */
export function BrokerPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const onDoc = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const shown = BROKERS.filter((b) => norm(b.name).includes(norm(q)));
  const toggle = (bid: string) => onChange(value.includes(bid) ? value.filter((x) => x !== bid) : [...value, bid]);
  const chosen = BROKERS.filter((b) => value.includes(b.id));

  return (
    <div className="bp" ref={box}>
      <button ref={btn} type="button" className="bp-btn" aria-expanded={open} aria-controls={`${id}-panel`} onClick={() => setOpen((o) => !o)}>
        <span>{chosen.length ? `${chosen.length} selecionado${chosen.length > 1 ? "s" : ""}` : "Escolha seus bancos e corretoras"}</span>
        <svg viewBox="0 0 12 12" aria-hidden width="12" height="12"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
      </button>
      {open && (
        <div className="bp-panel" id={`${id}-panel`}>
          <label className="sr-only" htmlFor={`${id}-q`}>Buscar banco ou corretora</label>
          <input id={`${id}-q`} ref={search} className="bp-search" placeholder="Buscar..." value={q} onChange={(e) => setQ(e.target.value)} />
          <fieldset className="bp-list">
            <legend className="sr-only">Bancos e corretoras</legend>
            {shown.map((b) => (
              <label key={b.id} className={value.includes(b.id) ? "on" : ""}>
                <input type="checkbox" checked={value.includes(b.id)} onChange={() => toggle(b.id)} />
                <span>{b.name}</span><small>{b.kind}</small>
              </label>
            ))}
            {!shown.length && <p className="dim">Nenhum resultado para “{q}”.</p>}
          </fieldset>
          <button type="button" className="bp-done" onClick={() => { setOpen(false); btn.current?.focus(); }}>Concluir</button>
        </div>
      )}
      {chosen.length > 0 && (
        <ul className="bp-chips" aria-label="Selecionados">
          {chosen.map((b) => (
            <li key={b.id}>{b.name}<button type="button" aria-label={`Remover ${b.name}`} onClick={() => toggle(b.id)}>×</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
