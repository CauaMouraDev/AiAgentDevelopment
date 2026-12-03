"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const INTERVAL_MS = 60_000;

/**
 * Mantém a página aberta em dia: a cada minuto (com a aba visível) pede ao servidor os dados novos
 * sem recarregar a página, preservando filtros, rolagem e a conversa com o FinAgent.
 * Ao voltar para a aba depois de um tempo, atualiza na hora.
 */
export function LiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      last = Date.now();
      router.refresh();
    };
    const t = setInterval(() => {
      if (document.visibilityState === "visible" && document.documentElement.dataset.motion !== "off") refresh();
    }, INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible" && document.documentElement.dataset.motion !== "off" && Date.now() - last > INTERVAL_MS) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);
  return null;
}
