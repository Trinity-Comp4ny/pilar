import { lazy, Suspense, useEffect, useLayoutEffect, useRef } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { domAnimation, LazyMotion } from "framer-motion";
import { LandingHeader } from "./components/LandingHeader";
import { LandingFooter } from "./components/LandingFooter";
import { CookieConsentBanner } from "./components/CookieConsentBanner";
import { ScrollProgress } from "./components/motion";
import { SiteFrame } from "./components/chrome/SiteFrame";
import { SmoothScroll } from "./components/chrome/SmoothScroll";
import { Home } from "./pages/Home";
import { EntryVeil } from "../../../src/components/motion/EntryVeil";
import { isEntryVeilMounted } from "../../../src/components/motion/veilState";
import { dismissBoot } from "../../../src/components/motion/boot";
import { useRouteEnter } from "../../../src/components/motion/useRouteEnter";
import { conteudoProntoDe } from "./lib/htmlPronto";
import { WHATSAPP_COMERCIAL_URL } from "./lib/contato";

// Só a home entra no bundle inicial. Páginas de módulo e FAQ viram chunks
// próprios: ninguém que cai na landing paga por elas no primeiro carregamento.
const ModulePage = lazy(() => import("./pages/ModulePage").then((m) => ({ default: m.ModulePage })));
const ComparativoPage = lazy(() => import("./pages/ComparativoPage").then((m) => ({ default: m.ComparativoPage })));
const Faq = lazy(() => import("./pages/Faq").then((m) => ({ default: m.Faq })));
const Planos = lazy(() => import("./pages/Planos").then((m) => ({ default: m.Planos })));
const Termos = lazy(() => import("./pages/Termos").then((m) => ({ default: m.Termos })));
const Privacidade = lazy(() => import("./pages/Privacidade").then((m) => ({ default: m.Privacidade })));
const PublicoPage = lazy(() => import("./pages/PublicoPage").then((m) => ({ default: m.PublicoPage })));
const Blog = lazy(() => import("./pages/Blog").then((m) => ({ default: m.Blog })));
const BlogArtigo = lazy(() => import("./pages/BlogArtigo").then((m) => ({ default: m.BlogArtigo })));
const Ferramentas = lazy(() => import("./pages/Ferramentas").then((m) => ({ default: m.Ferramentas })));
const CalculadoraHonorarios = lazy(() =>
  import("./pages/Ferramentas").then((m) => ({ default: m.CalculadoraHonorarios }))
);
const ModeloProposta = lazy(() => import("./pages/Ferramentas").then((m) => ({ default: m.ModeloProposta })));
const ModeloCronogramaDeObra = lazy(() =>
  import("./pages/ModeloCronogramaDeObra").then((m) => ({ default: m.ModeloCronogramaDeObra }))
);
const ModeloDiarioDeObra = lazy(() =>
  import("./pages/ModeloDiarioDeObra").then((m) => ({ default: m.ModeloDiarioDeObra }))
);
const Seguranca = lazy(() => import("./pages/Seguranca").then((m) => ({ default: m.Seguranca })));
const Demonstracao = lazy(() => import("./pages/Demonstracao").then((m) => ({ default: m.Demonstracao })));
const Catalogo = lazy(() => import("./pages/Catalogo").then((m) => ({ default: m.Catalogo })));
const RecursoPage = lazy(() => import("./pages/Catalogo").then((m) => ({ default: m.RecursoPage })));
const AgentesPage = lazy(() => import("./pages/Catalogo").then((m) => ({ default: m.AgentesPage })));
const SeoLanding = lazy(() => import("./pages/SeoLanding").then((m) => ({ default: m.SeoLanding })));
const CalculadoraMargem = lazy(() =>
  import("./pages/CalculadoraMargem").then((m) => ({ default: m.CalculadoraMargem }))
);
const NotFound = lazy(() => import("./pages/NotFound").then((m) => ({ default: m.NotFound })));

/**
 * Troca de rota volta ao topo: sem isso a página nova abre no meio.
 *
 * Também desliga a restauração automática de scroll do navegador. Com ela
 * ligada (o padrão), recarregar a home devolvia a posição anterior: a página
 * abria já dentro da hero, com o header exibindo a linha divisória de
 * "rolou" antes de o visitante rolar qualquer coisa.
 */
function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pathname]);

  return null;
}

/**
 * O anel do boot (spa.html, rota sem HTML pronto) cobre a landing até a primeira tela
 * pintar. Numa rota preguiçosa, o fallback do Suspense herda o anel e só o tira quando
 * a página chega.
 */
