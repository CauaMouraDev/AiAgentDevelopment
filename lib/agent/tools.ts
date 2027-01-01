import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { compareFixedIncome, compoundInterest } from "@/lib/finance";
import { IR5, ir5Rate } from "@/lib/ir-isentos";
import { simulateRF, type RFIndexer, type RFTax } from "@/lib/rf-core";
import { TERM_BUCKETS } from "@/content/produtos";
import { getFixedIncomeCatalog } from "@/lib/fixed-income-catalog";
import { getCryptoQuotes, getMacroIndicators, getPoupanca, getQuotes } from "@/lib/market";
import { NEWS_TOPICS } from "@/lib/news-types";
import { getNews } from "@/lib/news";

/**
 * Ferramentas do FinAgent AI.
 * Cada ferramenta tem: definição enviada ao Claude (JSON Schema), validação Zod e executor.
 * As entradas são validadas antes da execução porque `eager_input_streaming` desliga a validação no servidor.
 */

const pct = (v: number) => v / 100;

const schemas = {
  indicadores_macro: z.object({}).strict(),

  calcular_juros_compostos: z
    .object({
      aporte_inicial: z.number().min(0).max(1e10),
      aporte_mensal: z.number().min(0).max(1e9),
      taxa_anual_percentual: z.number().min(-50).max(200),
      prazo_meses: z.number().int().min(1).max(720),
      inflacao_anual_percentual: z.number().min(-10).max(100).optional(),
      tributacao: z.enum(["regressivo", "isento", "aliquota_fixa"]),
      aliquota_fixa_percentual: z.number().min(0).max(50).optional(),
    })
    .strict(),

  simular_renda_fixa: z
    .object({
      valor: z.number().positive().max(1e10),
      prazo_quantidade: z.number().positive().max(40 * 365),
      prazo_unidade: z.enum(["dias", "meses", "anos"]),
      indexador: z.enum(["percentual_cdi", "cdi_mais_spread", "prefixado"]),
      taxa_percentual: z.number().min(-50).max(300),
      tributacao: z.enum(["regressivo", "isento", "aliquota_fixa"]),
      aliquota_fixa_percentual: z.number().min(0).max(50).optional(),
      convencao: z.enum(["simplificada", "calendario"]).optional(),
      data_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    })
    .strict(),

  comparar_renda_fixa: z
    .object({
      valor: z.number().positive().max(1e10),
      prazo_dias: z.number().int().min(1).max(365 * 40),
      opcoes: z
        .array(
          z
            .object({
              nome: z.string().min(1).max(80),
              tipo: z.enum(["pos_cdi", "prefixado", "ipca_mais", "poupanca"]),
              taxa_percentual: z.number().min(0).max(300),
              isento_ir: z.boolean(),
              emitido_a_partir_de_2027: z.boolean().optional(),
            })
            .strict(),
        )
        .min(1)
        .max(8),
    })
    .strict(),

  consultar_cotacao: z.object({ tickers: z.array(z.string().min(3).max(12)).min(1).max(10) }).strict(),

  consultar_cripto: z.object({ ids: z.array(z.string().min(2).max(64)).min(1).max(10) }).strict(),

  ultimas_noticias: z
    .object({
      tema: z.enum(NEWS_TOPICS).optional(),
      busca: z.string().max(60).optional(),
    })
    .strict(),

  produtos_renda_fixa: z
    .object({
      indexador: z.enum(["Selic", "CDI", "IPCA+", "Prefixado", "Poupança"]).optional(),
      produto: z
        .enum(["Tesouro Direto", "CDB", "LCI", "LCA", "LC", "Debênture", "Debênture incentivada", "CRI", "CRA", "Poupança"])
        .optional(),
      prazo: z.enum(["ate1", "1a3", "3a5", "mais5"]).optional(),
      somente_isentos: z.boolean().optional(),
    })
    .strict(),
} as const;

