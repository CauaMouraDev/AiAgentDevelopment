/** Laço do FinAgent com um servidor Groq simulado (sem rede externa). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const sse = (o: unknown) => `data: ${JSON.stringify(o)}\n\n`;
const txt = (content: string) => sse({ choices: [{ delta: { content } }] });
const stop = sse({ choices: [{ delta: {}, finish_reason: "stop" }] }) + "data: [DONE]\n\n";

async function run(question: string) {
  const choices: string[] = [];
  const srv = createServer((req, res) => {
    if (req.url?.endsWith("/models")) return void res.end(JSON.stringify({ data: [{ id: "openai/gpt-oss-120b" }] }));
    let b = "";
    req.on("data", (c) => (b += c)).on("end", () => {
      const choice = JSON.parse(b).tool_choice as string;
      choices.push(choice);
      res.setHeader("content-type", "text/event-stream");
      // Como o Groq: com "required" e sem chamada de ferramenta, manda o texto e encerra com erro.
      if (choice === "required") res.end(txt("rascunho descartado") + sse({ error: { message: "Tool choice is required, but model did not call a tool" } }));
      else res.end(txt("Resposta ") + txt("final.") + stop);
    });
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  process.env.GROQ_API_KEY = "teste";
  process.env.GROQ_BASE_URL = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  try {
    const { runAgent } = await import("../lib/agent/run");
    const events: Array<{ type: string; text?: string }> = [];
    await runAgent([{ role: "user", content: question }], (e: { type: string }) => events.push(e));
    return { choices, text: events.filter((e) => e.type === "text").map((e) => e.text).join(""), last: events.at(-1)?.type };
  } finally {
    srv.close();
    srv.closeAllConnections();
  }
}

test("ferramenta obrigatória não chamada: tenta de novo, sem erro e sem mostrar o rascunho", async () => {
  const r = await run("Quanto está a Selic hoje?");
  assert.deepEqual(r, { choices: ["required", "auto"], text: "Resposta final.", last: "done" });
});

test("só pergunta de conceito sem número dispensa a ferramenta", async () => {
  const { mustUseTool } = await import("../lib/agent/run");
  for (const q of ["O que é inflação implícita, em duas frases?", "Explique juros compostos", "Como funciona o CDI?"]) assert.equal(mustUseTool(q), false, q);
  for (const q of ["Quanto está a Selic hoje?", "O que é a Selic e quanto está hoje?", "Explique o preço de PETR4", "Quanto rende R$ 500 a 100% do CDI?"]) assert.equal(mustUseTool(q), true, q);
});
