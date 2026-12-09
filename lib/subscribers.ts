import { promises as fs } from "fs";
import path from "path";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Lista de inscritos da newsletter.
 * Guarda só o necessário: e-mail, data do consentimento e versão da Política de Privacidade aceita.
 * Com o Supabase configurado (SUPABASE_SERVICE_ROLE_KEY), grava na tabela newsletter_subscribers.
 * Sem ele, usa data/subscribers.json (só funciona em servidor próprio; na Vercel o disco é somente leitura).
 */
export type Subscriber = { email: string; consentAt: string; policyVersion: string };

const FILE = path.join(process.cwd(), "data", "subscribers.json");

async function read(): Promise<Subscriber[]> {
  return JSON.parse(await fs.readFile(FILE, "utf8").catch(() => "[]"));
}
async function write(list: Subscriber[]) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(list, null, 2));
}

export async function addSubscriber(email: string, policyVersion: string) {
  const db = supabaseAdmin();
  if (db) {
    const { error } = await db.from("newsletter_subscribers")
      .upsert({ email, policy_version: policyVersion, consent_at: new Date().toISOString() }, { onConflict: "email" });
    if (error) throw new Error(error.message);
    return;
  }
  const list = await read();
  const i = list.findIndex((s) => s.email === email);
  const entry = { email, consentAt: new Date().toISOString(), policyVersion };
  if (i >= 0) list[i] = entry;
  else list.push(entry);
  await write(list);
}

/** Remove o e-mail da lista (revogação do consentimento, LGPD art. 8º §5º). */
export async function removeSubscriber(email: string) {
  const db = supabaseAdmin();
  if (db) {
    const { error } = await db.from("newsletter_subscribers").delete().eq("email", email);
    if (error) throw new Error(error.message);
    return;
  }
  const list = await read();
  const next = list.filter((s) => s.email !== email);
  if (next.length !== list.length) await write(next);
}
