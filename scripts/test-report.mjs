/**
 * Roda a suíte determinística e grava o resultado da execução em content/test-report.json
 * (data, versão do código, total, aprovados, falhas e nomes das falhas). O /auditoria lê esse arquivo:
 * a contagem exibida é a da última execução registrada, nunca um número digitado.
 * Uso: node scripts/test-report.mjs   (sai com código ≠ 0 se algum teste falhar)
 */
import { spawnSync } from "node:child_process";
import { readdirSync, writeFileSync } from "node:fs";

const files = readdirSync("tests").filter((f) => f.endsWith(".test.ts")).map((f) => `tests/${f}`);
const run = spawnSync(process.execPath, ["--import", "tsx", "--test", "--test-reporter=tap", ...files], { encoding: "utf8", maxBuffer: 64 << 20 });
const out = run.stdout ?? "";
const num = (k) => Number((out.match(new RegExp(`^# ${k} (\\d+)`, "m")) ?? [])[1] ?? NaN);
const failures = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]).filter((n) => !/^tests\//.test(n));
const commit = spawnSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).stdout.trim() || null;
const dirty = spawnSync("git", ["status", "--porcelain", "--", "lib", "tests", "app", "components"], { encoding: "utf8" }).stdout.trim().length > 0;
const report = {
  executadoEm: new Date().toISOString(),
  fuso: "America/Sao_Paulo",
  commitBase: commit,
  alteracoesLocaisNaoCommitadas: dirty,
  comando: "node --import tsx --test tests/*.test.ts",
  arquivos: files.length,
  total: num("tests"),
  aprovados: num("pass"),
  falhas: num("fail"),
  nomesDasFalhas: failures,
  escopo: "Suíte determinística (sem rede): motor financeiro, calendário, tributação, conferência do FinAgent, casos de referência.",
};
writeFileSync("content/test-report.json", JSON.stringify(report, null, 2) + "\n");
console.log(`${report.aprovados}/${report.total} aprovados, ${report.falhas} falhas → content/test-report.json`);
process.exit(report.falhas === 0 && run.status === 0 ? 0 : 1);