export type ToolName = keyof typeof schemas;

export const TOOL_LABELS: Record<ToolName, string> = {
  indicadores_macro: "Consultando Selic, CDI e IPCA no Banco Central",
  calcular_juros_compostos: "Calculando juros compostos",
  simular_renda_fixa: "Simulando a aplicação de renda fixa",
  comparar_renda_fixa: "Comparando aplicações de renda fixa",
  consultar_cotacao: "Consultando cotações na B3",
  consultar_cripto: "Consultando cotações de criptoativos",
  ultimas_noticias: "Lendo as últimas notícias",
  produtos_renda_fixa: "Consultando produtos de renda fixa",
};

export const CLIENT_TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "indicadores_macro",
    description:
      "Retorna os valores oficiais mais recentes da Selic meta, do CDI anualizado e do IPCA acumulado em 12 meses, " +
      "com data de referência, direto do Banco Central (SGS). Use sempre que precisar desses números.",
    eager_input_streaming: true,
    strict: true,
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    name: "calcular_juros_compostos",
    description:
      "Simula a evolução de um investimento com juros compostos e aportes mensais. Retorna total investido, " +
      "valor bruto, IR, valor líquido, valor real (descontada a inflação, se informada), evolução anual e premissas. " +
      "Use para qualquer projeção de patrimônio.",
    eager_input_streaming: true,
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        aporte_inicial: { type: "number", description: "Valor inicial em reais" },
        aporte_mensal: { type: "number", description: "Aporte ao fim de cada mês em reais (0 se não houver)" },
        taxa_anual_percentual: { type: "number", description: "Taxa nominal anual em %, ex.: 12.5" },
        prazo_meses: { type: "integer", description: "Prazo em meses" },
        inflacao_anual_percentual: {
          type: "number",
          description: "Inflação anual em % para calcular o valor real (use o IPCA de indicadores_macro se fizer sentido)",
        },
        tributacao: {
          type: "string",
          enum: ["regressivo", "isento", "aliquota_fixa"],
          description: "regressivo = tabela da renda fixa; isento = LCI/LCA/CRI/CRA/LIG emitidas e integralizadas até 31/12/2026, debêntures incentivadas e poupança; aliquota_fixa = informe aliquota_fixa_percentual (use 5 para LCI/LCA/CRI/CRA/LIG emitidas ou integralizadas a partir de 1º/01/2027, Lei 15.588/2026)",
        },
        aliquota_fixa_percentual: { type: "number", description: "Alíquota de IR sobre o lucro em %, só com aliquota_fixa" },
      },
      required: ["aporte_inicial", "aporte_mensal", "taxa_anual_percentual", "prazo_meses", "tributacao"],
      additionalProperties: false,
    },
  },
  {
    name: "simular_renda_fixa",
    description:
      "Simula UMA aplicação de renda fixa (CDB, LC, RDB, LCI, LCA) com o CDI atual do Banco Central e devolve bruto, IOF, IR, " +
      "líquido, ganho, dias úteis e corridos, data final, fórmula com os números e fontes. Use SEMPRE que a pergunta pedir quanto rende " +
      "um título indexado ao CDI ou prefixado. Nunca converta % do CDI em taxa anual por conta própria (110% de 13,65% NÃO é 15,015%). " +
      "Passe o prazo na unidade que a pessoa usou (2 anos = prazo_quantidade 2, prazo_unidade anos).",
    eager_input_streaming: true,
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        valor: { type: "number", description: "Valor aplicado em reais (10k = 10000; 10.000,00 = 10000)" },
        prazo_quantidade: { type: "number", description: "Quantidade do prazo, na unidade dita pela pessoa" },
        prazo_unidade: { type: "string", enum: ["dias", "meses", "anos"] },
        indexador: {
          type: "string",
          enum: ["percentual_cdi", "cdi_mais_spread", "prefixado"],
          description: "percentual_cdi = X% do CDI; cdi_mais_spread = CDI + X pontos percentuais ao ano; prefixado = X% ao ano",
        },
        taxa_percentual: { type: "number", description: "percentual_cdi: 110 para 110% do CDI; cdi_mais_spread: 1.1 para CDI + 1,10 p.p.; prefixado: 11 para 11% a.a." },
        tributacao: {
          type: "string",
          enum: ["regressivo", "isento", "aliquota_fixa"],
          description: "regressivo = CDB/LC/RDB; isento = LCI/LCA emitidas e integralizadas até 31/12/2026; aliquota_fixa com 5 = LCI/LCA emitidas ou integralizadas a partir de 1º/01/2027 (Lei 15.588/2026)",
        },
        aliquota_fixa_percentual: { type: "number", description: "Só com aliquota_fixa" },
        convencao: {
          type: "string",
          enum: ["simplificada", "calendario"],
          description: "simplificada (padrão, igual à calculadora do site): ano = 252 dias úteis/365 corridos. calendario: datas e feriados reais",
        },
        data_inicio: { type: "string", description: "AAAA-MM-DD; omita para hoje" },
      },
      required: ["valor", "prazo_quantidade", "prazo_unidade", "indexador", "taxa_percentual", "tributacao"],
      additionalProperties: false,
    },
  },
  {
    name: "comparar_renda_fixa",
    description:
      "Compara aplicações de renda fixa no mesmo valor e prazo usando o CDI e o IPCA atuais do Banco Central. " +
      "Retorna valor bruto, IR, valor líquido, rentabilidade líquida anual e rentabilidade real de cada opção, e as premissas.",
    eager_input_streaming: true,
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        valor: { type: "number", description: "Valor aplicado em reais" },
        prazo_dias: { type: "integer", description: "Prazo em dias corridos" },
        opcoes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              nome: { type: "string", description: "Ex.: CDB 110% CDI, LCI 92% CDI, Tesouro IPCA+ 2035" },
              tipo: { type: "string", enum: ["pos_cdi", "prefixado", "ipca_mais", "poupanca"], description: "poupanca = regra oficial (taxa do Banco Central, com TR); nesse caso taxa_percentual é ignorada (envie 0)" },
              taxa_percentual: {
                type: "number",
                description: "pos_cdi: % do CDI (ex.: 110); prefixado: % a.a.; ipca_mais: taxa real % a.a. acima do IPCA",
              },
              isento_ir: {
                type: "boolean",
                description: "true para LCI, LCA, CRI, CRA, debêntures incentivadas e poupança; false para CDB, Tesouro e demais",
              },
              emitido_a_partir_de_2027: {
                type: "boolean",
                description: "Só para LCI, LCA, CRI, CRA e LIG com isento_ir true: true se a emissão ou a aplicação (integralização) é de 1º/01/2027 em diante, que paga IR de 5% (Lei 15.588/2026)",
              },
            },
            required: ["nome", "tipo", "taxa_percentual", "isento_ir"],
            additionalProperties: false,
          },
        },
      },
      required: ["valor", "prazo_dias", "opcoes"],
      additionalProperties: false,
    },
  },
  {
    name: "consultar_cotacao",
    description:
      "Consulta cotação atual, variação do dia, valor de mercado, P/L, LPA e faixa de 52 semanas de ativos da B3 " +
      "(ações, FIIs, ETFs, BDRs). Alguns campos podem vir nulos quando a fonte não os fornece.",
    eager_input_streaming: true,
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        tickers: { type: "array", items: { type: "string" }, description: "Tickers da B3, ex.: [\"PETR4\", \"HGLG11\"]" },
      },
      required: ["tickers"],
      additionalProperties: false,
    },
  },
  {
    name: "consultar_cripto",
    description: "Consulta preço em reais, variação em 24h e valor de mercado de criptoativos na CoinGecko.",
    eager_input_streaming: true,
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        ids: { type: "array", items: { type: "string" }, description: "IDs da CoinGecko, ex.: [\"bitcoin\", \"ethereum\"]" },
      },
      required: ["ids"],
      additionalProperties: false,
    },
  },
  {
    name: "ultimas_noticias",
    description:
      "Retorna as manchetes mais recentes (últimas 72h) de InfoMoney, Bloomberg Línea e Google News, com veículo, data, " +
      "resumo e link. Filtre por tema e/ou palavra-chave. Use para perguntas sobre o que está acontecendo no mercado.",
    eager_input_streaming: true,
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        tema: { type: "string", enum: [...NEWS_TOPICS] },
        busca: { type: "string", description: "Palavra-chave, ex.: Petrobras, Copom, dólar" },
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    name: "produtos_renda_fixa",
    description:
      "Lista investimentos de renda fixa disponíveis: títulos do Tesouro Direto (taxas oficiais do último dia publicado), " +
      "poupança e ofertas cadastradas pela Monixing, com taxa, vencimento e rentabilidade bruta, líquida e real estimadas. " +
      "Filtre por indexador, produto e prazo (ate1 = até 1 ano, 1a3, 3a5, mais5 = mais de 5 anos).",
    eager_input_streaming: true,
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        indexador: { type: "string", enum: ["Selic", "CDI", "IPCA+", "Prefixado", "Poupança"] },
        produto: {
          type: "string",
          enum: ["Tesouro Direto", "CDB", "LCI", "LCA", "LC", "Debênture", "Debênture incentivada", "CRI", "CRA", "Poupança"],
        },
        prazo: { type: "string", enum: ["ate1", "1a3", "3a5", "mais5"] },
        somente_isentos: { type: "boolean" },
      },
      required: [],
      additionalProperties: false,
    },
  },
];

