"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Num, parseBR } from "@/components/tools/kit";
import {
  BUSINESS_CATEGORIES, CATEGORIES, applyAll, cleanData, diagnose, emptyData, grade, payoffMonths, uid,
  type Action, type Diagnosis, type Mode, type WorkspaceData,
} from "@/lib/pocket";
import { useMoneyInput } from "@/components/useMoneyInput";

const KEY = "mx-gestao-v1";
const MODES: Array<{ id: Mode; label: string; hint: string }> = [
  { id: "pessoal", label: "Pessoal", hint: "O seu dinheiro" },
  { id: "familia", label: "Família", hint: "A casa toda" },
  { id: "empresa", label: "Empresa", hint: "MEI ou PME" },
];
const NAMES: Record<Mode, string> = { pessoal: "Meu bolso", familia: "Bolso da família", empresa: "Minha empresa" };
type Space = { id?: string; name: string; data: WorkspaceData; savedAt: number };
type Store = { v: 1; mode: Mode; spaces: Partial<Record<Mode, Space>> };
type Sync = "local" | "saving" | "cloud" | "error" | "offline";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const R$ = (v: number) => (Number.isFinite(v) ? brl.format(v) : "—");
const P = (v: number) => (Number.isFinite(v) ? `${Math.round(v * 100)}%` : "—");
const TONE: Record<Diagnosis["grade"], string> = { crítico: "var(--bad)", atenção: "#f5a524", estável: "var(--accent-2)", saudável: "var(--good)", blindado: "var(--good)" };

function blank(mode: Mode): WorkspaceData {
  const d = emptyData(mode);
  return { ...d, incomes: [], expenses: [], debts: [], goals: [], members: [], reserve: 0,
    business: { revenue: 0, variablePct: 0, taxPct: 0, proLabore: 0, cash: 0, receivableDays: 0, payableDays: 0, mixesAccounts: false } };
}
function readLocal(): Store | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!raw || raw.v !== 1 || !MODES.some((m) => m.id === raw.mode)) return null;
    const spaces: Store["spaces"] = {};
    for (const m of MODES) {
      const s = raw.spaces?.[m.id];
      if (s) spaces[m.id] = { id: typeof s.id === "string" ? s.id : undefined, name: String(s.name ?? NAMES[m.id]).slice(0, 60), data: cleanData(m.id, s.data), savedAt: Number(s.savedAt) || 0 };
    }
    return { v: 1, mode: raw.mode, spaces };
  } catch { return null; }
}

export function Gestao() {
  const [store, setStore] = useState<Store | null>(null);
  const [sb, setSb] = useState<SupabaseClient | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [sync, setSync] = useState<Sync>("local");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  // Um temporizador por modo: editar outro modo não cancela o salvamento pendente deste
  const timers = useRef<Partial<Record<Mode, ReturnType<typeof setTimeout>>>>({});
  const tableOk = useRef(true);

  // Carrega do navegador e, se houver conta, do banco (o mais recente vence)
  useEffect(() => {
    let local = readLocal();
    const start = local ?? { v: 1 as const, mode: "pessoal" as Mode, spaces: {} };
    setStore(start);
    const client = supabaseBrowser();
    if (!client) return;
    setSb(client);
    (async () => {
      const { data: s } = await client.auth.getSession();
      const u = s.session?.user;
      if (!u) return;
      setUserId(u.id);
      const [ws, prof] = await Promise.all([
        client.from("workspaces").select("id,mode,name,data,updated_at").eq("owner_id", u.id).order("updated_at", { ascending: false }),
        local ? Promise.resolve(null) : client.from("profiles").select("default_mode").eq("id", u.id).maybeSingle(),
      ]);
      if (ws.error) { tableOk.current = false; setSync("offline"); return; }
      local = readLocal() ?? start;
      const next: Store = { ...local, spaces: { ...local.spaces } };
      const seen = new Set<string>();
      for (const row of ws.data ?? []) { // do mais recente para o mais antigo: vale o primeiro de cada modo
        const m = row.mode as Mode;
        if (seen.has(m) || !MODES.some((x) => x.id === m)) continue;
        seen.add(m);
        const cur = next.spaces[m], t = Date.parse(row.updated_at) || 0;
        if (!cur || t > cur.savedAt) next.spaces[m] = { id: row.id, name: row.name, data: cleanData(m, row.data), savedAt: t };
        else if (!cur.id) next.spaces[m] = { ...cur, id: row.id };
      }
      const dm = (prof as { data?: { default_mode?: string } } | null)?.data?.default_mode;
      if (dm && MODES.some((x) => x.id === dm)) next.mode = dm as Mode;
      setStore(next);
      setSync("cloud");
    })();
  }, []);

  const persistCloud = useCallback(async (mode: Mode, space: Space) => {
    if (!sb || !userId || !tableOk.current) return;
    setSync("saving");
    const row = { name: space.name, mode, data: space.data, updated_at: new Date(space.savedAt).toISOString() };
    const res = space.id
      ? await sb.from("workspaces").update(row).eq("id", space.id).eq("owner_id", userId).select("id").maybeSingle()
      : await sb.from("workspaces").insert({ ...row, owner_id: userId }).select("id").single();
    if (res.error) { setSync("error"); return; }
    if (!space.id && res.data?.id) {
      setStore((s) => {
        if (!s) return s;
        const cur = s.spaces[mode];
        const n = { ...s, spaces: { ...s.spaces, [mode]: cur ? { ...cur, id: res.data!.id as string } : cur } };
        try { localStorage.setItem(KEY, JSON.stringify(n)); } catch {}
        return n;
      });
    }
    setSync("cloud");
    setSavedAt(Date.now());
  }, [sb, userId]);

  const update = useCallback((mode: Mode, fn: (d: WorkspaceData) => WorkspaceData) => {
    setStore((s) => {
      if (!s) return s;
      const cur = s.spaces[mode] ?? { name: NAMES[mode], data: emptyData(mode), savedAt: 0 };
      const space: Space = { ...cur, data: fn(cur.data), savedAt: Date.now() };
      const n = { ...s, spaces: { ...s.spaces, [mode]: space } };
      try { localStorage.setItem(KEY, JSON.stringify(n)); } catch {}
      clearTimeout(timers.current[mode]);
      timers.current[mode] = setTimeout(() => persistCloud(mode, space), 1200);
      if (!userId) setSavedAt(Date.now());
      return n;
    });
  }, [persistCloud, userId]);

  const setMode = (m: Mode) => setStore((s) => {
    if (!s) return s;
    const n = { ...s, mode: m };
    try { localStorage.setItem(KEY, JSON.stringify(n)); } catch {}
    return n;
  });

  if (!store) return <div className="gx-loading card" aria-busy="true"><p className="dim">Preparando o seu painel...</p></div>;
  const mode = store.mode;
  const data = store.spaces[mode]?.data ?? null;

  return (
    <div className="gx">
      <div className="gx-bar">
        <ModePicker mode={mode} onChange={setMode} />
        <SyncBadge sync={sync} userId={userId} savedAt={savedAt} hasSb={Boolean(sb)} />
      </div>
      {data ? (
        <Workspace key={mode} mode={mode} data={data} onChange={(fn) => update(mode, fn)}
          onReset={(kind) => update(mode, () => (kind === "exemplo" ? emptyData(mode) : blank(mode)))} />
      ) : (
        <Start mode={mode} onPick={(kind) => update(mode, () => (kind === "exemplo" ? emptyData(mode) : blank(mode)))} />
      )}
    </div>
  );
}

