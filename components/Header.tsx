"use client";

import Link from "next/link";
import { IconMenu } from "./brand/Icons";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MonixingLogo, type MonixingLogoHandle } from "./brand/MonixingLogo";
import type { User } from "@supabase/supabase-js";
import { Avatar } from "./account/Avatar";

const LINKS = [
  { href: "/carteira", label: "Carteira" },
  { href: "/investimentos", label: "Investimentos" },
  { href: "/noticias", label: "Notícias" },
  { href: "/indicadores", label: "Estudos" },
  { href: "/ferramentas", label: "Ferramentas" },
  { href: "/gestao", label: "Gestão" },
  { href: "/newsletter", label: "Newsletter" },
  { href: "/agente", label: "FinAgent AI" },
];

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const logo = useRef<MonixingLogoHandle>(null);
  // Mostra "Minha conta" para quem está logado e "Entrar" para os demais
  const [user, setUser] = useState<User | null>(null);
  const signedIn = Boolean(user);
  // A biblioteca de login só carrega quando o navegador fica livre (não atrasa a primeira tela)
  useEffect(() => {
    let off: (() => void) | undefined, dead = false;
    const start = () => import("@/lib/supabase/client").then(({ supabaseBrowser }) => {
      const sb = supabaseBrowser();
      if (!sb || dead) return;
      sb.auth.getSession().then(({ data }) => !dead && setUser(data.session?.user ?? null));
      const { data } = sb.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
      off = () => data.subscription.unsubscribe();
    });
    const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500));
    const id = ric(() => { start(); }, { timeout: 3000 } as IdleRequestOptions);
    return () => { dead = true; off?.(); window.cancelIdleCallback?.(id as number); };
  }, []);
  // Primeira visita da sessão: o logo se materializa em cubinhos e gira uma vez
  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem("mx-logo-intro") === "1"; sessionStorage.setItem("mx-logo-intro", "1"); } catch {}
    if (seen) return;
    // Espera a página terminar de carregar e o navegador ficar livre: a animação não disputa a primeira tela
    let id = 0, dead = false;
    const go = () => { id = window.setTimeout(() => !dead && logo.current?.assemble(true), 600); };
    if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
    return () => { dead = true; window.clearTimeout(id); window.removeEventListener("load", go); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <header className="header">
      <div className="container header-inner">
        <Link href="/" className="brand" onClick={() => setOpen(false)} onMouseEnter={() => logo.current?.spin()}>
          <MonixingLogo ref={logo} size={44} spinDuration={1.6} />
          <span className="wordmark">MONIXING</span>
        </Link>
        <nav id="nav-principal" className={`nav ${open ? "open" : ""}`} aria-label="Principal">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={pathname.startsWith(l.href) ? "active" : ""} aria-current={pathname.startsWith(l.href) ? "page" : undefined} onClick={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
          {(() => {
            const href = signedIn ? "/conta" : "/entrar";
            const on = pathname.startsWith("/conta") || pathname.startsWith("/entrar");
            return (
              <Link href={href} className={`nav-account ${on ? "active" : ""}`} aria-current={on ? "page" : undefined} onClick={() => setOpen(false)}>
                <svg viewBox="0 0 24 24" aria-hidden width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
                {signedIn ? "Minha conta" : "Entrar"}
              </Link>
            );
          })()}
        </nav>
        <div className="header-right">
          <Link href={signedIn ? "/conta" : "/entrar"} className="header-acc" onClick={() => setOpen(false)}
            aria-label={signedIn ? "Minha conta" : "Entrar ou criar conta"}>
            {user ? <Avatar user={user} name={(user.user_metadata?.full_name as string) || user.email || ""} size={26} /> : (
              <svg viewBox="0 0 24 24" aria-hidden width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
            )}
            <span>{signedIn ? "Conta" : "Entrar"}</span>
          </Link>
          <button className="nav-toggle" aria-label={open ? "Fechar menu" : "Abrir menu"} aria-expanded={open} aria-controls="nav-principal" onClick={() => setOpen((o) => !o)}>
            <IconMenu />
          </button>
        </div>
      </div>
    </header>
  );
}
