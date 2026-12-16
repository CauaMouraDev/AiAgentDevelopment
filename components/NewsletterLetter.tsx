"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MonixingLogo } from "@/components/brand/MonixingLogo";
import { Seta } from "@/components/brand/Icons";

export type LetterHeadline = { title: string; publisher: string };

type Phase = "closed" | "opening" | "open";

/** Tempo total da abertura (selo, aba e carta subindo), em ms. Igual ao CSS. */
const OPEN_MS = 1150;

function calm() {
  return (
    document.documentElement.dataset.motion === "off" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Confirmação da newsletter em forma de carta: envelope lacrado com o selo da Monixing.
 * Ao clicar no selo, a aba abre, a carta sobe e se desdobra com a edição do dia.
 * Com movimento reduzido, abre direto, sem animação.
 */
export function NewsletterLetter({
  email,
  headlines = [],
  readHref = "/newsletter",
  children,
}: {
  email: string;
  headlines?: LetterHeadline[];
  readHref?: string;
  /** Ações de cancelamento, mostradas no rodapé da carta. */
  children?: ReactNode;
}) {
  const id = useId();
  const [phase, setPhase] = useState<Phase>("closed");
  const [today, setToday] = useState<{ short: string; long: string } | null>(null);
  const letterRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);

  // Data no fuso de Brasília, calculada no navegador para não divergir do HTML em cache
  useEffect(() => {
    const d = new Date();
    const tz = "America/Sao_Paulo";
    setToday({
      short: new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric", timeZone: tz })
        .format(d).replace(/\./g, "").replace(/ de /g, " ").toUpperCase(),
      long: new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: tz }).format(d),
    });
    return () => { if (timer.current) window.clearTimeout(timer.current); };
  }, []);

  useEffect(() => {
    if (phase === "open") letterRef.current?.focus({ preventScroll: true });
  }, [phase]);

  function open() {
    if (phase !== "closed") return;
    if (calm()) { setPhase("open"); return; }
    setPhase("opening");
    timer.current = window.setTimeout(() => setPhase("open"), OPEN_MS);
  }

  const name = email.split("@")[0];
  const items = headlines.slice(0, 3);

  if (phase === "open") {
    return (
      <div className="nl-letter is-open">
        <div
          className="nl-paper"
          ref={letterRef}
          tabIndex={-1}
          role="region"
          aria-labelledby={`${id}-title`}
        >
          <header className="nl-paper-head">
            <span className="nl-paper-brand">MONIXING DAILY</span>
            <span className="nl-paper-date">{today ? `Edição de ${today.long}` : "Edição de hoje"}</span>
          </header>
          <h3 id={`${id}-title`} className="nl-paper-hello">Olá, {name}.</h3>
          <p className="nl-paper-text">
            Sua inscrição está confirmada para <strong>{email}</strong>. A Monixing Daily chega todo dia útil com
            juros, bolsa, FIIs, cripto e um conceito do dia, sempre com link para as fontes.
          </p>
          {items.length > 0 && (
            <>
              <p className="nl-paper-label">Na edição de hoje</p>
              <ol className="nl-paper-list">
                {items.map((h) => (
                  <li key={h.title}>
                    <span>{h.title}</span>
                    <small>{h.publisher}</small>
                  </li>
                ))}
              </ol>
            </>
          )}
          <Link href={readHref} className="nl-paper-read">
            Ler a edição de hoje <Seta />
          </Link>
          <p className="nl-paper-sign">
            Equipe Monixing
            <span>Fix your pocket!</span>
          </p>
          <footer className="nl-paper-foot">{children}</footer>
        </div>
        <div className="nl-pocket" aria-hidden>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <polygon points="0,0 50,70 100,0 100,100 0,100" />
            <polyline points="0,0 50,70 100,0" />
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div className={`nl-letter ${phase === "opening" ? "is-opening" : "is-closed"}`}>
      <div className="nl-env">
        <div className="nl-env-back" aria-hidden />
        <div className="nl-env-sheet" aria-hidden>
          <span className="nl-paper-brand">MONIXING DAILY</span>
          <span className="nl-env-sheet-line" />
          <span className="nl-env-sheet-line short" />
        </div>
        <div className="nl-env-pocket" aria-hidden>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <polygon points="0,0 50,54 100,0 100,100 0,100" />
            <polyline points="0,0 50,54 100,0" />
          </svg>
          <span className="nl-env-to">
            <small>Para</small>
            {email.split("@")[0]}<wbr />@{email.split("@").slice(1).join("@")}
          </span>
          <span className="nl-env-from">De: Monixing · Fix your pocket!</span>
        </div>
        <div className="nl-env-flap" aria-hidden>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <polygon points="0,0 100,0 50,56" />
          </svg>
        </div>
        <span className="nl-env-stamp" aria-hidden>
          <span>MX</span>
          <small>DAILY</small>
        </span>
        <span className="nl-env-postmark" aria-hidden>
          <span>{today?.short ?? "MONIXING"}</span>
        </span>
        <button
          type="button"
          className="nl-seal"
          onClick={open}
          disabled={phase === "opening"}
          aria-label={`Abrir a carta: inscrição confirmada para ${email}`}
        >
          <MonixingLogo size={34} variant="mark" />
        </button>
      </div>
      <p className="nl-env-hint">
        <span className="nl-env-dot" aria-hidden />
        {phase === "opening" ? "Abrindo a carta…" : <><span className="nl-env-hint-long">Inscrição confirmada · </span>toque no selo para abrir</>}
      </p>
    </div>
  );
}
