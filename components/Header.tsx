"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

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
  return (
    <header className="header">
      <div className="container header-inner">
        <Link href="/" className="brand" onClick={() => setOpen(false)}>
          <img src="/logo-mark.png" alt="" width={38} height={38} />
          <span className="wordmark">MONIXING</span>
        </Link>
        <button className="nav-toggle" aria-label="Abrir menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          ☰
        </button>
        <nav className={`nav ${open ? "open" : ""}`} aria-label="Principal">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={pathname.startsWith(l.href) ? "active" : ""} onClick={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