function ModePicker({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  return (
    <div className="gx-modes" role="radiogroup" aria-label="Modo de gestão">
      {MODES.map((m, i) => (
        <button key={m.id} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={mode === m.id} tabIndex={mode === m.id ? 0 : -1}
          className="gx-mode" onClick={() => onChange(m.id)}
          onKeyDown={(e) => {
            const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
            if (!d) return;
            e.preventDefault();
            const j = (i + d + MODES.length) % MODES.length;
            onChange(MODES[j].id); refs.current[j]?.focus();
          }}>
          <ModeIcon mode={m.id} />
          <span><strong>{m.label}</strong><small>{m.hint}</small></span>
        </button>
      ))}
    </div>
  );
}

function ModeIcon({ mode }: { mode: Mode }) {
  const p = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (mode === "pessoal") return <svg {...p}><circle cx="12" cy="8" r="3.6" /><path d="M5 20c1.2-3.6 3.8-5.4 7-5.4s5.8 1.8 7 5.4" /></svg>;
  if (mode === "familia") return <svg {...p}><circle cx="8" cy="8" r="2.8" /><circle cx="16.5" cy="9" r="2.3" /><path d="M2.8 19c.9-3 2.8-4.6 5.2-4.6S12.3 16 13.2 19M13.5 15.4c.9-.6 1.9-.9 3-.9 2 0 3.6 1.3 4.4 4.5" /></svg>;
  return <svg {...p}><rect x="3.5" y="7.5" width="17" height="12" rx="1.5" /><path d="M9 7.5V5.5h6v2M3.5 12.5h17M11 12.5v2h2v-2" /></svg>;
}

function SyncBadge({ sync, userId, savedAt, hasSb }: { sync: Sync; userId: string | null; savedAt: number | null; hasSb: boolean }) {
  const time = savedAt ? new Date(savedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : null;
  const text = !userId ? (time ? `Salvo neste navegador às ${time}` : "Salvo só neste navegador")
    : sync === "saving" ? "Salvando na sua conta..." : sync === "error" ? "Não foi possível salvar na conta; seguimos salvando neste navegador"
    : sync === "offline" ? "Salvando neste navegador (a nuvem ainda não está pronta)" : time ? `Salvo na sua conta às ${time}` : "Sincronizado com a sua conta";
  return (
    <p className={`gx-sync is-${userId ? sync : "local"}`} role="status" aria-live="polite">
      <span className="gx-dot" aria-hidden />{text}
      {!userId && hasSb && <> · <Link href="/entrar?next=/gestao">Entre para guardar na nuvem</Link></>}
    </p>
  );
}

function Start({ mode, onPick }: { mode: Mode; onPick: (k: "exemplo" | "zero") => void }) {
  const what = mode === "empresa" ? "da sua empresa" : mode === "familia" ? "da sua família" : "do seu bolso";
  return (
    <div className="card gx-start">
      <h2>Vamos montar o raio-x {what}</h2>
      <p className="dim">Comece com um exemplo pronto para ver como funciona e troque pelos seus números, ou comece do zero. Os dados ficam no seu navegador e, se você entrar, na sua conta.</p>
      <div className="btn-row">
        <button type="button" className="btn btn-primary" onClick={() => onPick("exemplo")}>Começar com um exemplo</button>
        <button type="button" className="btn btn-ghost" onClick={() => onPick("zero")}>Começar do zero</button>
      </div>
    </div>
  );
}

/* ---------------- Espaço de trabalho ---------------- */

function Workspace({ mode, data, onChange, onReset }: {
  mode: Mode; data: WorkspaceData; onChange: (fn: (d: WorkspaceData) => WorkspaceData) => void; onReset: (k: "exemplo" | "zero") => void;
}) {
  const dx = useMemo(() => diagnose(mode, data), [mode, data]);
  const [picked, setPicked] = useState<string[]>([]);
  const chosen = dx.actions.filter((a) => picked.includes(a.id));
  const projected = useMemo(() => (chosen.length ? diagnose(mode, applyAll(data, chosen), false).score : null), [mode, data, chosen]);
  const empty = mode === "empresa" ? data.business.revenue <= 0 : data.incomes.every((i) => !i.amount);

  return (
    <div className="gx-grid">
      <div className="gx-edit">
        {mode === "empresa" ? <BusinessEditor data={data} onChange={onChange} /> : <HouseholdEditor mode={mode} data={data} onChange={onChange} dx={dx} />}
        <div className="gx-reset">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (confirm("Trocar os seus números pelo exemplo?")) onReset("exemplo"); }}>Carregar exemplo</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (confirm("Apagar todos os números deste modo?")) onReset("zero"); }}>Zerar tudo</button>
        </div>
      </div>

      <aside className="gx-side" aria-label="Diagnóstico">
        <div className="card gx-score">
          <span className="eyebrow">Índice <abbr title="Fix your pocket">FYP</abbr></span>
          {empty ? (
            <p className="dim gx-empty">Preencha {mode === "empresa" ? "o faturamento" : "a renda"} para calcular o índice.</p>
          ) : (
            <>
              <ScoreRing score={dx.score} projected={projected} />
              <p className="gx-grade" style={{ color: TONE[dx.grade] }}>{dx.grade}</p>
              {projected !== null && (
                <p className="gx-proj">Com {chosen.length} passo{chosen.length > 1 ? "s" : ""} do plano: <strong style={{ color: TONE[grade(projected)] }}>{projected}</strong> ({grade(projected)})</p>
              )}
              <ul className="gx-pillars">
                {dx.pillars.map((p) => (
                  <li key={p.id}>
                    <div className="gx-pl-head"><span>{p.label}</span><span className="gx-pl-val">{p.value}</span></div>
                    <div className="gx-pl-bar" aria-hidden><span style={{ width: `${(p.score / p.max) * 100}%` }} /></div>
                    <small className="dim">{p.hint} · {Math.round(p.score)}/{p.max}</small>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        {!empty && <Ratios mode={mode} data={data} dx={dx} />}
        {!empty && <Plan actions={dx.actions} picked={picked} onToggle={(id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
          onApply={(a) => { if (a.commit === null) return; onChange(a.commit ?? a.apply); setPicked((p) => p.filter((x) => x !== a.id)); }} />}
        <p className="gx-legal dim">Ferramenta educacional. Os cálculos são estimativas a partir dos números que você digitou e não são recomendação de produto financeiro.</p>
      </aside>
    </div>
  );
}

function ScoreRing({ score, projected }: { score: number; projected: number | null }) {
  const r = 52, c = 2 * Math.PI * r;
  const tone = TONE[grade(score)];
  return (
    <div className="gx-ring" role="img" aria-label={`Índice ${score} de 100${projected !== null ? `, projetado ${projected}` : ""}`}>
      <svg viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r={r} className="gx-ring-bg" />
        {projected !== null && <circle cx="60" cy="60" r={r} className="gx-ring-proj" strokeDasharray={`${(projected / 100) * c} ${c}`} />}
        <circle cx="60" cy="60" r={r} className="gx-ring-fg" style={{ stroke: tone }} strokeDasharray={`${(score / 100) * c} ${c}`} />
        {Array.from({ length: 20 }, (_, i) => {
          const a = (i / 20) * Math.PI * 2 - Math.PI / 2;
          return <line key={i} x1={60 + Math.cos(a) * 41} y1={60 + Math.sin(a) * 41} x2={60 + Math.cos(a) * 44} y2={60 + Math.sin(a) * 44} className="gx-tick" />;
        })}
      </svg>
      <div className="gx-ring-num"><Num value={score} fmt={(v) => String(Math.round(v))} /><small>/100</small></div>
    </div>
  );
}

function Plan({ actions, picked, onToggle, onApply }: { actions: Action[]; picked: string[]; onToggle: (id: string) => void; onApply: (a: Action) => void }) {
  if (!actions.length) return (
    <div className="card gx-plan"><h2 className="h3">Plano de conserto</h2><p className="dim">Nada urgente para consertar com esses números. Mantenha o ritmo e revise todo mês.</p></div>
  );
  return (
    <div className="card gx-plan">
      <h2 className="h3">Plano de conserto</h2>
      <p className="dim">Ordenado pelo quanto cada passo melhora o seu índice. Marque para simular; aplique quando decidir fazer.</p>
      <ol>
        {actions.map((a, i) => {
          const on = picked.includes(a.id);
          return (
            <li key={a.id} className={on ? "is-on" : ""}>
              <span className="gx-step" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
              <div>
                <strong className="gx-act">{a.title}</strong>
                <p className="dim">{a.detail}</p>
                <div className="gx-act-foot">
                  <span className="gx-chip">{a.impact}</span>
                  {(a.gain ?? 0) > 0 && <span className="gx-chip gx-gain">+{a.gain} pts</span>}
                  <label className="gx-sim"><input type="checkbox" checked={on} onChange={() => onToggle(a.id)} /> Simular</label>
                  {a.commit === null
                    ? <span className="dim gx-simonly">Leva alguns meses: atualize o valor guardado quando juntar</span>
                    : <button type="button" className="btn btn-ghost btn-sm" onClick={() => onApply(a)}>Aplicar nos números</button>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ---------------- Entradas ---------------- */

function MoneyIn(p: { value: number; onChange: (v: number) => void; label: string; suffix?: string; max?: number }) {
  return p.suffix ? <NumIn {...p} /> : <BrlIn {...p} />;
}
/** Valor em reais: formata como moeda já na digitação. */
function BrlIn({ value, onChange, label, max }: { value: number; onChange: (v: number) => void; label: string; max?: number }) {
  const money = useMoneyInput({ value, onChange: (v) => onChange(v ?? 0), min: 0, max: max ?? 1e10, step: 100 });
  return (
    <span className="gx-in">
      <span aria-hidden>R$</span>
      <input {...money} aria-label={label} placeholder="0,00" />
    </span>
  );
}
function NumIn({ value, onChange, label, suffix, max }: { value: number; onChange: (v: number) => void; label: string; suffix?: string; max?: number }) {
  const [text, setText] = useState(value ? String(value).replace(".", ",") : "");
  const last = useRef(value);
  useEffect(() => { if (value !== last.current) { last.current = value; setText(value ? String(value).replace(".", ",") : ""); } }, [value]);
  return (
    <span className="gx-in">
      {!suffix && <span aria-hidden>R$</span>}
      <input inputMode="decimal" aria-label={label} value={text} placeholder="0"
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d,.]/g, "");
          setText(raw);
          const n = raw.trim() === "" ? 0 : parseBR(raw);
          if (Number.isFinite(n)) { const v = Math.max(0, Math.min(max ?? 1e10, n)); last.current = v; onChange(v); }
        }} />
      {suffix && <span aria-hidden>{suffix}</span>}
    </span>
  );
}
function TextIn({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string }) {
  return <input className="gx-text" aria-label={label} value={value} maxLength={60} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}
function Del({ onClick, label }: { onClick: () => void; label: string }) {
  return <button type="button" className="gx-del" onClick={onClick} aria-label={label} title={label}><span aria-hidden>×</span></button>;
}
function Section({ title, total, children, onAdd, addLabel, note }: { title: string; total?: string; children: React.ReactNode; onAdd?: () => void; addLabel?: string; note?: React.ReactNode }) {
  const id = useId();
  return (
    <section className="card gx-sec" aria-labelledby={id}>
      <header><h2 id={id} className="h3">{title}</h2>{total && <span className="gx-total">{total}</span>}</header>
      {note && <p className="dim gx-note">{note}</p>}
      {children}
      {onAdd && <button type="button" className="gx-add" onClick={onAdd}>+ {addLabel}</button>}
    </section>
  );
}

type Edit = (fn: (d: WorkspaceData) => WorkspaceData) => void;
const patch = <T extends { id: string }>(list: T[], id: string, p: Partial<T>) => list.map((x) => (x.id === id ? { ...x, ...p } : x));

function HouseholdEditor({ mode, data, onChange, dx }: { mode: Mode; data: WorkspaceData; onChange: Edit; dx: Diagnosis }) {
  const t = dx.totals;
  const fam = mode === "familia";
  return (
    <>
      <Kpis items={[
        ["Renda", R$(t.income)], ["Gastos", R$(t.expenses)], ["Parcelas", R$(t.debtPay)],
        ["Sobra do mês", R$(t.leftover), t.leftover < 0 ? "down" : "up"],
        ...(fam && Number.isFinite(t.perCapita) ? [["Renda por pessoa", R$(t.perCapita)] as [string, string]] : []),
      ]} />
      {dx.split && <Split split={dx.split} />}

      {fam && (
        <Section title="Quem faz parte" onAdd={() => onChange((d) => ({ ...d, members: [...d.members, { id: uid(), name: "", role: "adulto" }] }))} addLabel="Adicionar pessoa"
          note="Cada dependente aumenta em 1 mês a reserva de emergência recomendada (até 12 meses).">
          <div className="gx-rows">
            {data.members.map((m) => (
              <div className="gx-row gx-row-2" key={m.id}>
                <TextIn label="Nome" value={m.name} placeholder="Nome ou apelido" onChange={(v) => onChange((d) => ({ ...d, members: patch(d.members, m.id, { name: v }) }))} />
                <select aria-label={`Papel de ${m.name || "pessoa"}`} value={m.role} onChange={(e) => onChange((d) => ({ ...d, members: patch(d.members, m.id, { role: e.target.value as "adulto" }) }))}>
                  <option value="adulto">Adulto</option><option value="jovem">Jovem</option><option value="dependente">Dependente</option>
                </select>
                <Del label={`Remover ${m.name || "pessoa"}`} onClick={() => onChange((d) => ({ ...d, members: d.members.filter((x) => x.id !== m.id) }))} />
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Renda do mês" total={R$(t.income)} onAdd={() => onChange((d) => ({ ...d, incomes: [...d.incomes, { id: uid(), label: "", amount: 0 }] }))} addLabel="Adicionar renda">
        <div className="gx-rows">
          {data.incomes.map((i) => (
            <div className={`gx-row ${fam ? "gx-row-3" : "gx-row-2"}`} key={i.id}>
              <TextIn label="Descrição da renda" value={i.label} placeholder="Salário, freela, aluguel..." onChange={(v) => onChange((d) => ({ ...d, incomes: patch(d.incomes, i.id, { label: v }) }))} />
              {fam && (
                <select aria-label={`De quem é ${i.label || "a renda"}`} value={i.member ?? ""} onChange={(e) => onChange((d) => ({ ...d, incomes: patch(d.incomes, i.id, { member: e.target.value || undefined }) }))}>
                  <option value="">Da casa</option>{data.members.map((m) => <option key={m.id} value={m.id}>{m.name || "Sem nome"}</option>)}
                </select>
              )}
              <MoneyIn label={`Valor de ${i.label || "renda"}`} value={i.amount} onChange={(v) => onChange((d) => ({ ...d, incomes: patch(d.incomes, i.id, { amount: v }) }))} />
              <Del label={`Remover ${i.label || "renda"}`} onClick={() => onChange((d) => ({ ...d, incomes: d.incomes.filter((x) => x.id !== i.id) }))} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Gastos do mês" total={R$(t.expenses)} onAdd={() => onChange((d) => ({ ...d, expenses: [...d.expenses, { id: uid(), label: "", amount: 0, category: "Outros", essential: false, fixed: false }] }))} addLabel="Adicionar gasto"
        note="Marque o que é essencial (não dá para cortar) e o que é fixo (mesmo valor todo mês).">
        <ExpenseRows data={data} onChange={onChange} cats={CATEGORIES as readonly string[]} />
        {dx.leaks.length > 0 && (
          <p className="gx-leak"><strong>Vazamentos:</strong> {dx.leaks.map((l) => l.label || "sem nome").join(", ")} somam {R$(dx.leaks.reduce((s, l) => s + l.yearly, 0))} por ano.</p>
        )}
        {dx.byCategory.length > 0 && <Bars items={dx.byCategory.slice(0, 6).map((c) => [c.category, c.amount])} total={t.expenses} />}
      </Section>

      <DebtRows data={data} onChange={onChange} />

      <Section title="Reserva de emergência" total={`${t.reserveMonths.toFixed(1).replace(".", ",")} meses`}
        note={`Recomendado: ${R$(t.reserveTarget)}, em aplicação de liquidez diária.`}>
        <div className="gx-row gx-row-1">
          <MoneyIn label="Quanto você já tem guardado" value={data.reserve} onChange={(v) => onChange((d) => ({ ...d, reserve: v }))} />
        </div>
        <div className="gx-pl-bar gx-res" aria-hidden><span style={{ width: `${Math.min(100, (data.reserve / Math.max(1, t.reserveTarget)) * 100)}%` }} /></div>
      </Section>

      <Section title={fam ? "Metas da família" : "Metas"} onAdd={() => onChange((d) => ({ ...d, goals: [...d.goals, { id: uid(), label: "", target: 0, saved: 0, months: 12 }] }))} addLabel="Adicionar meta">
        <div className="gx-rows">
          {data.goals.map((g) => {
            const need = g.months > 0 ? Math.max(0, g.target - g.saved) / g.months : NaN;
            return (
              <div className="gx-goal" key={g.id}>
                <div className="gx-row gx-row-goal">
                  <TextIn label="Nome da meta" value={g.label} placeholder="Viagem, carro, faculdade..." onChange={(v) => onChange((d) => ({ ...d, goals: patch(d.goals, g.id, { label: v }) }))} />
                  <MoneyIn label={`Valor da meta ${g.label}`} value={g.target} onChange={(v) => onChange((d) => ({ ...d, goals: patch(d.goals, g.id, { target: v }) }))} />
                  <MoneyIn label={`Já guardado para ${g.label}`} value={g.saved} onChange={(v) => onChange((d) => ({ ...d, goals: patch(d.goals, g.id, { saved: v }) }))} />
                  <MoneyIn label={`Prazo em meses de ${g.label}`} suffix="meses" max={600} value={g.months} onChange={(v) => onChange((d) => ({ ...d, goals: patch(d.goals, g.id, { months: Math.round(v) }) }))} />
                  <Del label={`Remover ${g.label || "meta"}`} onClick={() => onChange((d) => ({ ...d, goals: d.goals.filter((x) => x.id !== g.id) }))} />
                </div>
                <small className="dim">{g.target > 0 && Number.isFinite(need) ? `Guardar ${R$(need)} por mês · ${Math.round((g.saved / g.target) * 100)}% do caminho` : "Valor, já guardado e prazo em meses"}</small>
              </div>
            );
          })}
        </div>
      </Section>
    </>
  );
}

function ExpenseRows({ data, onChange, cats }: { data: WorkspaceData; onChange: Edit; cats: readonly string[] }) {
  return (
    <div className="gx-rows">
      {data.expenses.map((e) => (
        <div className="gx-row gx-row-exp" key={e.id}>
          <TextIn label="Descrição do gasto" value={e.label} placeholder="Descrição" onChange={(v) => onChange((d) => ({ ...d, expenses: patch(d.expenses, e.id, { label: v }) }))} />
          <select aria-label={`Categoria de ${e.label || "gasto"}`} value={e.category} onChange={(ev) => onChange((d) => ({ ...d, expenses: patch(d.expenses, e.id, { category: ev.target.value }) }))}>
            {(cats.includes(e.category) ? cats : [...cats, e.category]).map((c) => <option key={c}>{c}</option>)}
          </select>
          <MoneyIn label={`Valor de ${e.label || "gasto"}`} value={e.amount} onChange={(v) => onChange((d) => ({ ...d, expenses: patch(d.expenses, e.id, { amount: v }) }))} />
          <span className="gx-flags">
            <label><input type="checkbox" checked={e.essential} onChange={(ev) => onChange((d) => ({ ...d, expenses: patch(d.expenses, e.id, { essential: ev.target.checked }) }))} /> Essencial</label>
            <label><input type="checkbox" checked={e.fixed} onChange={(ev) => onChange((d) => ({ ...d, expenses: patch(d.expenses, e.id, { fixed: ev.target.checked }) }))} /> Fixo</label>
          </span>
          <Del label={`Remover ${e.label || "gasto"}`} onClick={() => onChange((d) => ({ ...d, expenses: d.expenses.filter((x) => x.id !== e.id) }))} />
        </div>
      ))}
    </div>
  );
}

function DebtRows({ data, onChange }: { data: WorkspaceData; onChange: Edit }) {
  const total = data.debts.reduce((s, x) => s + x.balance, 0);
  return (
    <Section title="Dívidas" total={total ? R$(total) : undefined} onAdd={() => onChange((d) => ({ ...d, debts: [...d.debts, { id: uid(), label: "", balance: 0, rate: 0, payment: 0 }] }))} addLabel="Adicionar dívida"
      note="Saldo devedor, juros ao mês e parcela. O rotativo do cartão e o cheque especial costumam passar de 8% ao mês.">
      <div className="gx-rows">
        {data.debts.map((x) => {
          const m = payoffMonths(x.balance, x.rate, x.payment);
          return (
            <div className="gx-goal" key={x.id}>
              <div className="gx-row gx-row-goal">
                <TextIn label="Nome da dívida" value={x.label} placeholder="Cartão, empréstimo..." onChange={(v) => onChange((d) => ({ ...d, debts: patch(d.debts, x.id, { label: v }) }))} />
                <MoneyIn label={`Saldo de ${x.label || "dívida"}`} value={x.balance} onChange={(v) => onChange((d) => ({ ...d, debts: patch(d.debts, x.id, { balance: v }) }))} />
                <MoneyIn label={`Juros ao mês de ${x.label || "dívida"}`} suffix="% a.m." max={100} value={x.rate} onChange={(v) => onChange((d) => ({ ...d, debts: patch(d.debts, x.id, { rate: v }) }))} />
                <MoneyIn label={`Parcela de ${x.label || "dívida"}`} value={x.payment} onChange={(v) => onChange((d) => ({ ...d, debts: patch(d.debts, x.id, { payment: v }) }))} />
                <Del label={`Remover ${x.label || "dívida"}`} onClick={() => onChange((d) => ({ ...d, debts: d.debts.filter((y) => y.id !== x.id) }))} />
              </div>
              <small className={m === Infinity ? "down" : "dim"}>
                {x.balance <= 0 ? "Sem saldo" : m === Infinity ? "A parcela não cobre nem os juros: a dívida cresce todo mês." : `Quita em ${m} meses · juros deste mês ${R$(x.balance * x.rate / 100)}`}
              </small>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function BusinessEditor({ data, onChange }: { data: WorkspaceData; onChange: Edit }) {
  const b = data.business;
  const dx = diagnose("empresa", data, false);
  const t = dx.totals;
  const setB = (p: Partial<WorkspaceData["business"]>) => onChange((d) => ({ ...d, business: { ...d.business, ...p } }));
  return (
    <>
      <Kpis items={[
        ["Faturamento", R$(t.revenue)], ["Ponto de equilíbrio", Number.isFinite(t.breakeven) ? R$(t.breakeven) : "margem negativa"],
        ["Lucro do mês", R$(t.profit), t.profit < 0 ? "down" : "up"], ["Margem", P(t.margin), t.margin < 0 ? "down" : "up"],
        ["Caixa", `${t.runway.toFixed(1).replace(".", ",")} meses`],
      ]} />
      <Section title="Números do negócio" note="Médias mensais. Custo variável e impostos em porcentagem do faturamento.">
        <div className="gx-biz">
          <label className="tf-label">Faturamento por mês<MoneyIn label="Faturamento por mês" value={b.revenue} onChange={(v) => setB({ revenue: v })} /></label>
          <label className="tf-label">Custo variável<MoneyIn label="Custo variável em porcentagem" suffix="%" max={100} value={b.variablePct} onChange={(v) => setB({ variablePct: v })} /></label>
          <label className="tf-label">Impostos sobre a venda<MoneyIn label="Impostos em porcentagem" suffix="%" max={100} value={b.taxPct} onChange={(v) => setB({ taxPct: v })} /></label>
          <label className="tf-label">Pró-labore (sua retirada)<MoneyIn label="Pró-labore" value={b.proLabore} onChange={(v) => setB({ proLabore: v })} /></label>
          <label className="tf-label">Dinheiro em caixa<MoneyIn label="Dinheiro em caixa" value={b.cash} onChange={(v) => setB({ cash: v })} /></label>
          <label className="tf-label">Prazo médio para receber<MoneyIn label="Prazo para receber em dias" suffix="dias" max={365} value={b.receivableDays} onChange={(v) => setB({ receivableDays: Math.round(v) })} /></label>
          <label className="tf-label">Prazo médio para pagar<MoneyIn label="Prazo para pagar em dias" suffix="dias" max={365} value={b.payableDays} onChange={(v) => setB({ payableDays: Math.round(v) })} /></label>
        </div>
        <label className="gx-check"><input type="checkbox" checked={b.mixesAccounts} onChange={(e) => setB({ mixesAccounts: e.target.checked })} /> Uso a mesma conta para gastos pessoais e da empresa</label>
      </Section>
      <Section title="Custos fixos" total={R$(t.fixed)} onAdd={() => onChange((d) => ({ ...d, expenses: [...d.expenses, { id: uid(), label: "", amount: 0, category: "Outros", essential: true, fixed: true }] }))} addLabel="Adicionar custo">
        <ExpenseRows data={data} onChange={onChange} cats={BUSINESS_CATEGORIES as readonly string[]} />
        {dx.byCategory.length > 0 && <Bars items={dx.byCategory.slice(0, 6).map((c) => [c.category, c.amount])} total={t.fixed} />}
      </Section>
      <DebtRows data={data} onChange={onChange} />
    </>
  );
}

function Kpis({ items }: { items: Array<[string, string, ("up" | "down")?]> }) {
  return (
    <dl className="gx-kpis">
      {items.map(([k, v, tone]) => <div key={k}><dt>{k}</dt><dd className={tone ?? ""}>{v}</dd></div>)}
    </dl>
  );
}

function Split({ split }: { split: NonNullable<Diagnosis["split"]> }) {
  const parts: Array<[string, number, number, string]> = [
    ["Necessidades", split.needs, 0.5, "var(--viz-1)"], ["Desejos", split.wants, 0.3, "var(--viz-3)"], ["Futuro", split.future, 0.2, "var(--good)"],
  ];
  const sum = Math.max(1, parts.reduce((s, p) => s + Math.max(0, p[1]), 0));
  return (
    <div className="card gx-split">
      <div className="gx-split-head"><h2 className="h3">Regra 50/30/20</h2><span className="dim">o seu dinheiro hoje × a referência</span></div>
      <div className="gx-split-bar" aria-hidden>
        {parts.map(([k, v, , c]) => <span key={k} style={{ width: `${(Math.max(0, v) / sum) * 100}%`, background: c }} />)}
      </div>
      <ul className="gx-split-legend">
        {parts.map(([k, v, ref, c]) => (
          <li key={k}><i style={{ background: c }} aria-hidden />{k}: <strong>{P(v)}</strong> <span className="dim">(ref. {P(ref)})</span></li>
        ))}
      </ul>
    </div>
  );
}

function Bars({ items, total }: { items: Array<[string, number]>; total: number }) {
  return (
    <ul className="gx-bars" aria-label="Maiores grupos de gasto">
      {items.map(([k, v]) => (
        <li key={k}><span>{k}</span><span className="gx-bars-track" aria-hidden><span style={{ width: `${(v / Math.max(1, items[0][1])) * 100}%` }} /></span><span>{R$(v)} <small className="dim">{P(v / Math.max(1, total))}</small></span></li>
      ))}
    </ul>
  );
}


/** Indicadores financeiros técnicos com fórmula e referência de mercado. */
function Ratios({ mode, data, dx }: { mode: Mode; data: WorkspaceData; dx: Diagnosis }) {
  const t = dx.totals;
  const brl = (v: number) => (Number.isFinite(v) ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—");
  const pc = (v: number, d = 1) => (Number.isFinite(v) ? `${(v * 100).toFixed(d).replace(".", ",")}%` : "—");
  const debts = data.debts.filter((x) => x.balance > 0);
  const bal = debts.reduce((s, x) => s + x.balance, 0);
  const wRate = bal > 0 ? debts.reduce((s, x) => s + x.balance * x.rate, 0) / bal / 100 : NaN; // % a.m. ponderada pelo saldo
  const wAnnual = Number.isFinite(wRate) ? Math.pow(1 + wRate, 12) - 1 : NaN;
  type R = { k: string; v: string; f: string; ref: string; tone: "good" | "mid" | "bad" | "na" };
  const band = (v: number, good: (x: number) => boolean, bad: (x: number) => boolean): R["tone"] => (!Number.isFinite(v) ? "na" : good(v) ? "good" : bad(v) ? "bad" : "mid");
  let rows: R[];
  if (mode === "empresa") {
    const b = data.business;
    const cm = 1 - b.variablePct / 100 - b.taxPct / 100;
    const safety = b.revenue > 0 && Number.isFinite(t.breakeven) ? (b.revenue - t.breakeven) / b.revenue : NaN;
    const dol = t.profit > 0 ? (b.revenue * cm) / t.profit : NaN; // grau de alavancagem operacional
    rows = [
      { k: "Margem de contribuição", v: pc(cm), f: "1 − custos variáveis % − impostos %", ref: "quanto sobra de cada venda para pagar a estrutura", tone: band(cm, (x) => x >= 0.4, (x) => x < 0.2) },
      { k: "Ponto de equilíbrio", v: brl(t.breakeven), f: "estrutura fixa ÷ margem de contribuição", ref: "faturamento mínimo para não ter prejuízo", tone: band(safety, (x) => x >= 0.2, (x) => x < 0) },
      { k: "Margem de segurança", v: pc(safety), f: "(faturamento − ponto de equilíbrio) ÷ faturamento", ref: "20% ou mais é confortável", tone: band(safety, (x) => x >= 0.2, (x) => x < 0.05) },
      { k: "Margem operacional", v: pc(t.margin), f: "lucro ÷ faturamento", ref: "positiva e estável ao longo dos meses", tone: band(t.margin, (x) => x >= 0.1, (x) => x < 0) },
      { k: "Alavancagem operacional (GAO)", v: Number.isFinite(dol) ? `${dol.toFixed(1).replace(".", ",")}x` : "—", f: "margem de contribuição total ÷ lucro", ref: "1% a mais de vendas muda o lucro em GAO%; acima de 5x é sensível", tone: band(dol, (x) => x <= 3, (x) => x > 5) },
      { k: "Fôlego de caixa", v: Number.isFinite(t.runway) ? `${t.runway.toFixed(1).replace(".", ",")} meses` : "—", f: "caixa ÷ estrutura mensal", ref: "3 meses ou mais", tone: band(t.runway, (x) => x >= 3, (x) => x < 1) },
      { k: "Ciclo financeiro", v: `${t.cycle} dias`, f: "prazo médio de recebimento − prazo médio de pagamento", ref: "quanto menor, menos capital de giro é preciso", tone: band(t.cycle, (x) => x <= 0, (x) => x > 30) },
      { k: "Custo médio das dívidas", v: Number.isFinite(wRate) ? `${pc(wRate, 2)} a.m. (${pc(wAnnual)} a.a.)` : "sem dívidas", f: "média das taxas ponderada pelo saldo", ref: "compare com a margem operacional e o CDI", tone: band(wRate, (x) => x < 0.015, (x) => x >= 0.03) },
    ];
  } else {
    const nw = data.reserve + data.goals.reduce((s, g) => s + g.saved, 0) - t.debtBal;
    rows = [
      { k: "Taxa de poupança", v: pc(t.savingsRate), f: "(renda − despesas − parcelas) ÷ renda", ref: "20% ou mais (regra 50/30/20)", tone: band(t.savingsRate, (x) => x >= 0.2, (x) => x < 0.05) },
      { k: "Comprometimento com dívidas", v: pc(t.income > 0 ? t.debtPay / t.income : NaN), f: "parcelas ÷ renda", ref: "o Banco Central acompanha esse indicador; acima de 30% é risco", tone: band(t.income > 0 ? t.debtPay / t.income : NaN, (x) => x <= 0.15, (x) => x > 0.3) },
      { k: "Custos fixos sobre a renda", v: pc(t.income > 0 ? t.fixed / t.income : NaN), f: "despesas fixas ÷ renda", ref: "até 50% dá flexibilidade", tone: band(t.income > 0 ? t.fixed / t.income : NaN, (x) => x <= 0.5, (x) => x > 0.7) },
      { k: "Cobertura da reserva", v: Number.isFinite(t.reserveMonths) ? `${t.reserveMonths.toFixed(1).replace(".", ",")} meses` : "—", f: "reserva ÷ (despesas essenciais + parcelas)", ref: "6 meses ou mais", tone: band(t.reserveMonths, (x) => x >= 6, (x) => x < 3) },
      { k: "Custo médio das dívidas", v: Number.isFinite(wRate) ? `${pc(wRate, 2)} a.m. (${pc(wAnnual)} a.a.)` : "sem dívidas", f: "média das taxas ponderada pelo saldo", ref: "acima do CDI, quitar rende mais que investir", tone: band(wRate, (x) => x < 0.015, (x) => x >= 0.04) },
      { k: "Dívida sobre renda anual", v: pc(t.income > 0 ? t.debtBal / (t.income * 12) : NaN), f: "saldo devedor ÷ (renda × 12)", ref: "excluindo financiamento imobiliário, até 30%", tone: band(t.income > 0 ? t.debtBal / (t.income * 12) : NaN, (x) => x <= 0.3, (x) => x > 0.6) },
      { k: "Patrimônio líquido informado", v: brl(nw), f: "reserva + guardado nas metas − dívidas", ref: "deve crescer mês a mês", tone: band(nw, (x) => x > 0, (x) => x < 0) },
    ];
  }
  return (
    <details className="card gx-ratios" open>
      <summary><span className="eyebrow">Painel técnico</span> Indicadores financeiros</summary>
      <dl>
        {rows.map((r) => (
          <div key={r.k} className={`gx-ratio is-${r.tone}`}>
            <dt>{r.k}</dt>
            <dd><i aria-hidden />{r.v}</dd>
            <small><code>{r.f}</code> · {r.ref}</small>
          </div>
        ))}
      </dl>
    </details>
  );
}
