import type { Metadata } from "next";
import Link from "next/link";
import { FixedIncomeExplorer } from "@/components/FixedIncomeExplorer";
import { VariableIncomeExplorer } from "@/components/VariableIncomeExplorer";
import { MarketMap } from "@/components/MarketMap";
import { getFixedIncomeCatalog } from "@/lib/fixed-income-catalog";
import { getCryptoMarkets, getListedAssets } from "@/lib/market";
import { PageCinema } from "@/components/fx/PageCinema";

export const revalidate = 120;
export const maxDuration = 60;

export const metadata: Metadata = {
  title: "Produtos de investimento",
  description:
    "Compare Tesouro Direto, CDB, LCI, LCA, debêntures, CRI, CRA e poupança por indexador (Selic, CDI, IPCA+, prefixado) e prazo, e explore ações, FIIs, ETFs, BDRs e criptos.",
};

export default async function InvestimentosPage() {
  const [catalog, listed, crypto] = await Promise.all([getFixedIncomeCatalog(), getListedAssets(), getCryptoMarkets()]);
  const assets = [...(listed.ok ? listed.data : []), ...(crypto.ok ? crypto.data : [])];
  const unavailable = [!listed.ok && `B3 (${listed.error})`, !crypto.ok && `cripto (${crypto.error})`].filter(Boolean);

  return (
    <>
      <section className="page-head fx-head scene-head">
        <PageCinema name="encaixe-certo" />
        <div className="container">
          <span className="eyebrow">Produtos de investimento</span>
          <h1>Encontre o investimento certo para o seu objetivo</h1>
          <p className="lead">
            Filtre a renda fixa por indexador (Selic, CDI, IPCA+, prefixado), por produto e por prazo, e compare pelo
            rendimento líquido e real. Na renda variável, explore a lista completa da B3: ações, FIIs, Fiagro, FI-Infra, ETFs e BDRs, além das maiores criptos.
          </p>
          <div className="btn-row">
            <a href="#renda-fixa" className="btn btn-primary">Renda fixa</a>
            <a href="#renda-variavel" className="btn btn-ghost">Renda variável</a>
            <Link href="/oportunidades" className="btn btn-ghost">Radar Monixing</Link>
          </div>
        </div>
      </section>

      <section className="section-tight" id="renda-fixa">
        <div className="container">
          <h2>Renda fixa</h2>
          <FixedIncomeExplorer catalog={catalog} />
        </div>
      </section>

      <section className="section" id="renda-variavel">
        <div className="container">
          <h2>Renda variável</h2>
          {unavailable.length > 0 && <p className="notice" style={{ marginBottom: 14 }}>Dados indisponíveis no momento: {unavailable.join(" · ")}</p>}
          <div style={{ marginBottom: 28 }}><MarketMap count={40} /></div>
          {assets.length > 0 && <VariableIncomeExplorer assets={assets} updatedAt={(listed.ok ? listed.fetchedAt : crypto.ok ? crypto.fetchedAt : new Date().toISOString())} />}
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          <p className="notice notice-info">
            Conteúdo educacional. A lista mostra produtos disponíveis no mercado e não constitui recomendação de
            investimento. Antes de investir, confira as condições na sua corretora e avalie se o produto combina com o
            seu perfil. <Link href="/agente">Tire dúvidas com o FinAgent AI</Link>.
          </p>
        </div>
      </section>
    </>
  );
}
