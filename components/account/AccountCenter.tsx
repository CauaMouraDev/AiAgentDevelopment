"use client";

import type { SupabaseClient, User, UserIdentity } from "@supabase/supabase-js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { authError } from "@/components/auth/authErrors";
import { deleteProfile, loadProfile, type SavedProfile } from "@/lib/investorProfile";
import { PROFILES } from "@/lib/portfolio";
import { fmtBRL } from "@/lib/format";
import { Avatar, avatarOf } from "./Avatar";
import { useProviders } from "@/lib/supabase/providers";

type Mode = "pessoal" | "familia" | "empresa";
type Profile = {
  full_name: string | null; display_name: string | null; phone: string | null; city: string | null; state: string | null;
  email: string | null; provider: string | null; created_at: string; terms_version: string | null; avatar_url: string | null;
  default_mode: Mode | null; email_tips: boolean; marketing_opt_in: boolean; reduce_motion: boolean;
};
type Msg = { ok: boolean; text: string } | null;

const BASIC = "full_name,email,provider,created_at,terms_version,avatar_url,marketing_opt_in";
const EXTRA = "display_name,phone,city,state,default_mode,email_tips,reduce_motion";
const PROVIDER: Record<string, string> = { email: "E-mail e senha", google: "Google", apple: "Apple" };
const MODES: Array<{ id: Mode; label: string; hint: string }> = [
  { id: "pessoal", label: "Pessoal", hint: "Seu dinheiro" },
  { id: "familia", label: "Família", hint: "A casa toda" },
  { id: "empresa", label: "Empresa", hint: "MEI ou PME" },
];
const UF = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
const TABS = [
  { id: "perfil", label: "Perfil" },
  { id: "seguranca", label: "Segurança" },
  { id: "preferencias", label: "Preferências" },
  { id: "privacidade", label: "Privacidade e dados" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Formata telefone brasileiro enquanto a pessoa digita: (11) 91234-5678 */
function maskPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Recorta no centro, reduz para 512 px e regrava como WebP (o que também descarta EXIF e localização da foto). */
async function prepareAvatar(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height), size = Math.min(512, s);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
  bmp.close?.();
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.86));
  if (blob && blob.type === "image/webp") return blob;
  const png = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png")); // navegadores sem WebP
  if (!png) throw new Error("encode");
  return png;
}

