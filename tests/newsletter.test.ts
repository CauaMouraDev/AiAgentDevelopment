import { test } from "node:test";
import assert from "node:assert/strict";
import { CONCEPTS, closeEdition, dailyConcept } from "../lib/daily-concept";
import { factCheck } from "../lib/newsletter-check";

const rates = { cdi: 0.1365, ipca: 0.0482 };
const get = (id: string) => CONCEPTS.find((c) => c.id === id)!.text(rates)!.replace(/\u00a0/g, " ");

test("conceito do dia: contas conferidas com valores independentes", () => {
  // 10.000 × (1,1365^(180/365) − 1) e 10.000 × (1,1365^(721/365) − 1), calculados fora do núcleo
  for (const [d, ir] of [[180, 0.225], [721, 0.15]] as const) {
    const gross = 10_000 * (Math.exp(Math.log(1.1365) * (d / 365)) - 1);
    const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");
    assert.ok(get("ir-regressivo").includes(brl(gross)), `bruto ${d}`);
    assert.ok(get("ir-regressivo").includes(brl(gross * (1 - ir))), `líquido ${d}`);
  }
  assert.match(get("juro-real"), /\*\*8,42%\*\*/);
  assert.match(get("juro-real"), /daria 8,83%/);
  assert.match(get("juros-compostos"), /\*\*12,68%\*\*.*R\$ 1\.126,83 em um ano e de R\$ 3\.300,39/s);
  assert.match(get("marcacao-a-mercado"), /R\$ 567,43.*R\$ 542,76.*\*\*-4,35%\*\*/s);
  assert.match(get("queda-e-recuperacao"), /R\$ 800,00.*R\$ 960,00.*\*\*25,00%\*\*.*100,00%/s);
  assert.match(get("retorno-anualizado"), /\*\*10,67%\*\*/);
  assert.match(get("retorno-em-reais"), /\*\*\+1,20%\*\*.*\+18,80%/s);
  assert.match(get("dividend-yield"), /R\$ 9,60.*\*\*9,60%\*\*.*12,00%/s);
  assert.match(get("tamanho-da-posicao"), /R\$ 500,00.*\*\*2,50%\*\*.*R\$ 4\.000,00.*20,00%/s);
});

test("conceito do dia: segue as notícias, varia por data e nunca usa taxa que faltou", () => {
  assert.match(dailyConcept("2026-12-31", "Bitcoin sobe", rates), /Tamanho da posição/);
  const all = new Set(Array.from({ length: 9 }, (_, i) => dailyConcept(`2027-01-0${i + 1}`, "", rates)));
  assert.equal(all.size, CONCEPTS.length);
  for (const t of all) assert.doesNotMatch(t, /NaN|undefined|Infinity|—/);
  for (let i = 1; i < 10; i++) assert.doesNotMatch(dailyConcept(`2027-01-0${i}`, "Tesouro e inflação", { cdi: null, ipca: null }), /CDI|IPCA/);
});

test("newsletter: conceito e aviso da IA são trocados pelos do site", () => {
  const ai = "## Cripto\nTexto.\n\n## Conceito do dia – Prêmio de risco\nR$ 1.099,20 − 753 ≈ -R$ 5,30\n\n_Conteúdo educacional gerado por IA._";
  const out = closeEdition(ai, "### X\n\nY");
  assert.ok(!out.includes("5,30") && out.includes("Texto."));
  assert.equal(out.match(/Conceito do dia/g)?.length, 1);
  assert.equal(out.match(/não constitui recomendação/g)?.length, 1);
});

test("newsletter: número, ativo ou cargo fora das fontes derruba a frase, em qualquer seção", () => {
  const src = "Trump impõe tarifa de 15% sobre cobre. Ex-ministro critica medida.";
  const check = (t: string) => factCheck(t, src).removed;
  assert.equal(check("Trump impôs tarifa de 15 % sobre o cobre."), 0);
  assert.equal(check("O ex‑presidente Donald Trump impôs tarifa de 15 %."), 1);
  assert.equal(check("O ex-ministro criticou a medida."), 0);
  assert.equal(check("## Conceito do dia\nO retorno seria de R$ 1.099,20."), 1);
  assert.equal(check("PETR4 subiu."), 1);
});
