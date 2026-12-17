"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { forgetSaved, post, readSaved, type SavedSubscription } from "@/components/NewsletterForm";
import { supabaseBrowser } from "@/lib/supabase/client";

type Status = { kind: "idle" | "busy" | "ok" | "error"; msg?: string };

/**
 * Cancelamento sem digitar e-mail: pelo link assinado (token na URL), pelo token guardado no
 * aparelho onde a pessoa se inscreveu ou pela sessão da conta com o mesmo e-mail.
 */
export function UnsubscribePanel({
  token,
  masked,
  invalid,
  contact,
}: {
  token: string | null;
  masked: string | null;
  invalid: boolean;
  contact: string;
}) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [saved, setSaved] = useState<SavedSubscription | null>(null);
  const [account, setAccount] = useState<string | null>(null);

  useEffect(() => {
    setSaved(readSaved());
    const sb = supabaseBrowser();
    sb?.auth.getUser().then(({ data }) => setAccount(data.user?.email ?? null)).catch(() => {});
  }, []);

  async function run(body: unknown, email?: string) {
    setStatus({ kind: "busy" });
    const r = await post("/api/newsletter/unsubscribe", body);
    if (!r.ok) {
      setStatus({ kind: "error", msg: r.error });
      return;
    }
    if (!email || readSaved()?.email === email) forgetSaved();
    setSaved(null);
    setStatus({ kind: "ok", msg: "Inscrição cancelada. Você não vai mais receber a Monixing Daily." });
  }

  const busy = status.kind === "busy";
  const done = status.kind === "ok";

  return (
    <div className="unsub">
      {done ? null : token && masked ? (
        <div className="unsub-box">
          <p>Cancelar a inscrição de <strong>{masked}</strong>?</p>
          <button type="button" className="btn btn-danger" onClick={() => run({ token })} disabled={busy}>
            Confirmar cancelamento
          </button>
        </div>
      ) : (
        <>
          {invalid && (
            <p className="down">Este link de cancelamento é inválido ou foi copiado pela metade. Abra de novo o link do e-mail.</p>
          )}
          {saved?.token && (
            <div className="unsub-box">
              <p>Este aparelho guardou a inscrição de <strong>{saved.email}</strong>.</p>
              <button type="button" className="btn btn-danger" onClick={() => run({ token: saved.token }, saved.email)} disabled={busy}>
                Cancelar esta inscrição
              </button>
            </div>
          )}
          {account && account.toLowerCase() !== saved?.email && (
            <div className="unsub-box">
              <p>Você entrou como <strong>{account}</strong>.</p>
              <button type="button" className="btn btn-danger" onClick={() => run({ self: true }, account.toLowerCase())} disabled={busy}>
                Cancelar a inscrição deste e-mail
              </button>
            </div>
          )}
          <ul className="unsub-ways">
            <li>Cada e-mail da newsletter traz um link de cancelamento: ele cancela em um clique, sem senha.</li>
            <li>
              Se você tem conta com o mesmo e-mail, <Link href="/entrar?next=/newsletter/cancelar">entre</Link> e volte a esta página.
            </li>
            <li>
              Ou peça a remoção {contact ? <>pelo e-mail <a href={`mailto:${contact}`}>{contact}</a></> : "pelo canal de contato da Política de Privacidade"}.
            </li>
          </ul>
          <p className="muted unsub-why">
            Não aceitamos cancelar só digitando um e-mail: assim ninguém consegue remover a inscrição de outra pessoa.
          </p>
        </>
      )}
      <p role="status" aria-live="polite" className={status.kind === "ok" ? "up" : status.kind === "error" ? "down" : "sr-only"}>
        {status.msg ?? ""}
      </p>
      {done && (
        <p className="muted">
          Quer voltar a receber? <Link href="/newsletter">Inscreva-se de novo</Link>.
        </p>
      )}
    </div>
  );
}