function completeness(p: Profile | null, user: User) {
  const checks = [Boolean(p?.full_name), Boolean(avatarOf(user)), Boolean(p?.phone), Boolean(p?.city && p?.state), Boolean(p?.default_mode), Boolean(user.email_confirmed_at)];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

export function AccountCenter() {
  const router = useRouter();
  const supabase = supabaseBrowser();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [extended, setExtended] = useState(true); // false quando a atualização 003 do banco ainda não rodou
  const [tab, setTab] = useState<Tab>("perfil");
  const tabsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const base = useId();

  const refreshUser = useCallback(async () => {
    if (!supabase) return null;
    const { data } = await supabase.auth.getUser();
    setUser(data.user);
    return data.user;
  }, [supabase]);

  useEffect(() => {
    if (!supabase) { router.replace("/entrar?next=/conta"); return; }
    (async () => {
      const u = await refreshUser();
      if (!u) { router.replace("/entrar?next=/conta"); return; }
      let res = await supabase.from("profiles").select(`${BASIC},${EXTRA}`).eq("id", u.id).maybeSingle();
      if (res.error) { setExtended(false); res = await supabase.from("profiles").select(BASIC).eq("id", u.id).maybeSingle(); }
      const p = (res.data ?? null) as Profile | null;
      // Aceite dos termos dado na tela de login antes de ir ao Google/Apple
      let pending: string | null = null;
      try { pending = localStorage.getItem("mx-terms-pending"); localStorage.removeItem("mx-terms-pending"); } catch {}
      if (p && !p.terms_version && pending) {
        await supabase.from("profiles").update({ terms_version: pending, terms_accepted_at: new Date().toISOString() }).eq("id", u.id);
        p.terms_version = pending;
      }
      if (p?.reduce_motion) { try { localStorage.setItem("mx-motion", "off"); document.documentElement.dataset.motion = "off"; } catch {} }
      setProfile(p);
      setLoaded(true);
    })();
  }, [supabase, router, refreshUser]);

  useEffect(() => {
    const fromHash = () => { const h = location.hash.slice(1); if (TABS.some((t) => t.id === h)) setTab(h as Tab); };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  function pick(t: Tab, focus = false) {
    setTab(t);
    history.replaceState(null, "", `#${t}`);
    if (focus) tabsRef.current[TABS.findIndex((x) => x.id === t)]?.focus();
  }
  function onTabKey(e: React.KeyboardEvent, i: number) {
    const n = TABS.length;
    const j = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % n : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i - 1 + n) % n
      : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    pick(TABS[j].id, true);
  }

  if (!user || !supabase || !loaded) return <div className="acc-shell" aria-busy="true"><div className="card acc-loading"><p className="dim">Carregando sua conta...</p></div></div>;

  const patchProfile = (p: Partial<Profile>) => setProfile((cur) => (cur ? { ...cur, ...p } : (p as Profile)));
  const done = completeness(profile, user);
  const name = profile?.display_name || profile?.full_name || (user.user_metadata?.full_name as string) || user.email?.split("@")[0] || "Você";
  const since = new Date(profile?.created_at ?? user.created_at).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  return (
    <div className="acc-shell">
      <aside className="card acc-side" aria-label="Resumo da conta">
        <Avatar user={user} name={profile?.full_name || name} size={96} />
        <h1 className="acc-name">{name}</h1>
        <p className="dim acc-mail">{user.email}</p>
        <p className="acc-since">Membro desde {since}</p>
        <div className="acc-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={done} aria-label="Perfil completo">
          <div className="acc-meter-head"><span>Perfil completo</span><strong>{done}%</strong></div>
          <div className="acc-meter-bar"><span style={{ width: `${done}%` }} /></div>
        </div>
        <Link href="/gestao" className="btn btn-primary acc-cta">Abrir modo de gestão</Link>
        <SignOut supabase={supabase} />
      </aside>

      <div className="acc-main">
        <div role="tablist" aria-label="Seções da conta" className="acc-tabs">
          {TABS.map((t, i) => (
            <button key={t.id} ref={(el) => { tabsRef.current[i] = el; }} role="tab" id={`${base}-t-${t.id}`} aria-controls={`${base}-p-${t.id}`}
              aria-selected={tab === t.id} tabIndex={tab === t.id ? 0 : -1} className="acc-tab" onClick={() => pick(t.id)} onKeyDown={(e) => onTabKey(e, i)}>
              {t.label}
            </button>
          ))}
        </div>
        {TABS.map((t) => (
          <section key={t.id} role="tabpanel" id={`${base}-p-${t.id}`} aria-labelledby={`${base}-t-${t.id}`} hidden={tab !== t.id} tabIndex={0} className="acc-panel">
            {tab === t.id && t.id === "perfil" && <ProfileTab supabase={supabase} user={user} profile={profile} extended={extended} onUser={refreshUser} onProfile={patchProfile} />}
            {tab === t.id && t.id === "seguranca" && <SecurityTab supabase={supabase} user={user} onUser={refreshUser} />}
            {tab === t.id && t.id === "preferencias" && <PrefsTab supabase={supabase} user={user} profile={profile} extended={extended} onProfile={patchProfile} />}
            {tab === t.id && t.id === "privacidade" && <PrivacyTab supabase={supabase} user={user} profile={profile} />}
          </section>
        ))}
      </div>
    </div>
  );
}

function Status({ msg }: { msg: Msg }) {
  return <p role="status" aria-live="polite" className={`auth-msg ${msg ? (msg.ok ? "up" : "down") : "sr-only"}`}>{msg?.text ?? ""}</p>;
}

function SignOut({ supabase }: { supabase: SupabaseClient }) {
  const router = useRouter();
  return (
    <button type="button" className="btn btn-ghost acc-cta" onClick={async () => { await supabase.auth.signOut(); router.replace("/"); router.refresh(); }}>
      Sair
    </button>
  );
}

/* ---------------- Perfil ---------------- */

function ProfileTab({ supabase, user, profile, extended, onUser, onProfile }: {
  supabase: SupabaseClient; user: User; profile: Profile | null; extended: boolean;
  onUser: () => Promise<User | null>; onProfile: (p: Partial<Profile>) => void;
}) {
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    full_name: profile?.full_name ?? (user.user_metadata?.full_name as string) ?? "",
    display_name: profile?.display_name ?? "", phone: profile?.phone ?? "", city: profile?.city ?? "", state: profile?.state ?? "",
  });
  const [msg, setMsg] = useState<Msg>(null);
  const [photoMsg, setPhotoMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [inv, setInv] = useState<SavedProfile | null | undefined>(undefined);
  useEffect(() => { loadProfile(supabase, user.id).then(setInv).catch(() => setInv(null)); }, [supabase, user.id]);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: k === "phone" ? maskPhone(e.target.value) : e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const clean = {
      full_name: form.full_name.trim().slice(0, 80) || null,
      ...(extended ? {
        display_name: form.display_name.trim().slice(0, 40) || null, phone: form.phone.trim().slice(0, 20) || null,
        city: form.city.trim().slice(0, 60) || null, state: form.state || null,
      } : {}),
    };
    const { error } = await supabase.from("profiles").update({ ...clean, updated_at: new Date().toISOString() }).eq("id", user.id);
    if (!error && clean.full_name) await supabase.auth.updateUser({ data: { full_name: clean.full_name } });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: authError(error.message) }); return; }
    onProfile(clean as Partial<Profile>);
    setMsg({ ok: true, text: "Perfil salvo." });
  }

  async function clearOld(keep?: string) {
    const { data } = await supabase.storage.from("avatars").list(user.id, { limit: 100 });
    const old = (data ?? []).map((f) => `${user.id}/${f.name}`).filter((p) => p !== keep);
    if (old.length) await supabase.storage.from("avatars").remove(old);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/^image\/(jpeg|png|webp|heic|heif|gif|avif)$/.test(f.type)) { setPhotoMsg({ ok: false, text: "Escolha uma imagem JPG, PNG ou WebP." }); return; }
    if (f.size > 15 * 1024 * 1024) { setPhotoMsg({ ok: false, text: "Imagem muito grande. Use uma de até 15 MB." }); return; }
    setUploading(true);
    setPhotoMsg({ ok: true, text: "Preparando a foto..." });
    try {
      const blob = await prepareAvatar(f);
      const ext = blob.type === "image/webp" ? "webp" : "png";
      const path = `${user.id}/avatar-${Date.now()}.${ext}`;
      const up = await supabase.storage.from("avatars").upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
      if (up.error) throw up.error;
      const url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      await supabase.auth.updateUser({ data: { mx_avatar: url } });
      await supabase.from("profiles").update({ avatar_url: url, updated_at: new Date().toISOString() }).eq("id", user.id);
      await clearOld(path);
      onProfile({ avatar_url: url });
      await onUser();
      setPhotoMsg({ ok: true, text: "Foto atualizada." });
    } catch (err) {
      const m = String((err as { message?: string })?.message ?? err).toLowerCase();
      setPhotoMsg({ ok: false, text: m.includes("bucket") ? "O armazenamento de fotos ainda não foi ativado no servidor. Tente mais tarde." : m.includes("canvas") || m.includes("decode") || m.includes("encode") || m.includes("source")
        ? "Não consegui ler essa imagem. Tente outra em JPG ou PNG." : "Não foi possível enviar a foto agora." });
    }
    setUploading(false);
  }

  async function removePhoto() {
    setUploading(true);
    await clearOld().catch(() => {});
    await supabase.auth.updateUser({ data: { mx_avatar: "" } });
    await supabase.from("profiles").update({ avatar_url: null }).eq("id", user.id);
    onProfile({ avatar_url: null });
    await onUser();
    setUploading(false);
    setPhotoMsg({ ok: true, text: "Foto removida." });
  }

  const hasCustom = Boolean(user.user_metadata?.mx_avatar);
  return (
    <>
      <div className="acc-block">
        <h2 className="h3">Foto de perfil</h2>
        <div className="acc-photo">
          <Avatar user={user} name={form.full_name} size={72} />
          <div>
            <p className="dim">JPG, PNG ou WebP. Recortamos no centro, reduzimos para 512 px e removemos os dados de localização da foto antes de enviar.</p>
            <div className="btn-row">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => file.current?.click()} disabled={uploading} aria-describedby={`${id}-ph`}>
                {uploading ? "Enviando..." : avatarOf(user) ? "Trocar foto" : "Enviar foto"}
              </button>
              {hasCustom && <button type="button" className="btn btn-ghost btn-sm" onClick={removePhoto} disabled={uploading}>Remover</button>}
            </div>
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden onChange={onFile} aria-label="Escolher foto de perfil" />
            <div id={`${id}-ph`}><Status msg={photoMsg} /></div>
          </div>
        </div>
      </div>

      <form className="acc-block" onSubmit={save}>
        <h2 className="h3">Dados pessoais</h2>
        {!extended && <p className="acc-note">Alguns campos aparecem depois da próxima atualização do servidor. Por enquanto, dá para salvar o nome.</p>}
        <div className="acc-grid">
          <div className="field"><label htmlFor={`${id}-n`}>Nome completo</label>
            <input id={`${id}-n`} autoComplete="name" value={form.full_name} maxLength={80} onChange={set("full_name")} /></div>
          {extended && <>
            <div className="field"><label htmlFor={`${id}-d`}>Como prefere ser chamado(a)</label>
              <input id={`${id}-d`} autoComplete="nickname" value={form.display_name} maxLength={40} onChange={set("display_name")} /></div>
            <div className="field"><label htmlFor={`${id}-p`}>Celular <span className="dim">(opcional)</span></label>
              <input id={`${id}-p`} type="tel" inputMode="tel" autoComplete="tel-national" value={form.phone} maxLength={16} placeholder="(11) 91234-5678" onChange={set("phone")} /></div>
            <div className="acc-grid acc-grid-city">
              <div className="field"><label htmlFor={`${id}-c`}>Cidade <span className="dim">(opcional)</span></label>
                <input id={`${id}-c`} autoComplete="address-level2" value={form.city} maxLength={60} onChange={set("city")} /></div>
              <div className="field"><label htmlFor={`${id}-u`}>UF</label>
                <select id={`${id}-u`} autoComplete="address-level1" value={form.state} onChange={set("state")}>
                  <option value="">—</option>{UF.map((u) => <option key={u}>{u}</option>)}
                </select></div>
            </div>
          </>}
        </div>
        <p className="dim acc-why">Usamos estes dados só para personalizar sua conta. Não vendemos nem compartilhamos com anunciantes.</p>
        <button className="btn btn-primary" disabled={busy}>{busy ? "Salvando..." : "Salvar perfil"}</button>
        <Status msg={msg} />
      </form>

      <div className="acc-block">
        <h2 className="h3">Meu perfil de investidor</h2>
        {inv === undefined ? <p className="dim">Carregando...</p> : inv ? (
          <>
            <dl className="acc-info">
              <div><dt>Perfil</dt><dd>{PROFILES.find((p) => p.id === inv.profile)?.label ?? inv.profile} ({inv.score}/100)</dd></div>
              <div><dt>Objetivo</dt><dd>{["Segurança / reserva", "Comprar um bem", "Renda passiva", "Aposentadoria", "Crescimento"][inv.answers.objetivo]} em {inv.answers.prazo} anos</dd></div>
              <div><dt>Renda / gastos</dt><dd>{fmtBRL(inv.answers.renda)} / {fmtBRL(inv.answers.gastos)} por mês</dd></div>
              <div><dt>Atualizado</dt><dd>{new Date(inv.updated_at).toLocaleDateString("pt-BR")}</dd></div>
            </dl>
            <Link className="btn btn-ghost btn-sm" href="/carteira">Ver ou refazer o estudo</Link>
          </>
        ) : (
          <p className="dim">Você ainda não salvou um estudo. <Link href="/carteira">Monte sua carteira</Link> e clique em “Salvar na minha conta”.</p>
        )}
      </div>
    </>
  );
}