export function isToolName(name: string): name is ToolName {
  return name in schemas;
}

export type ToolOutcome = { content: string; isError: boolean };

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function runTool(name: string, rawInput: unknown): Promise<ToolOutcome> {
  if (!isToolName(name)) return { content: `Ferramenta desconhecida: ${name}`, isError: true };

  const parsed = schemas[name].safeParse(rawInput);
  if (!parsed.success) {
    return {
      content: JSON.stringify({ INVALID_JSON: JSON.stringify(rawInput), detalhes: parsed.error.issues }),
      isError: true,
    };
  }

  try {
    switch (name) {
      case "indicadores_macro": {
        const macro = await getMacroIndicators();
        return { content: JSON.stringify(macro), isError: false };
      }

      case "calcular_juros_compostos": {
        const i = schemas.calcular_juros_compostos.parse(parsed.data);
        if (i.tributacao === "aliquota_fixa" && i.aliquota_fixa_percentual === undefined) {
          return { content: "Informe aliquota_fixa_percentual quando tributacao = aliquota_fixa.", isError: true };
        }
        const r = compoundInterest({
          initial: i.aporte_inicial,
          monthly: i.aporte_mensal,
          annualRate: pct(i.taxa_anual_percentual),
          months: i.prazo_meses,
          annualInflation: i.inflacao_anual_percentual === undefined ? undefined : pct(i.inflacao_anual_percentual),
          tax: i.tributacao === "aliquota_fixa" ? pct(i.aliquota_fixa_percentual!) : i.tributacao,
        });
        return {
          content: JSON.stringify({
            total_investido: round2(r.invested),
            valor_bruto: round2(r.grossValue),
            lucro_bruto: round2(r.grossProfit),
            imposto_de_renda: round2(r.tax),
            aliquota_ir_efetiva_percentual: r.grossProfit > 0 ? round2((r.tax / r.grossProfit) * 100) : 0,
            observacao_ir:
              "Use aliquota_ir_efetiva_percentual ao citar a alíquota (tabela regressiva: 12 meses = 365 dias = 17,5%; " +
              "com aportes mensais cada aporte tem seu prazo, por isso a alíquota efetiva pode ficar entre as faixas).",
            valor_liquido: round2(r.netValue),
            lucro_liquido: round2(r.netProfit),
            valor_liquido_real_em_reais_de_hoje: r.realNetValue === null ? null : round2(r.realNetValue),
            taxa_real_anual_percentual: r.realAnnualRate === null ? null : round2(r.realAnnualRate * 100),
            evolucao_bruta: r.yearly.map((y) => ({ mes: y.month, investido: round2(y.invested), bruto: round2(y.gross) })),
            premissas: r.assumptions,
          }),
          isError: false,
        };
      }

      case "simular_renda_fixa": {
        const i = schemas.simular_renda_fixa.parse(parsed.data);
        const macro = await getMacroIndicators();
        if (i.indexador !== "prefixado" && !macro.cdi.ok) {
          return {
            content: JSON.stringify({ erro: "CDI indisponível agora no Banco Central. Explique a limitação e ofereça simular com um CDI informado pela pessoa, deixando claro que é premissa." }),
            isError: true,
          };
        }
        const out = simulacaoRendaFixa(i, {
          cdi: macro.cdi.ok ? pct(macro.cdi.data.value) : 0,
          ipca: macro.ipca12m.ok ? pct(macro.ipca12m.data.value) : null,
          ref: macro.cdi.ok ? macro.cdi.data.referenceDate : null,
          source: "Banco Central, SGS série 4389 (CDI anualizado base 252)",
        });
        return { content: JSON.stringify(out), isError: !out.ok };
      }

      case "comparar_renda_fixa": {
        const i = schemas.comparar_renda_fixa.parse(parsed.data);
        const macro = await getMacroIndicators();
        if (!macro.cdi.ok && i.opcoes.some((o) => o.tipo === "pos_cdi")) {
          return {
            content: JSON.stringify({ erro: "CDI indisponível no momento; não é possível comparar pós-fixados.", detalhe: macro.cdi }),
            isError: true,
          };
        }
        const poup = i.opcoes.some((o) => o.tipo === "poupanca") ? await getPoupanca() : null;
        if (poup && !poup.ok) {
          return { content: JSON.stringify({ erro: "Taxa da poupança indisponível no Banco Central agora; não compare a poupança com uma taxa fixa inventada." }), isError: true };
        }
        const cdi = macro.cdi.ok ? pct(macro.cdi.data.value) : 0;
        const ipca = macro.ipca12m.ok ? pct(macro.ipca12m.data.value) : null;
        const cmp = compareFixedIncome(
          i.valor,
          i.prazo_dias,
          i.opcoes.map((o) => ({
            name: o.nome,
            kind: o.tipo === "poupanca" ? ("prefixado" as const) : o.tipo,
            rate: o.tipo === "poupanca" && poup?.ok ? pct(poup.data.annualized) : pct(o.taxa_percentual),
            taxExempt: o.tipo === "poupanca" ? true : o.isento_ir,
            taxRate: o.isento_ir && o.emitido_a_partir_de_2027 ? IR5 : undefined,
          })),
          { cdi, ipca },
        );
        const best = [...cmp.results].sort((a, b) => b.netValue - a.netValue)[0];
        return {
          content: JSON.stringify({
            fontes: {
              cdi: macro.cdi.ok ? { valor: macro.cdi.data.value, data: macro.cdi.data.referenceDate } : "indisponível",
              ...(poup?.ok ? { poupanca: { rendimento_mensal_percentual: poup.data.monthly, anualizado_percentual: round2(poup.data.annualized), periodo_iniciado_em: poup.data.periodStart, regra: "Selic acima de 8,5%: 0,5% ao mês + TR. Projeção supõe o último rendimento mensal publicado constante." } } : {}),
              ipca_12m: macro.ipca12m.ok
                ? { valor: macro.ipca12m.data.value, data: macro.ipca12m.data.referenceDate }
                : "indisponível",
            },
            melhor_opcao_liquida: best?.name ?? null,
            observacao_diferencas: "Use os campos diferenca_* para dizer quanto uma opção rende a mais; não faça essa conta de cabeça.",
            resultados: cmp.results.map((r) => ({
              nome: r.name,
              como_calculamos: r.method,
              taxa_bruta_anual_percentual: round2(r.annualGrossRate * 100),
              iof: round2(r.iof),
              valor_bruto: round2(r.grossValue),
              imposto_de_renda: round2(r.tax - r.iof),
              valor_liquido: round2(r.netValue),
              rentabilidade_liquida_anual_percentual: round2(r.netAnnualRate * 100),
              rentabilidade_real_liquida_anual_percentual:
                r.realNetAnnualRate === null ? null : round2(r.realNetAnnualRate * 100),
              diferenca_liquida_para_a_melhor_em_reais: best ? round2(r.netValue - best.netValue) : null,
              diferenca_rentabilidade_liquida_para_a_melhor_pontos_percentuais: best ? round2((r.netAnnualRate - best.netAnnualRate) * 100) : null,
            })),
            premissas: cmp.assumptions,
          }),
          isError: false,
        };
      }

      case "consultar_cotacao": {
        const i = schemas.consultar_cotacao.parse(parsed.data);
        const r = await getQuotes(i.tickers);
        return { content: JSON.stringify(r), isError: !r.ok };
      }

      case "ultimas_noticias": {
        const i = schemas.ultimas_noticias.parse(parsed.data);
        const news = await getNews();
        const q = i.busca?.toLowerCase();
        const items = news.items
          .filter((n) => (!i.tema || n.topic === i.tema) && (!q || `${n.title} ${n.summary}`.toLowerCase().includes(q)))
          .slice(0, 15)
          .map((n) => ({ veiculo: n.publisher, titulo: n.title, resumo: n.summary || null, tema: n.topic, publicado_em: n.publishedAt, link: n.link }));
        return {
          content: JSON.stringify({
            noticias: items,
            fontes_indisponiveis: news.failedSources,
            observacao: "Use só o que está no título e no resumo; cite o veículo e o link.",
          }),
          isError: false,
        };
      }

      case "produtos_renda_fixa": {
        const i = schemas.produtos_renda_fixa.parse(parsed.data);
        const catalog = await getFixedIncomeCatalog();
        const r2 = (n: number | null) => (n === null ? null : round2(n));
        const rows = catalog.rows
          .filter(
            (r) =>
              (!i.indexador || r.indexer === i.indexador) &&
              (!i.produto || r.kind === i.produto) &&
              (!i.prazo || r.term === null || r.term === i.prazo) &&
              (!i.somente_isentos || r.taxExempt),
          )
          .sort((a, b) => (b.netAnnual ?? -Infinity) - (a.netAnnual ?? -Infinity))
          .slice(0, 25)
          .map((r) => ({
            nome: r.name,
            produto: r.kind,
            emissor: r.issuer,
            taxa: r.rateLabel,
            vencimento: r.maturity,
            prazo: r.term ? TERM_BUCKETS.find((b) => b.id === r.term)?.label : "sem vencimento",
            bruto_aa_estimado: r2(r.grossAnnual),
            liquido_aa_estimado: r2(r.netAnnual),
            real_liquido_aa_estimado: r2(r.realNetAnnual),
            isento_ir: r.taxExempt,
            garantia: r.guarantee,
            liquidez: r.liquidity,
            fonte: r.source,
            data_referencia: r.referenceDate,
          }));
        return {
          content: JSON.stringify({
            resultados: rows,
            mercado: catalog.market,
            indisponivel: catalog.unavailable,
            premissas: catalog.assumptions,
            observacao:
              rows.length === 0
                ? "Nenhum produto cadastrado com esses filtros. Ofertas de bancos (CDB, LCI, LCA...) só aparecem se a equipe as cadastrou; não invente taxas - sugira usar comparar_renda_fixa com a taxa que a pessoa recebeu."
                : undefined,
          }),
          isError: false,
        };
      }

      case "consultar_cripto": {
        const i = schemas.consultar_cripto.parse(parsed.data);
        const r = await getCryptoQuotes(i.ids);
        return { content: JSON.stringify(r), isError: !r.ok };
      }
    }
  } catch (err) {
    return { content: `Erro ao executar ${name}: ${err instanceof Error ? err.message : String(err)}`, isError: true };
  }
}

