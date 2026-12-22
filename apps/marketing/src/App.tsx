import { Suspense, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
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
import { paginaPreguicosa } from "./lib/paginaPreguicosa";
import { AvisoPaginaNaoAbriu, LimiteDaRota } from "./components/LimiteDaRota";
import { BotaoWhatsapp } from "./components/BotaoWhatsapp";

// Só a home entra no bundle inicial. Páginas de módulo e FAQ viram chunks
// próprios: ninguém que cai na landing paga por elas no primeiro carregamento.
const ModulePage = paginaPreguicosa(() => import("./pages/ModulePage").then((m) => ({ default: m.ModulePage })));
const ComparativoPage = paginaPreguicosa(() =>
  import("./pages/ComparativoPage").then((m) => ({ default: m.ComparativoPage }))
);
const Faq = paginaPreguicosa(() => import("./pages/Faq").then((m) => ({ default: m.Faq })));
const Planos = paginaPreguicosa(() => import("./pages/Planos").then((m) => ({ default: m.Planos })));
const Termos = paginaPreguicosa(() => import("./pages/Termos").then((m) => ({ default: m.Termos })));
const Privacidade = paginaPreguicosa(() => import("./pages/Privacidade").then((m) => ({ default: m.Privacidade })));
const PublicoPage = paginaPreguicosa(() => import("./pages/PublicoPage").then((m) => ({ default: m.PublicoPage })));
const Blog = paginaPreguicosa(() => import("./pages/Blog").then((m) => ({ default: m.Blog })));
const BlogArtigo = paginaPreguicosa(() => import("./pages/BlogArtigo").then((m) => ({ default: m.BlogArtigo })));
const Ferramentas = paginaPreguicosa(() => import("./pages/Ferramentas").then((m) => ({ default: m.Ferramentas })));
const CalculadoraHonorarios = paginaPreguicosa(() =>
  import("./pages/Ferramentas").then((m) => ({ default: m.CalculadoraHonorarios }))
);
const ModeloProposta = paginaPreguicosa(() =>
  import("./pages/Ferramentas").then((m) => ({ default: m.ModeloProposta }))
);
const ModeloCronogramaDeObra = paginaPreguicosa(() =>
  import("./pages/ModeloCronogramaDeObra").then((m) => ({ default: m.ModeloCronogramaDeObra }))
);
const ModeloDiarioDeObra = paginaPreguicosa(() =>
  import("./pages/ModeloDiarioDeObra").then((m) => ({ default: m.ModeloDiarioDeObra }))
);
const Seguranca = paginaPreguicosa(() => import("./pages/Seguranca").then((m) => ({ default: m.Seguranca })));
const Demonstracao = paginaPreguicosa(() => import("./pages/Demonstracao").then((m) => ({ default: m.Demonstracao })));
const Catalogo = paginaPreguicosa(() => import("./pages/Catalogo").then((m) => ({ default: m.Catalogo })));
const RecursoPage = paginaPreguicosa(() => import("./pages/Catalogo").then((m) => ({ default: m.RecursoPage })));
const AgentesPage = paginaPreguicosa(() => import("./pages/Catalogo").then((m) => ({ default: m.AgentesPage })));
const SeoLanding = paginaPreguicosa(() => import("./pages/SeoLanding").then((m) => ({ default: m.SeoLanding })));
const CalculadoraMargem = paginaPreguicosa(() =>
  import("./pages/CalculadoraMargem").then((m) => ({ default: m.CalculadoraMargem }))
);
const NotFound = paginaPreguicosa(() => import("./pages/NotFound").then((m) => ({ default: m.NotFound })));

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
 * A marca do boot (spa.html, rota sem HTML pronto) cobre a landing até a primeira tela
 * pintar. Numa rota preguiçosa, o fallback do Suspense herda a marca e só a tira quando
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
 * do prerender, navegação no cliente), o véu com a marca.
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

/**
 * Espera e erro de uma rota. Página que não abre mostra o próprio HTML pronto, se o
 * visitante caiu nela; senão, o aviso com saída. Nunca o miolo vazio.
 */
function MioloDaRota({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <LimiteDaRota rota={pathname} fallback={conteudoProntoDe(pathname) ? <EsperaDaRota /> : <AvisoPaginaNaoAbriu />}>
      <Suspense fallback={<EsperaDaRota />}>{children}</Suspense>
    </LimiteDaRota>
  );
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
          <MioloDaRota>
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
          </MioloDaRota>
        </main>

        <LandingFooter />
        <BotaoWhatsapp />
        <CookieConsentBanner />
      </div>
    </LazyMotion>
  );
}