/* ---------------- Segurança ---------------- */

const LINKABLE = [{ id: "google", label: "Google" }, { id: "apple", label: "Apple" }] as const;

function SecurityTab({ supabase, user, onUser }: { supabase: SupabaseClient; user: User; onUser: () => Promise<User | null> }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState({ a: "", b: "" });
  const [show, setShow] = useState(false);
  const [mEmail, setMEmail] = useState<Msg>(null);
  const [mPw, setMPw] = useState<Msg>(null);
  const [mLink, setMLink] = useState<Msg>(null);
  const [mOut, setMOut] = useState<Msg>(null);
  const [ids, setIds] = useState<UserIdentity[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { supabase.auth.getUserIdentities().then(({ data }) => setIds(data?.identities ?? user.identities ?? [])); }, [supabase, user]);
  const hasPassword = (ids ?? user.identities ?? []).some((i) => i.provider === "email");
  const live = useProviders();

  async function changeEmail(e: React.FormEvent) {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { setMEmail({ ok: false, text: "Digite um e-mail válido." }); return; }
    if (v === user.email) { setMEmail({ ok: false, text: "Esse já é o seu e-mail." }); return; }
    setBusy("email");
    const { error } = await supabase.auth.updateUser({ email: v }, { emailRedirectTo: `${location.origin}/auth/callback?next=/conta%23seguranca` });
    setBusy(null);
    setMEmail(error ? { ok: false, text: authError(error.message) } : { ok: true, text: `Enviamos um link de confirmação para ${v}. A troca vale depois que você confirmar.` });
    if (!error) setEmail("");
  }

  const strength = (() => {
    const s = pw.a;
    let n = 0;
    if (s.length >= 8) n++; if (s.length >= 12) n++; if (/[a-z]/.test(s) && /[A-Z]/.test(s)) n++; if (/\d/.test(s)) n++; if (/[^A-Za-z0-9]/.test(s)) n++;
    return n;
  })();
  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    if (pw.a.length < 8 || !/[A-Za-z]/.test(pw.a) || !/\d/.test(pw.a)) { setMPw({ ok: false, text: "Use pelo menos 8 caracteres, com letras e números." }); return; }
    if (pw.a !== pw.b) { setMPw({ ok: false, text: "As senhas não são iguais." }); return; }
    setBusy("pw");
    const { error } = await supabase.auth.updateUser({ password: pw.a });
    setBusy(null);
    const m = error?.message.toLowerCase() ?? "";
    setMPw(error ? { ok: false, text: m.includes("reauth") || m.includes("recent") ? "Por segurança, saia e entre de novo antes de trocar a senha." : authError(error.message) }
      : { ok: true, text: hasPassword ? "Senha alterada." : "Senha criada. Agora você também pode entrar com e-mail e senha." });
    if (!error) { setPw({ a: "", b: "" }); onUser(); }
  }

  async function link(provider: "google" | "apple") {
    setBusy(provider);
    const { error } = await supabase.auth.linkIdentity({ provider, options: { redirectTo: `${location.origin}/auth/callback?next=/conta%23seguranca` } });
    setBusy(null);
    if (error) {
      const m = error.message.toLowerCase();
      setMLink({ ok: false, text: m.includes("manual linking") ? "A conexão de contas ainda não foi liberada no servidor." : authError(error.message) });
    }
  }
  async function unlink(identity: UserIdentity) {
    if ((ids?.length ?? 0) < 2) { setMLink({ ok: false, text: "Mantenha pelo menos uma forma de entrar." }); return; }
    setBusy(identity.provider);
    const { error } = await supabase.auth.unlinkIdentity(identity);
    setBusy(null);
    if (error) { setMLink({ ok: false, text: authError(error.message) }); return; }
    setIds((cur) => (cur ?? []).filter((i) => i.identity_id !== identity.identity_id));
    setMLink({ ok: true, text: `${PROVIDER[identity.provider] ?? identity.provider} desconectado.` });
  }

  async function outEverywhere() {
    setBusy("out");
    const { error } = await supabase.auth.signOut({ scope: "others" });
    setBusy(null);
    setMOut(error ? { ok: false, text: authError(error.message) } : { ok: true, text: "Pronto: as outras sessões foram encerradas. Este aparelho continua conectado." });
  }

  const last = user.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short" }) : "—";
  return (
    <>
      <div className="acc-block">
        <h2 className="h3">Formas de entrar</h2>
        <ul className="acc-ids">
          <li>
            <span className="acc-id-name">E-mail e senha</span>
            <span className={`acc-pill ${hasPassword ? "on" : ""}`}>{hasPassword ? "Ativo" : "Sem senha"}</span>
          </li>
          {LINKABLE.map((p) => {
            const found = ids?.find((i) => i.provider === p.id);
            return (
              <li key={p.id}>
                <span className="acc-id-name">{p.label}{found?.identity_data?.email ? <small className="dim"> · {String(found.identity_data.email)}</small> : null}</span>
                {ids === null ? <span className="dim">...</span> : found ? (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => unlink(found)} disabled={busy !== null}>Desconectar</button>
                ) : (
                  live && !live[p.id] ? <span className="acc-pill">Em breve</span> :
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => link(p.id)} disabled={busy !== null}>Conectar</button>
                )}
              </li>
            );
          })}
        </ul>
        <Status msg={mLink} />
      </div>

      <form className="acc-block" onSubmit={changeEmail}>
        <h2 className="h3">E-mail</h2>
        <p className="dim">Atual: <strong className="acc-strong">{user.email}</strong>{user.new_email ? ` · aguardando confirmação de ${user.new_email}` : ""}</p>
        <div className="acc-inline">
          <div className="field"><label htmlFor={`${id}-e`}>Novo e-mail</label>
            <input id={`${id}-e`} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} /></div>
          <button className="btn btn-primary" disabled={busy === "email" || !email}>{busy === "email" ? "Enviando..." : "Trocar e-mail"}</button>
        </div>
        <Status msg={mEmail} />
      </form>

      <form className="acc-block" onSubmit={changePw}>
        <h2 className="h3">{hasPassword ? "Trocar senha" : "Criar uma senha"}</h2>
        <div className="acc-grid">
          <div className="field"><label htmlFor={`${id}-p1`}>Nova senha</label>
            <input id={`${id}-p1`} type={show ? "text" : "password"} autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} aria-describedby={`${id}-ps`} maxLength={72} /></div>
          <div className="field"><label htmlFor={`${id}-p2`}>Repita a senha</label>
            <input id={`${id}-p2`} type={show ? "text" : "password"} autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} maxLength={72} /></div>
        </div>
        <div className="acc-strength" id={`${id}-ps`} aria-live="polite">
          <span className="acc-strength-bar" data-n={pw.a ? strength : 0}><i /><i /><i /><i /><i /></span>
          <span className="dim">{!pw.a ? "Mínimo de 8 caracteres, com letras e números" : ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte", "Excelente"][strength]}</span>
        </div>
        <label className="acc-check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Mostrar senha</label>
        <button className="btn btn-primary" disabled={busy === "pw" || !pw.a}>{busy === "pw" ? "Salvando..." : hasPassword ? "Trocar senha" : "Criar senha"}</button>
        <Status msg={mPw} />
      </form>

      <div className="acc-block">
        <h2 className="h3">Sessões</h2>
        <dl className="acc-info"><div><dt>Último acesso</dt><dd>{last}</dd></div></dl>
        <p className="dim">Esqueceu a conta aberta em outro computador ou celular? Encerre todas as outras sessões.</p>
        <button type="button" className="btn btn-ghost" onClick={outEverywhere} disabled={busy === "out"}>Sair dos outros aparelhos</button>
        <Status msg={mOut} />
      </div>
    </>
  );
}