export type SimulacaoInput = z.infer<typeof schemas.simular_renda_fixa>;

/**
 * Executor puro de simular_renda_fixa (o mercado vem de fora): é o que o teste congelado chama.
 * Converte "%" em fração uma única vez, aqui na fronteira, e devolve os números do núcleo arredondados só para exibir.
 */
export function simulacaoRendaFixa(i: SimulacaoInput, market: { cdi: number; ipca: number | null; ref: string | null; source: string }) {
  const indexer: RFIndexer =
    i.indexador === "percentual_cdi" ? { type: "cdi_pct", pct: pct(i.taxa_percentual) }
      : i.indexador === "cdi_mais_spread" ? { type: "cdi_spread", spread: pct(i.taxa_percentual) }
        : { type: "prefixado", rate: pct(i.taxa_percentual) };
  const tax: RFTax =
    i.tributacao === "regressivo" ? { regime: "regressivo" }
      : i.tributacao === "isento" ? { regime: "isento" }
        : { regime: "fixo", rate: pct(i.aliquota_fixa_percentual ?? ir5Rate() * 100) };
  const r = simulateRF({
    principal: i.valor, term: { unit: i.prazo_unidade, n: i.prazo_quantidade }, convention: i.convencao ?? "simplificada",
    start: i.data_inicio, indexer, market, tax,
  });
  if (!r.ok) return { ok: false as const, erro: r.error, campo: r.field ?? null };
  return {
    ok: true as const,
    cenario: r.scenarioId,
    versao: r.version,
    parametros: { indexador: i.indexador, taxa_percentual: i.taxa_percentual, tributacao: i.tributacao, ...(i.tributacao === "aliquota_fixa" ? { aliquota_fixa_percentual: i.aliquota_fixa_percentual ?? ir5Rate() * 100 } : {}) },
    convencao: r.conventionNote,
    data_inicio: r.startDate,
    data_final: r.endDate,
    dias_corridos: r.calendarDays,
    dias_uteis: r.businessDays,
    cdi_usado_percentual: round2(market.cdi * 100),
    cdi_data_referencia: market.ref,
    taxa_equivalente_anual_percentual: round2(r.annualEquivalent * 100),
    aliquota_ir_percentual: r.irRate * 100,
    aliquota_iof_percentual: r.iofRate * 100,
    valores: {
      aplicado: round2(i.valor),
      bruto: r.cents.grossBalance,
      rendimento_bruto: r.cents.grossGain,
      iof: r.cents.iof,
      base_do_ir: round2(r.irBase),
      ir: r.cents.ir,
      liquido: r.cents.netBalance,
      ganho_liquido: r.cents.netGain,
    },
    rentabilidade_liquida_anual_percentual: round2(r.netAnnual * 100),
    rentabilidade_real_liquida_anual_percentual: r.realNetAnnual === null ? null : round2(r.realNetAnnual * 100),
    formula: r.formula,
    conta: r.substitution,
    fontes: r.sources,
    avisos: r.warnings,
    observacao: "Use exatamente estes valores. Saldo (liquido) e ganho (ganho_liquido) são campos diferentes: não some o ganho ao saldo.",
  };
}
