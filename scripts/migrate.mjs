/**
 * Aplica as migrações de supabase/migrations no banco antes do build.
 * Roda só quando há uma conexão Postgres no ambiente (a integração Supabase da Vercel cria
 * POSTGRES_URL_NON_POOLING). Os arquivos SQL são idempotentes ("if not exists", "drop policy if exists"),
 * então rodar em todo deploy é seguro. Nunca imprime a URL nem as chaves.
 * Falha de migração não derruba o deploy: o site continua no ar e o erro aparece no log do build.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const url = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] sem banco configurado: pulando migrações.");
  process.exit(0);
}

const dir = path.join(process.cwd(), "supabase", "migrations");
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

let client;
try {
  const { default: pg } = await import("pg");
  // O "sslmode" da URL vira verificação estrita no pg 8; a conexão segue criptografada com ssl abaixo.
  const clean = new URL(url);
  clean.searchParams.delete("sslmode");
  client = new pg.Client({ connectionString: clean.toString(), ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 15000 });
  await client.connect();
  for (const f of files) {
    const sql = await readFile(path.join(dir, f), "utf8");
    try {
      await client.query(sql);
      console.log(`[migrate] ok: ${f}`);
    } catch (e) {
      console.warn(`[migrate] AVISO em ${f}: ${e?.code ?? ""} ${String(e?.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "<url>")}`);
    }
  }
  const { rows } = await client.query(
    "select table_name from information_schema.tables where table_schema = 'public' and table_name in ('profiles','investor_profiles','newsletter_subscribers','workspaces') order by 1",
  );
  console.log(`[migrate] tabelas presentes: ${rows.map((r) => r.table_name).join(", ") || "nenhuma"}`);
} catch (e) {
  // Mensagem sem dados de conexão
  console.warn(`[migrate] AVISO: migrações não aplicadas (${e?.code ?? ""} ${String(e?.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "<url>")}). O build continua.`);
} finally {
  await client?.end().catch(() => {});
}
