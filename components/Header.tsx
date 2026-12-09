"use client";

import Link from "next/link";
import { IconMenu } from "./brand/Icons";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MonixingLogo, type MonixingLogoHandle } from "./brand/MonixingLogo";

const LINKS = [
  { href: "/carteira", label: "Carteira" },
  { href: "/investimentos", label: "Investimentos" },
  { href: "/noticias", label: "Notícias" },
  { href: "/indicadores", label: "Indicadores" },
  { href: "/newsletter", label: "Newsletter" },
  { href: "/agente", label: "FinAgent AI" },
];

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const logo = useRef<MonixingLogoHandle>(null);
  // Primeira visita da sessão: o logo se materializa em cubinhos e gira uma vez
  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem("mx-logo-intro") === "1"; sessionStorage.setItem("mx-logo-intro", "1"); } catch {}
    if (!seen) logo.current?.assemble(true);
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
        <button className="nav-toggle" aria-label={open ? "Fechar menu" : "Abrir menu"} aria-expanded={open} aria-controls="nav-principal" onClick={() => setOpen((o) => !o)}>
          <IconMenu />
        </button>
        <nav id="nav-principal" className={`nav ${open ? "open" : ""}`} aria-label="Principal">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={pathname.startsWith(l.href) ? "active" : ""} aria-current={pathname.startsWith(l.href) ? "page" : undefined} onClick={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