function SoltaBoot() {
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (!isEntryVeilMounted()) dismissBoot();
    }, 0);
    return () => window.clearTimeout(id);
  }, []);
  return null;
}

/**
 * Fallback das rotas preguiçosas. Na primeira carga de uma rota pré-renderizada,
 * segura a própria página pronta enquanto o chunk baixa; sem HTML pronto (rota fora
 * do prerender, navegação no cliente), o véu com o anel.
 */
function EsperaDaRota() {
  const { pathname } = useLocation();
  const nos = conteudoProntoDe(pathname);
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (nos) ref.current?.replaceChildren(...nos);
  }, [nos]);

  if (!nos) return <EntryVeil label="" />;
  return <div ref={ref} className="contents" />;
}

export default function App() {
  const mainRef = useRef<HTMLElement>(null);
  useRouteEnter(mainRef);

  return (
    <LazyMotion features={domAnimation} strict>
      <div className="landing-grain min-h-screen bg-paper text-ink-soft font-sans selection:bg-brand/30 selection:text-ink">
        <ScrollToTop />
        <SoltaBoot />
        <SmoothScroll />
        <SiteFrame />
        <ScrollProgress />
        <LandingHeader />

        <main ref={mainRef}>
          <Suspense fallback={<EsperaDaRota />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/gestao" element={<ModulePage slug="gestao" />} />
              <Route path="/projetos" element={<ModulePage slug="projetos" />} />
              <Route path="/obra" element={<ModulePage slug="obra" />} />
              <Route path="/portal" element={<ModulePage slug="portal" />} />
              <Route path="/campo" element={<ModulePage slug="campo" />} />
              <Route path="/vs/planilha" element={<ComparativoPage slug="planilha" />} />
              <Route path="/vs/trello" element={<ComparativoPage slug="trello" />} />
              <Route path="/vs/whatsapp" element={<ComparativoPage slug="whatsapp" />} />
              <Route path="/vs/notion" element={<ComparativoPage slug="notion" />} />
              <Route path="/vs/erp-construtora" element={<ComparativoPage slug="erp-construtora" />} />
              <Route path="/vs/omie-conta-azul" element={<ComparativoPage slug="omie-conta-azul" />} />
              <Route path="/vs/software-de-arquitetura" element={<ComparativoPage slug="software-de-arquitetura" />} />
              <Route path="/vs/sistema-simples" element={<ComparativoPage slug="sistema-simples" />} />
              <Route path="/vs/plataforma-por-usuario" element={<ComparativoPage slug="plataforma-por-usuario" />} />
              <Route
                path="/software-gestao-escritorio-engenharia-arquitetura"
                element={<SeoLanding tipo="comparativo" />}
              />
              <Route
                path="/software-de-gestao-para-escritorio-de-engenharia-e-arquitetura"
                element={<SeoLanding tipo="escritorio" />}
              />
              <Route path="/controle-de-margem-de-obra" element={<SeoLanding tipo="margem" />} />
              <Route path="/ferramentas/calculadora-de-margem-de-obra" element={<CalculadoraMargem />} />
              <Route path="/vs/vobi" element={<ComparativoPage slug="vobi" />} />
              <Route path="/vs/mais-controle" element={<ComparativoPage slug="mais-controle" />} />
              <Route path="/vs/sienge" element={<ComparativoPage slug="sienge" />} />
              <Route path="/vs/origamiflow" element={<ComparativoPage slug="origamiflow" />} />
              <Route path="/vs/rio-system" element={<ComparativoPage slug="rio-system" />} />
              <Route path="/vs/planno" element={<ComparativoPage slug="planno" />} />
              <Route path="/engenharia" element={<PublicoPage slug="engenharia" />} />
              <Route path="/arquitetura" element={<PublicoPage slug="arquitetura" />} />
              <Route path="/blog" element={<Blog />} />
              <Route path="/blog/:slug" element={<BlogArtigo />} />
              <Route path="/ferramentas" element={<Ferramentas />} />
              <Route path="/ferramentas/calculadora-de-honorarios" element={<CalculadoraHonorarios />} />
              <Route path="/ferramentas/modelo-de-proposta" element={<ModeloProposta />} />
              <Route path="/ferramentas/modelo-de-diario-de-obra" element={<ModeloDiarioDeObra />} />
              <Route path="/ferramentas/modelo-de-cronograma-de-obra" element={<ModeloCronogramaDeObra />} />
              <Route path="/faq" element={<Faq />} />
              <Route path="/planos" element={<Planos />} />
              <Route path="/termos" element={<Termos />} />
              <Route path="/privacidade" element={<Privacidade />} />
              <Route path="/seguranca" element={<Seguranca />} />
              <Route path="/demonstracao" element={<Demonstracao />} />
              <Route path="/gestao-de-obra" element={<PublicoPage slug="gestao-de-obra" />} />
              <Route path="/sob-medida" element={<PublicoPage slug="sob-medida" />} />
              <Route path="/marcenaria" element={<PublicoPage slug="marcenaria" />} />
              <Route path="/marmoraria" element={<PublicoPage slug="marmoraria" />} />
              <Route path="/funcionalidades" element={<Catalogo />} />
              <Route
                path="/funcionalidades/campo-registro-do-dia"
                element={<RecursoPage slug="campo-registro-do-dia" />}
              />
              <Route path="/funcionalidades/campo-offline" element={<RecursoPage slug="campo-offline" />} />
              <Route
                path="/funcionalidades/campo-acesso-da-equipe"
                element={<RecursoPage slug="campo-acesso-da-equipe" />}
              />
              <Route path="/funcionalidades/agente-extratos" element={<RecursoPage slug="agente-extratos" />} />
              <Route path="/funcionalidades/agente-orcamentos" element={<RecursoPage slug="agente-orcamentos" />} />
              <Route path="/funcionalidades/agente-estimativas" element={<RecursoPage slug="agente-estimativas" />} />
              <Route path="/funcionalidades/agentes" element={<AgentesPage />} />
              <Route path="/funcionalidades/propostas" element={<RecursoPage slug="propostas" />} />
              <Route path="/funcionalidades/financeiro" element={<RecursoPage slug="financeiro" />} />
              <Route path="/funcionalidades/disciplinas" element={<RecursoPage slug="disciplinas" />} />
              <Route path="/funcionalidades/cronograma" element={<RecursoPage slug="cronograma" />} />
              <Route path="/funcionalidades/diario-de-obra" element={<RecursoPage slug="diario-de-obra" />} />
              <Route path="/funcionalidades/prestacao-de-contas" element={<RecursoPage slug="prestacao-de-contas" />} />
              <Route path="/funcionalidades/crm" element={<RecursoPage slug="crm" />} />
              <Route path="/funcionalidades/escopo-e-aditivos" element={<RecursoPage slug="escopo-e-aditivos" />} />
              <Route path="/funcionalidades/cotacoes" element={<RecursoPage slug="cotacoes" />} />
              <Route path="/funcionalidades/equipe-e-horas" element={<RecursoPage slug="equipe-e-horas" />} />
              <Route
                path="/funcionalidades/importacao-financeira"
                element={<RecursoPage slug="importacao-financeira" />}
              />
              <Route path="/funcionalidades/carteira-e-cartoes" element={<RecursoPage slug="carteira-e-cartoes" />} />
              <Route path="/funcionalidades/rentabilidade" element={<RecursoPage slug="rentabilidade" />} />
              <Route path="/funcionalidades/cronograma-de-obra" element={<RecursoPage slug="cronograma-de-obra" />} />
              <Route path="/funcionalidades/estoque-de-obra" element={<RecursoPage slug="estoque-de-obra" />} />
              <Route path="/funcionalidades/estimativas-de-obra" element={<RecursoPage slug="estimativas-de-obra" />} />
              <Route path="/funcionalidades/portal-de-projetos" element={<RecursoPage slug="portal-de-projetos" />} />
              <Route path="/funcionalidades/portal-de-obras" element={<RecursoPage slug="portal-de-obras" />} />
              <Route path="/funcionalidades/portal-financeiro" element={<RecursoPage slug="portal-financeiro" />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>

        <LandingFooter />
        <a
          href={WHATSAPP_COMERCIAL_URL + "?text=" + encodeURIComponent("Olá! Gostaria de conhecer a Pilar.")}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Conversar com a Pilar pelo WhatsApp"
          title="Conversar pelo WhatsApp"
          className="fixed right-4 bottom-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-[#12805C] text-white shadow-lg transition-colors hover:bg-[#096846] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#12805C] sm:right-6 sm:bottom-6"
          style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
        >
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true">
            <path d="M20.5 11.7a8.5 8.5 0 0 1-12.6 7.5L3 20.5l1.3-4.8a8.5 8.5 0 1 1 16.2-4Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M8.5 7.5c-.5-.2-1 .1-1.2.6-.7 1.5.2 3.5 1.9 5.2 1.7 1.7 3.7 2.6 5.2 1.9.5-.2.8-.7.6-1.2l-2.1-1.1-.9 1c-1.4-.6-2.4-1.6-3-3l1-.9-1.5-2.5Z" fill="currentColor" />
          </svg>
        </a>
        <CookieConsentBanner />
      </div>
    </LazyMotion>
  );
}