/* ---------------- Preferências ---------------- */

function PrefsTab({ supabase, user, profile, extended, onProfile }: {
  supabase: SupabaseClient; user: User; profile: Profile | null; extended: boolean; onProfile: (p: Partial<Profile>) => void;
}) {
  const [msg, setMsg] = useState<Msg>(null);
  const mode = profile?.default_mode ?? null;

  async function save(p: Partial<Profile>, label: string) {
    onProfile(p);
    const { error } = await supabase.from("profiles").update({ ...p, updated_at: new Date().toISOString() }).eq("id", user.id);
    setMsg(error ? { ok: false, text: "Não foi possível salvar agora." } : { ok: true, text: label });
  }
  function motion(off: boolean) {
    try {
      if (off) localStorage.setItem("mx-motion", "off"); else localStorage.removeItem("mx-motion");
      if (off) document.documentElement.dataset.motion = "off"; else delete document.documentElement.dataset.motion;
      window.dispatchEvent(new Event("mx-motion"));
    } catch {}
    if (extended) save({ reduce_motion: off }, off ? "Animações reduzidas em todos os seus aparelhos." : "Animações ativadas.");
  }

  return (
    <>
      {!extended && <p className="acc-note">Algumas preferências aparecem depois da próxima atualização do servidor.</p>}
      {extended && (
        <div className="acc-block">
          <h2 className="h3">Modo de gestão padrão</h2>
          <p className="dim">Qual bolso você quer ver primeiro ao abrir a gestão?</p>
          <div className="acc-modes" role="radiogroup" aria-label="Modo de gestão padrão">
            {MODES.map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className="acc-mode" onClick={() => save({ default_mode: m.id }, `Modo ${m.label} definido como padrão.`)}>
                <strong>{m.label}</strong><span className="dim">{m.hint}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="acc-block">
        <h2 className="h3">Comunicação</h2>
        <Toggle label="Novidades da Monixing por e-mail" hint="Lançamentos e mudanças importantes. Você pode sair a qualquer momento."
          checked={Boolean(profile?.marketing_opt_in)} onChange={(v) => save({ marketing_opt_in: v }, v ? "Inscrição confirmada." : "Você não vai mais receber novidades.")} />
        {extended && <Toggle label="Dicas de educação financeira" hint="Um resumo curto com conceitos e lembretes. Sem recomendação de produto."
          checked={Boolean(profile?.email_tips)} onChange={(v) => save({ email_tips: v }, v ? "Dicas ativadas." : "Dicas desativadas.")} />}
      </div>
      <div className="acc-block">
        <h2 className="h3">Acessibilidade</h2>
        <Toggle label="Reduzir animações" hint="Desliga efeitos de movimento do site, também nos seus outros aparelhos."
          checked={Boolean(profile?.reduce_motion) || (typeof document !== "undefined" && document.documentElement.dataset.motion === "off")} onChange={(v) => { onProfile({ reduce_motion: v }); motion(v); }} />
      </div>
      <Status msg={msg} />
    </>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="acc-toggle">
      <div><span id={`${id}-l`} className="acc-toggle-label">{label}</span><span id={`${id}-h`} className="dim">{hint}</span></div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-l`} aria-describedby={`${id}-h`} className="acc-switch" onClick={() => onChange(!checked)}>
        <span />
      </button>
    </div>
  );
}

/* ---------------- Privacidade e dados ---------------- */

function PrivacyTab({ supabase, user, profile }: { supabase: SupabaseClient; user: User; profile: Profile | null }) {
  const router = useRouter();
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState("");

  async function exportData() {
    setBusy(true);
    const [inv, ws, p] = await Promise.all([
      supabase.from("investor_profiles").select("*").eq("user_id", user.id),
      supabase.from("workspaces").select("id,mode,name,data,created_at,updated_at").eq("owner_id", user.id),
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    ]);
    const out = {
      exportado_em: new Date().toISOString(),
      base_legal: "LGPD, art. 18, II e V (acesso e portabilidade)",
      conta: { id: user.id, email: user.email, criada_em: user.created_at, ultimo_acesso: user.last_sign_in_at,
        formas_de_entrar: (user.identities ?? []).map((i) => i.provider) },
      perfil: p.data ?? profile,
      perfil_de_investidor: inv.data ?? [],
      espacos_de_gestao: ws.data ?? [],
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `monixing-meus-dados-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setBusy(false);
    setMsg({ ok: true, text: "Arquivo com os seus dados baixado." });
  }

  async function wipe(what: "inv" | "ws") {
    setBusy(true);
    const { error } = what === "inv" ? await deleteProfile(supabase, user.id) : await supabase.from("workspaces").delete().eq("owner_id", user.id);
    if (what === "ws") { try { Object.keys(localStorage).filter((k) => k.startsWith("mx-gestao")).forEach((k) => localStorage.removeItem(k)); } catch {} }
    setBusy(false);
    setMsg(error ? { ok: false, text: "Não foi possível apagar agora." } : { ok: true, text: what === "inv" ? "Perfil de investidor apagado." : "Espaços de gestão apagados." });
  }

  async function removeAccount() {
    setBusy(true);
    const res = await fetch("/api/conta/excluir", { method: "POST" }).catch(() => null);
    if (res?.ok) { await supabase.auth.signOut(); router.replace("/?conta=excluida"); return; }
    setBusy(false);
    const data = await res?.json().catch(() => null);
    setMsg({ ok: false, text: data?.error ?? "Não foi possível excluir agora. Tente novamente." });
  }

  return (
    <>
      <div className="acc-block">
        <h2 className="h3">O que guardamos</h2>
        <ul className="acc-list">
          <li><strong>Conta:</strong> e-mail, forma de entrar e datas de acesso.</li>
          <li><strong>Perfil:</strong> nome, foto e os campos opcionais que você preencheu.</li>
          <li><strong>Estudos:</strong> o perfil de investidor e os espaços de gestão que você salvou.</li>
          <li><strong>Não guardamos</strong> senhas de banco, número de cartão nem documentos.</li>
        </ul>
        <p className="dim">Detalhes na <Link href="/privacidade">Política de Privacidade</Link>.</p>
      </div>
      <div className="acc-block">
        <h2 className="h3">Baixar meus dados</h2>
        <p className="dim">Um arquivo JSON com tudo o que está ligado à sua conta (LGPD, art. 18, II e V).</p>
        <button type="button" className="btn btn-primary" onClick={exportData} disabled={busy}>Baixar arquivo</button>
      </div>
      <div className="acc-block">
        <h2 className="h3">Apagar partes</h2>
        <div className="btn-row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => wipe("inv")} disabled={busy}>Apagar perfil de investidor</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => wipe("ws")} disabled={busy}>Apagar espaços de gestão</button>
        </div>
      </div>
      <Status msg={msg} />
      <details className="acc-danger acc-block">
        <summary>Excluir minha conta</summary>
        <p className="dim">Apaga a conta, a foto, o perfil, os estudos e os espaços de gestão de forma definitiva (LGPD, art. 18, VI). Não dá para desfazer.</p>
        <div className="field"><label htmlFor="acc-del-confirm">Para confirmar, digite <strong>EXCLUIR</strong></label>
          <input id="acc-del-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" /></div>
        <button type="button" className="btn acc-del" onClick={removeAccount} disabled={busy || confirm.trim().toUpperCase() !== "EXCLUIR"}>Excluir definitivamente</button>
      </details>
    </>
  );
}
