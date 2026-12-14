import { usePageMeta } from "../lib/seo";
import { LinkDemo } from "../components/LinkDemo";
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
    titulo: "Pilar | Gestão para quem entrega projetos e obras.",
    descricao:
      "Gestão para quem entrega projetos e obras. Proposta, projeto, obra e financeiro juntos. Para engenharia, arquitetura e sob medida, a partir de R$ 299/mês.",
    caminho: "/",
    ogTitulo: "Gestão para quem entrega projetos e obras.",
    ogDescricao: "Propostas, equipe, prazos e financeiro em um só lugar, com a aprovação da equipe.",
  });

  return (
    <>
      <HeroSection />
      <ParaQuemSection />
      <LinkDemo local="home_para_quem" className="px-4 pb-6 text-center" />
      <BentoSection />
      <LinkDemo local="home_funcionalidades" className="px-4 pb-6 text-center" />
      <AgentsSection />
      <LinkDemo local="home_agentes" className="px-4 pb-6 text-center" />
      <PricingSection />
      <CTASection />
    </>
  );
}
