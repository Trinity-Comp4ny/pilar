import { usePageMeta } from "../lib/seo";
import { HeroSection } from "../components/HeroSection";
import { ParaQuemSection } from "../components/ParaQuemSection";
import { BentoSection } from "../components/BentoSection";
import { AgentsSection } from "../components/AgentsSection";
import { PricingSection } from "../components/PricingSection";
import { CTASection } from "../components/CTASection";

/**
 * Ordem da home: hero com a cena dos agentes, para quem, funcionalidades, agentes, planos e o fecho. As dúvidas ficam em /faq e a
 * página não usa âncoras, para a URL ficar limpa.
 */
export function Home() {
  // Restaura as metas do index.html ao voltar de outra rota (SPA: a última
  // página visitada teria deixado as dela penduradas no head).
  usePageMeta({
    titulo: "Pilar | Gestão de projetos e obras com agentes de IA",
    descricao:
      "Gestão para engenharia, arquitetura, obra e sob medida: propostas, prazos e financeiro, com agentes de IA que preparam o trabalho para você aprovar.",
    caminho: "/",
    ogTitulo: "Gestão para quem entrega projetos e obras.",
    ogDescricao:
      "Propostas, equipe, prazos e financeiro em um só lugar, com agentes de IA que preparam o trabalho para você aprovar.",
  });

  return (
    <>
      <HeroSection />
      <ParaQuemSection />
      <BentoSection />
      <AgentsSection />
      <PricingSection />
      <CTASection />
    </>
  );
}
