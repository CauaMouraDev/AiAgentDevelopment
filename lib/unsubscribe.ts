import { createHmac, timingSafeEqual } from "crypto";
import { SITE_URL } from "@/lib/site-url";

/**
 * Link assinado de cancelamento da newsletter.
 * O token é e-mail (base64url) + HMAC-SHA256 do e-mail. Sem a chave do servidor ninguém consegue
 * gerar o link de outra pessoa, então o cancelamento deixa de aceitar um e-mail digitado qualquer.
 * Chave: NEWSLETTER_UNSUBSCRIBE_SECRET, se existir; senão é derivada (HMAC de mão única) da chave
 * service_role do Supabase, que já existe só no servidor. Trocar a chave invalida os links antigos.
 */
const CONTEXT = "monixing:newsletter-unsubscribe:v1";

function key(secretOverride?: string): Buffer | null {
  const own = secretOverride ?? process.env.NEWSLETTER_UNSUBSCRIBE_SECRET;
  if (own) return createHmac("sha256", own).update(CONTEXT).digest();
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  return base ? createHmac("sha256", base).update(CONTEXT).digest() : null;
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** Token de cancelamento do e-mail, ou null se o servidor não tiver chave configurada. */
export function signUnsubscribe(email: string, secret?: string): string | null {
  const k = key(secret);
  if (!k) return null;
  const e = normalizeEmail(email);
  return `${b64(e)}.${b64(createHmac("sha256", k).update(e).digest())}`;
}

/** Devolve o e-mail se o token for autêntico; null caso contrário. */
export function verifyUnsubscribe(token: unknown, secret?: string): string | null {
  if (typeof token !== "string" || token.length > 600) return null;
  const k = key(secret);
  if (!k) return null;
  const [p, s] = token.split(".");
  if (!p || !s) return null;
  let email: string;
  try {
    email = Buffer.from(p, "base64url").toString("utf8");
  } catch {
    return null;
  }
  if (!email.includes("@") || email !== normalizeEmail(email)) return null;
  const expected = createHmac("sha256", k).update(email).digest();
  const given = Buffer.from(s, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return email;
}

/** Endereço da página de confirmação, para o rodapé de cada e-mail. */
export function unsubscribeUrl(email: string): string | null {
  const t = signUnsubscribe(email);
  return t ? `${SITE_URL}/newsletter/cancelar?t=${encodeURIComponent(t)}` : null;
}

/**
 * Cabeçalhos para o envio do e-mail (RFC 2369 e RFC 8058, cancelamento em um clique nos
 * clientes de e-mail). O POST vai para a API, que valida o mesmo token.
 */
export function listUnsubscribeHeaders(email: string): Record<string, string> | null {
  const t = signUnsubscribe(email);
  if (!t) return null;
  return {
    "List-Unsubscribe": `<${SITE_URL}/api/newsletter/unsubscribe?t=${encodeURIComponent(t)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

/** E-mail parcialmente oculto para exibir na página (fu***@exemplo.com). */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 2)}${"*".repeat(Math.max(1, Math.min(6, user.length - 2)))}@${domain}`;
}
