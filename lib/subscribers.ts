import { promises as fs } from "fs";
import path from "path";

/**
 * Lista de inscritos da newsletter.
 * Guarda só o necessário: e-mail, data do consentimento e versão da Política de Privacidade aceita.
 * Usa data/subscribers.json, que funciona em servidor próprio. Na Vercel o disco é somente leitura:
 * troque por um banco de dados ou pela lista de contatos de um provedor de e-mail antes de divulgar o formulário.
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
  const list = await read();
  const i = list.findIndex((s) => s.email === email);
  const entry = { email, consentAt: new Date().toISOString(), policyVersion };
  if (i >= 0) list[i] = entry;
  else list.push(entry);
  await write(list);
}

/** Remove o e-mail da lista (revogação do consentimento, LGPD art. 8º §5º). */
export async function removeSubscriber(email: string) {
  const list = await read();
  const next = list.filter((s) => s.email !== email);
  if (next.length !== list.length) await write(next);
}
