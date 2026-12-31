import { test } from "node:test";
import assert from "node:assert/strict";
import { CONCEPTS, closeEdition, dailyConcept } from "../lib/daily-concept";
import { dropUncited, factCheck, isExplainer, linkSources, plainText, polish, trimOpinion, wholeSections } from "../lib/newsletter-check";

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

const src = (n: number) => ({ link: `https://x.com/${n}`, publisher: `V${n}`, title: `T${n}` });
const codes = new Map([1, 2].map((n) => [`N${n}`, src(n)]));

test("newsletter: citações viram links sem parênteses duplicados", () => {
  const go = (t: string) => linkSources(plainText(t), codes).text;
  const one = "Fato ([V1](https://x.com/1)).", two = "Fato ([V1](https://x.com/1), [V2](https://x.com/2)).";
  for (const t of ["Fato [V](N1).", "Fato ([V](N1)).", "Fato (\u200b[V](N1)).", "Fato (N1).", "Fato [N1].", "Fato 【V】(N1)."]) assert.equal(go(t), one, t);
  for (const t of ["Fato ([V](N1);\u200b[W](N2)).", "Fato [V](N1) [W](N2).", "Fato ([V](N1), [W](N2)).", "Fato ([V](N1) e [W](N2))."]) assert.equal(go(t), two, t);
  assert.equal(go("Fato [site](https://falso.com/a)."), "Fato site.");
  assert.equal(go("Fato [V](N9)."), "Fato.");
});

test("newsletter: item sem fonte some do resumo e da agenda", () => {
  const set = new Set(codes.keys());
  const t = dropUncited("## Resumo do dia\n- A [V](N1).\n- B.\n\n## Cripto\nTexto.\n\n## O que acompanhar\n- Decisão do FMI (citado nas manchetes).\n- C [V](N9).", set);
  assert.ok(t.includes("- A") && !t.includes("- B") && t.includes("Texto.") && !t.includes("FMI") && !t.includes("- C"));
  assert.match(t, /Sem eventos citados nas fontes de hoje\./);
  assert.doesNotMatch(dropUncited("## O que acompanhar\n- D [V](N2).", set), /Sem eventos/);
});

test("newsletter: manchete explicativa não vai para a IA e boato do Pix é apagado", () => {
  for (const t of ["Pix em 2027: O que a Receita Federal pode fiscalizar e quando há cobrança de imposto", "Pix terá imposto?", "Entenda o split payment"]) assert.ok(isExplainer(t), t);
  for (const t of ["Dólar fecha em alta de 1%", "Receita e CFC lançam perguntas e respostas", "Selic sobe como esperado"]) assert.ok(!isExplainer(t), t);
  const s = "Pix em 2027: O que a Receita Federal pode fiscalizar e quando há cobrança de imposto";
  assert.equal(factCheck("O Pix será alvo de fiscalização pela Receita Federal a partir de 2027, com cobrança de imposto [Migalhas](N1).", s).removed, 1);
});

test("newsletter: nome próprio ou sigla aberta fora das fontes derruba a frase", () => {
  const s = "Receita Federal e CFC disponibilizam perguntas. Câmara de Anápolis aprova fundos. Déficit fiscal. Contas. Ata do Fed.";
  const n = (t: string) => factCheck(t, s).removed;
  assert.equal(n("A Receita Federal e a Câmara Fiscal de Contas (CFC) lançaram perguntas."), 1);
  assert.equal(n("A Receita Federal e o CFC lançaram perguntas [Governo Digital](N3)."), 0);
  assert.equal(n("A decisão do Fundo Monetário sai amanhã."), 1);
  assert.equal(n("A **Câmara de Anápolis** aprovou fundos no Brasil em dezembro."), 0);
});

test("newsletter: interpretação no fim da frase é cortada e o fato fica", () => {
  assert.equal(trimOpinion("HGLG11 confirmou dividendos, mantendo a atratividade para investidores [Fiis](N1)."), "HGLG11 confirmou dividendos [Fiis](N1).");
  assert.equal(trimOpinion("A dívida foi a 83,6% do PIB, o que eleva a pressão e pode afetar 1.000 pessoas ([CNN](N1); [Folha](N2))."), "A dívida foi a 83,6% do PIB ([CNN](N1); [Folha](N2)).");
  assert.equal(trimOpinion("O índice caiu, indicando cautela. O dólar subiu."), "O índice caiu. O dólar subiu.");
  assert.equal(trimOpinion("O dólar subiu, segundo o BC (N1)."), "O dólar subiu, segundo o BC (N1).");
});

test("newsletter: alta trocada por queda em relação à fonte derruba a frase", () => {
  const s = "Shoppings vendem acima do esperado, mas ticket médio real caiu 0,5%. Ibovespa fecha 2026 com alta de 4,33%. Bitcoin tem queda de 43%. Fundos somam quase 15% do IFIX.";
  const n = (t: string) => factCheck(t, s).removed;
  assert.equal(n("O ticket médio real subiu apenas 0,5 %."), 1);
  assert.equal(n("O ticket médio real recuou 0,5 %."), 0);
  assert.equal(n("O Ibovespa subiu 4,33 % em 2026, e o Bitcoin perdeu 43 %."), 0);
  assert.equal(n("O Ibovespa caiu 4,33 %."), 1);
  assert.equal(n("Os fundos somam quase 15 % do IFIX."), 0);
});

test("newsletter: resposta cortada aproveita só as seções completas", () => {
  const sec = (n: number) => Array.from({ length: n }, (_, i) => `## S${i + 1}\n- item ${i + 1}.`).join("\n\n");
  const cut = wholeSections(sec(6) + " e mais um ped");
  assert.ok(cut?.endsWith("item 5.") && !cut.includes("S6"));
  assert.equal(wholeSections(sec(4)), null);
  assert.equal(wholeSections(""), null);
});

test("newsletter: acabamento na leitura", () => {
  assert.equal(polish("Ticket subiu 0,5 % em termos reais, abaixo da inflação de 5,08 %."), "Ticket subiu 0,5 %, abaixo da inflação de 5,08 %.");
  assert.equal(polish("Queda de 4,4% em termos reais."), "Queda de 4,4% em termos reais.");
  assert.equal(polish("Vale caiu(N). Fato ([A](https://x.com/1)); ([B](https://x.com/2))."), "Vale caiu. Fato ([A](https://x.com/1), [B](https://x.com/2)).");
});
