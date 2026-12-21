// Bateria de perguntas ao FinAgent em produção: mostra a resposta e o resultado da conferência automática.
// Uso: node scripts/finagent-eval.mjs [https://monixing.vercel.app] [índice inicial] [quantidade]
const BASE = process.argv[2] ?? "https://monixing.vercel.app";
const QUESTIONS = [
  "Quanto rende R$ 10 mil em um CDB de 110% do CDI por 2 anos, líquido de IR?",
  "Compare uma LCI 90% do CDI emitida em 2027 (IR de 5%) com um CDB 105% do CDI em 1 ano, com R$ 20.000",
  "Se eu investir R$ 500 por mês a 10% a.a. por 20 anos, quanto terei em valor real?",
  "Qual a Selic, o CDI e o IPCA de hoje?",
  "Qual a cotação de PETR4 e o P/L dela?",
  "Quanto vale 1 bitcoin em reais agora?",
  "Tesouro IPCA+ 6% ao ano ou CDB 12% prefixado, R$ 5.000 por 3 anos: qual rende mais líquido?",
  "Poupança ou CDB 100% do CDI para R$ 3.000 por 6 meses?",
];
const start = Number(process.argv[3] ?? 0), count = Number(process.argv[4] ?? QUESTIONS.length);
for (const q of QUESTIONS.slice(start, start + count)) {
  const t0 = Date.now();
  const res = await fetch(`${BASE}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", content: q }] }) });
  if (!res.ok) { console.log(`\n### ${q}\nHTTP ${res.status}: ${await res.text()}`); continue; }
  let buf = "", text = "", tools = [], check = null, error = null;
  for await (const chunk of res.body) {
    buf += Buffer.from(chunk).toString();
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (!line.startsWith("data: ")) continue;
      const e = JSON.parse(line.slice(6));
      if (e.type === "text") text += e.text; else if (e.type === "tool") tools.push(e.label); else if (e.type === "check") check = e; else if (e.type === "error") error = e.message;
    }
  }
  console.log(`\n### ${q}\n(${((Date.now() - t0) / 1000).toFixed(0)} s) ferramentas: ${[...new Set(tools)].join(" | ") || "nenhuma"}`);
  if (error) console.log("ERRO:", error);
  console.log(text.trim());
  console.log("CONFERÊNCIA:", check ? `${check.checked - check.unverified.length}/${check.checked} ok; sem origem: ${check.unverified.join(", ") || "nenhum"}` : "sem evento");
}
