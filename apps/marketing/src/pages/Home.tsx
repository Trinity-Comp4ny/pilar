import { usePageMeta } from "../lib/seo";
import { HeroSection } from "../components/HeroSection";
import { CampoECliente, LandingTour, SolucoesSection } from "../components/LandingTour";
import { Link } from "react-router-dom";
import { BentoSection } from "../components/BentoSection";
import { AgentsSection } from "../components/AgentsSection";
import { PricingSection } from "../components/PricingSection";
import { CTASection } from "../components/CTASection";

export function Home() {
  // Restaura as metas do index.html ao voltar de outra rota (SPA: a última
  // página visitada teria deixado as dela penduradas no head).
  usePageMeta({
    titulo: "Pilar | Software de gestão de projetos e obras",
    descricao:
      "Organize propostas, coordene equipes e acompanhe prazos, custos e recebimentos de projetos, obras e entregas sob medida com a Pilar.",
    caminho: "/",
    ogTitulo: "Gestão para quem entrega projetos e obras.",
    ogDescricao:
      "Propostas, equipe, prazos e financeiro de cada trabalho em um só lugar.",
  });

  return (
    <>
      <HeroSection />
      <SolucoesSection />
      <LandingTour />
      <BentoSection />
      <CampoECliente />
      <AgentsSection />
      <PricingSection />
      <section className="mx-auto max-w-4xl px-5 py-16">
        <h2 className="mb-5 text-3xl font-medium text-ink">Perguntas antes de começar</h2>
        <details className="border-b border-paper-border py-4">
          <summary className="cursor-pointer font-medium text-ink">Posso usar a Pilar só para projetos?</summary>
          <p className="mt-2 text-ink-soft">Sim. Você pode organizar propostas, etapas, responsáveis e financeiro mesmo quando sua equipe entrega apenas o projeto.</p>
        </details>
        <details className="border-b border-paper-border py-4">
          <summary className="cursor-pointer font-medium text-ink">Como acompanho uma instalação?</summary>
          <p className="mt-2 text-ink-soft">Organize medição e instalação como etapas do trabalho, com prazo e responsável.</p>
        </details>
        <Link to="/faq" className="mt-4 inline-block text-ink underline">Ver todas as perguntas</Link>
      </section>
      <CTASection />
    </>
  );
}
