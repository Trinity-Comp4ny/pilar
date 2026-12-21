import { Suspense, lazy, useEffect, useState } from "react";
import { carregarPullToRefresh } from "@/components/mobile/carregarPullToRefresh";
import { TELA_DE_TOQUE } from "@/lib/telaDeToque";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ManifestDoApp } from "@/components/instalar/ManifestDoApp";
import { toast } from "sonner";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { monitoring } from "@/lib/monitoring";
import { getSafeErrorMessage, getRawErrorMessage } from "@/lib/safeError";
import { avisarAssinaturaSuspensa, ehErroDeAssinaturaSuspensa } from "@/lib/assinaturaSuspensa";
import { jaReportadoPelaRede } from "@/lib/supabaseFetch";
import { usePageTracking } from "@/hooks/usePageTracking";
import { AuthProvider } from "@/contexts/AuthContext";
import { ImpersonationProvider } from "@/contexts/ImpersonationContext";
import { EntryVeil } from "@/components/motion/EntryVeil";
import { isEntryVeilMounted } from "@/components/motion/veilState";
import { dismissBoot } from "@/components/motion/boot";
import { PrivateRoute } from "./components/PrivateRoute";
import { ClientePrivateRoute } from "./components/ClientePrivateRoute";
import { CampoPrivateRoute } from "./components/CampoPrivateRoute";
import { AdminRoute } from "./components/AdminRoute";
import { UltraAdminRoute } from "./components/UltraAdminRoute";
import { FeatureRoute } from "./components/FeatureRoute";
import { ImpersonationBanner } from "./components/ImpersonationBanner";
import { TrialBanner } from "./components/TrialBanner";
import { SettingsModalProvider, useSettingsModal, type SettingsSection } from "./contexts/SettingsModalContext";
import { ValoresOcultosProvider } from "./contexts/ValoresOcultosContext";
import { entradaExternaPorHost } from "./lib/entradasExternas";
import { MARKETING_URL, isProductionAppHost } from "./lib/marketingSite";
import { env } from "./lib/env";
import { CADASTRO_ABERTO } from "./lib/contato";
import { useNovaVersao } from "./hooks/useNovaVersao";

// Modal de configuracoes: so monta quando o usuario abre. Estatico, arrastava os
// 6 paineis (empresa, pagamento, uso...) pro entry chunk e estourava o budget.
// Lazy: puxar para atualizar só serve em tela de toque; fora do bundle de entrada (teto apertado).
const PullToRefresh = lazy(carregarPullToRefresh);
const SettingsDialog = lazy(() =>
  import("./components/settings/SettingsDialog").then((m) => ({ default: m.SettingsDialog }))
);

// O modal só entra na árvore quando alguém abre as configurações: o login e as telas
// públicas não baixam esse código. Logado, ele é baixado em ocioso para abrir sem espera.
function SettingsDialogSobDemanda() {
  const { isOpen } = useSettingsModal();
  const [montado, setMontado] = useState(false);

  useEffect(() => {
    if (isOpen) setMontado(true);
  }, [isOpen]);

  if (!montado) return null;
  return (
    <Suspense fallback={null}>
      <SettingsDialog />
    </Suspense>
  );
}

const Checkout = lazy(() => import("./pages/checkout"));
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const Inicio = lazy(() => import("./pages/inicio"));
const Novidades = lazy(() => import("./pages/novidades"));
const Ajuda = lazy(() => import("./pages/ajuda"));
const MeusChamados = lazy(() => import("./pages/meus-chamados"));
const ArtigoAjuda = lazy(() => import("./pages/ajuda/Artigo"));
const ComprarTokens = lazy(() => import("./pages/comprar-tokens"));
const AutorizarApp = lazy(() => import("./pages/oauth/Autorizar"));
const MeuTrabalho = lazy(() => import("./pages/meu-trabalho"));
// Links antigos (aviso de reunião) abriam a Agenda como visão de Tarefas.
function TarefasOuAgenda() {
  const [params] = useSearchParams();
  if (params.get("visao") === "agenda") return <Navigate to="/gestao/agenda" replace />;
  return <MeuTrabalho />;
}
const Agenda = lazy(() => import("./pages/meu-trabalho/AgendaPagina"));
const Obras = lazy(() => import("./pages/obras"));
const ObraClima = lazy(() => import("./pages/obras/clima"));
const ObraDetalhe = lazy(() => import("./pages/obras/[id]"));
// Estimativa de obra (SPEC 136): um chunk só para lista, assistente e resultado.
const estimativaObra = () => import("./pages/obras/estimativa");
const EstimativasObra = lazy(() => estimativaObra().then((m) => ({ default: m.Estimativas })));
const NovaEstimativaObra = lazy(() => estimativaObra().then((m) => ({ default: m.NovaEstimativa })));
const EstimativaObraDetalhe = lazy(() => estimativaObra().then((m) => ({ default: m.EstimativaDetalhe })));
const EstimativaEscopoObra = lazy(() => estimativaObra().then((m) => ({ default: m.EstimativaEscopo })));
const PrecosEstimativaObra = lazy(() => estimativaObra().then((m) => ({ default: m.PrecosEmpresa })));
const Leads = lazy(() => import("./pages/leads"));
const Financeiro = lazy(() => import("./pages/Financeiro"));
const Projetos = lazy(() => import("./pages/Projetos"));
const Clientes = lazy(() => import("./pages/clientes"));
const ClienteDetalhe = lazy(() => import("./pages/clientes/[id]"));
const Fornecedores = lazy(() => import("./pages/fornecedores"));
const FornecedorDetalhe = lazy(() => import("./pages/fornecedores/[id]"));
const Pessoas = lazy(() => import("./pages/pessoas"));
const Metas = lazy(() => import("./pages/metas"));
const CompanySetup = lazy(() => import("./pages/CompanySetup"));
const ProfileSetup = lazy(() => import("./pages/ProfileSetup"));
// Reaceite dos Termos (só admin vê): fora do carregamento inicial, que tem teto de tamanho.
const AceiteTermosBanner = lazy(() =>
  import("./components/AceiteTermosBanner").then((m) => ({ default: m.AceiteTermosBanner }))
);
const Timesheet = lazy(() => import("./pages/Timesheet"));
const Chat = lazy(() => import("./pages/chat"));
const Propostas = lazy(() => import("./pages/propostas"));
const PropostaPagina = lazy(() => import("./pages/propostas/PropostaPagina"));
const ProjetoDetail = lazy(() => import("./pages/projetos/ProjetoDetail"));
const FluxosPage = lazy(() => import("./pages/projetos/fluxos/FluxosPage"));
const FluxoEditorPage = lazy(() => import("./pages/projetos/fluxos/FluxoEditorPage"));
const PropostaPublica = lazy(() => import("./pages/propostas/PropostaPublica"));
const ClienteLogin = lazy(() => import("./pages/cliente/ClienteLogin"));
const ClienteConvite = lazy(() => import("./pages/cliente/ClienteConvite"));
const EsqueciSenhaConvidado = lazy(() => import("./pages/convidado/EsqueciSenhaConvidado"));
const CotarPage = lazy(() => import("./pages/cotar/CotarPage"));
const CampoLogin = lazy(() => import("./pages/campo/CampoLogin"));
const CampoConvite = lazy(() => import("./pages/campo/CampoConvite"));
const CampoTrocarSenha = lazy(() => import("./pages/campo/CampoTrocarSenha"));
const CampoHome = lazy(() => import("./pages/campo/CampoHome"));
const CampoRegistrarDia = lazy(() => import("./pages/campo/CampoRegistrarDia"));
const CampoGravar = lazy(() => import("./pages/campo/CampoGravar"));
const ClienteDashboard = lazy(() => import("./pages/cliente/ClienteDashboard"));
const ClienteObraDetail = lazy(() => import("./pages/cliente/ClienteObraDetail"));
const ClienteProjetoDetail = lazy(() => import("./pages/cliente/ClienteProjetoDetail"));
const NotFound = lazy(() => import("./pages/NotFound"));
const StatusPage = lazy(() => import("./pages/status"));
const Admin = lazy(() => import("./pages/admin"));
// Portal ultra admin (SPEC 117): um chunk só, carregado na 1ª rota /ultra-admin.
const ultraAdmin = () => import("./pages/ultra-admin");
const UltraShell = lazy(() => ultraAdmin().then((m) => ({ default: m.UltraShell })));
const UltraVisaoGeral = lazy(() => ultraAdmin().then((m) => ({ default: m.VisaoGeral })));
const UltraEmpresas = lazy(() => ultraAdmin().then((m) => ({ default: m.Empresas })));
const UltraEmpresaDetalhe = lazy(() => ultraAdmin().then((m) => ({ default: m.EmpresaDetalhe })));
const UltraUsuarios = lazy(() => ultraAdmin().then((m) => ({ default: m.Usuarios })));
const UltraTestes = lazy(() => ultraAdmin().then((m) => ({ default: m.Testes })));
const UltraFuncionalidades = lazy(() => ultraAdmin().then((m) => ({ default: m.Funcionalidades })));
const UltraFeedback = lazy(() => ultraAdmin().then((m) => ({ default: m.Feedback })));
const UltraEmails = lazy(() => import("./pages/ultra-admin/Emails"));
const UltraComunicacao = lazy(() => import("./pages/ultra-admin/Comunicacao"));
const UltraReleases = lazy(() => ultraAdmin().then((m) => ({ default: m.Releases })));
const UltraAjudaLacunas = lazy(() => ultraAdmin().then((m) => ({ default: m.AjudaLacunas })));
const UltraSatisfacao = lazy(() => ultraAdmin().then((m) => ({ default: m.Satisfacao })));
const UltraDoresMercado = lazy(() => ultraAdmin().then((m) => ({ default: m.DoresMercado })));
const UltraReunioes = lazy(() => ultraAdmin().then((m) => ({ default: m.Reunioes })));
const UltraReuniaoDetalhe = lazy(() => ultraAdmin().then((m) => ({ default: m.ReuniaoDetalhe })));
const UltraProspeccao = lazy(() => ultraAdmin().then((m) => ({ default: m.Prospeccao })));
const UltraCerebro = lazy(() => ultraAdmin().then((m) => ({ default: m.Cerebro })));
const UltraComunicados = lazy(() => ultraAdmin().then((m) => ({ default: m.Comunicados })));
const UltraAparencia = lazy(() => ultraAdmin().then((m) => ({ default: m.Aparencia })));
const UltraPrevias = lazy(() => ultraAdmin().then((m) => ({ default: m.Previas })));
const UltraAtividade = lazy(() => ultraAdmin().then((m) => ({ default: m.Atividade })));
const UltraIncidentes = lazy(() => ultraAdmin().then((m) => ({ default: m.Incidentes })));
const UltraCustosIa = lazy(() => ultraAdmin().then((m) => ({ default: m.CustosIa })));
const UltraEstimativa = lazy(() => ultraAdmin().then((m) => ({ default: m.Estimativa })));
const UltraPedidosLgpd = lazy(() => ultraAdmin().then((m) => ({ default: m.PedidosLgpd })));
const UltraTimeCentral = lazy(() => ultraAdmin().then((m) => ({ default: m.TimeCentral })));
const UltraTimeAgente = lazy(() => ultraAdmin().then((m) => ({ default: m.TimeAgenteFicha })));
const MfaChallengePage = lazy(() => import("./pages/MfaChallengePage"));
const MfaSetupPage = lazy(() => import("./pages/MfaSetupPage"));
const PasswordReset = lazy(() => import("./pages/PasswordReset"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const SemAcesso = lazy(() => import("./pages/SemAcesso"));

/**
 * Falha do react-query que a camada de rede (supabaseFetch) ainda não reportou: sem duplicar, e
 * com fingerprint por origem para não virar tudo uma issue só, "Erro inesperado".
 */
function reportarFalha(origem: "query" | "mutation", err: unknown, extra: Record<string, unknown>, chave = "") {
  if (jaReportadoPelaRede(err)) return;
  // Supabase retorna PostgrestError (objeto plano, não instanceof Error);
  // sem isso o Sentry recebia "[object Object]" e perdia a causa real.
  const raw = getRawErrorMessage(err) || "Erro inesperado";
  monitoring.captureException(
    err instanceof Error ? err : new Error(raw),
    { source: `react-query.${origem}`, ...extra },
    { fingerprint: ["react-query", origem, chave, raw] }
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 15,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      onError: (error, variables) => {
        toast.error(getSafeErrorMessage(error));
        if (ehErroDeAssinaturaSuspensa(error)) avisarAssinaturaSuspensa();
        reportarFalha("mutation", error, { variables });
      },
    },
  },
});

queryClient.getQueryCache().subscribe((event) => {
  if (event.type === "updated" && event.action.type === "error") {
    const { queryKey } = event.query;
    reportarFalha("query", event.action.error, { queryKey }, String(queryKey[0]));
  }
});

// Redireciona uma rota flat antiga para a aninhada, preservando o sufixo
// (ex.: /clientes/123 → /gestao/clientes/123) e a query. Usado nas rotas de
// compatibilidade após a reorg de rotas por módulo (ADR 0016).
function RedirectPrefix({ from, to }: { from: string; to: string }) {
  const location = useLocation();
  const rest = location.pathname.startsWith(from) ? location.pathname.slice(from.length) : "";
  return <Navigate to={`${to}${rest}${location.search}`} replace />;
}

// Conteúdo público (landing, planos, termos, privacidade) vive em
// pilarsoft.com.br (apps/marketing, ADR 0021/0025); estas rotas só existem
// aqui pra quem ainda tem o link antigo salvo.
function ExternalRedirect({ path = "" }: { path?: string }) {
  const navigate = useNavigate();

  useEffect(() => {
    // Fora de app.pilarsoft.com.br (staging, preview, localhost) não existe
    // marketing correspondente: cair no /login local em vez de vazar pro
    // marketing de PRODUÇÃO (ver isProductionAppHost).
    if (!isProductionAppHost()) {
      navigate("/login", { replace: true });
      return;
    }
    window.location.replace(`${MARKETING_URL}${path}`);
  }, [path, navigate]);
  return null;
}

// Status page fora da nossa infra (ADR 0047): se o app ou o Supabase caem, ela continua
// no ar. A /status interna fica só como fallback enquanto VITE_STATUS_URL não existe.
function StatusExterna() {
  useEffect(() => {
    if (env.VITE_STATUS_URL) window.location.replace(env.VITE_STATUS_URL);
  }, []);
  return null;
}

// /profile, /company e /billing viraram abas do SettingsDialog (modal, sem rota
// própria). Link antigo abre a aba certa em vez de cair no NotFound.
function SettingsRedirect({ section }: { section: SettingsSection }) {
  const { openSettings } = useSettingsModal();
  const navigate = useNavigate();

  useEffect(() => {
    openSettings(section);
    navigate("/inicio", { replace: true });
  }, [section, openSettings, navigate]);

  return null;
}

// Avisa o usuário quando o servidor já está servindo outro deploy. Fica aqui
// fora dos providers de auth porque não depende de sessão: bundle velho é
// bundle velho, logado ou não.
function AvisoDeVersao() {
  useNovaVersao();
  return null;
}

// A marca do boot (index.html) sai quando a primeira tela pinta. Se a primeira
// tela é um véu de entrada, ele herda a marca e a tira quando o app abrir.
function SoltaBoot() {
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (!isEntryVeilMounted()) dismissBoot();
    }, 0);
    return () => window.clearTimeout(id);
  }, []);
  return null;
}

const rotasPortal = (
  <>
    <Route path="/portal/*" element={<Navigate to="/cliente/login" replace />} />
    <Route path="/cliente/login" element={<ClienteLogin />} />
    <Route path="/cliente/convite" element={<ClienteConvite />} />
    <Route path="/cliente/esqueci-senha" element={<EsqueciSenhaConvidado produto="portal" />} />
    <Route path="/cliente" element={<ClientePrivateRoute />}>
      <Route path="dashboard" element={<ClienteDashboard />} />
      <Route path="projeto/:id" element={<ClienteProjetoDetail />} />
      <Route path="projeto/:id/financeiro" element={<ClienteProjetoDetail />} />
      <Route path="projeto/:id/entregas" element={<ClienteProjetoDetail />} />
      <Route path="projeto/:id/arquivos" element={<ClienteProjetoDetail />} />
      <Route path="obra/:id" element={<ClienteObraDetail />} />
    </Route>
  </>
);

const rotasCampo = (
  <>
    <Route path="/campo/login" element={<CampoLogin />} />
    <Route path="/campo/convite" element={<CampoConvite />} />
    <Route path="/campo/esqueci-senha" element={<EsqueciSenhaConvidado produto="campo" />} />
    <Route path="/campo/senha" element={<CampoTrocarSenha />} />
    <Route path="/campo" element={<CampoPrivateRoute />}>
      <Route index element={<CampoHome />} />
      <Route path="dia" element={<CampoRegistrarDia />} />
      <Route path="gravar" element={<CampoGravar />} />
    </Route>
  </>
);

function RotasDaEntradaExterna({ entrada }: { entrada: "campo" | "portal" }) {
  const destino = entrada === "campo" ? "/campo" : "/cliente/dashboard";

  return (
    <Suspense fallback={<EntryVeil />}>
      <Routes>
        {entrada === "campo" ? rotasCampo : rotasPortal}
        <Route path="*" element={<Navigate to={destino} replace />} />
      </Routes>
    </Suspense>
  );
}

const App = () => {
  const entrada = entradaExternaPorHost(window.location.hostname);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <AvisoDeVersao />
          <SoltaBoot />
          <BrowserRouter>
            <PageTracker />
            {TELA_DE_TOQUE && (
              <Suspense fallback={null}>
                <PullToRefresh />
              </Suspense>
            )}
            <ManifestDoApp />
            {entrada && <RotasDaEntradaExterna entrada={entrada} />}
            {!entrada && (
              <AuthProvider>
                <ImpersonationProvider>
                  <SettingsModalProvider>
                    <ValoresOcultosProvider>
                      <ImpersonationBanner />
                      <TrialBanner />
                      {/* Só a janela (após a vigência); a faixa fica no Layout, depois do skip link. */}
                      <Suspense fallback={null}>
                        <AceiteTermosBanner modo="janela" />
                      </Suspense>
                      <Suspense fallback={<EntryVeil />}>
                        <Routes>
                          <Route path="/" element={<ExternalRedirect />} />
                          <Route path="/planos" element={<ExternalRedirect path="/planos" />} />
                          <Route path="/termos" element={<ExternalRedirect path="/termos" />} />
                          <Route path="/privacidade" element={<ExternalRedirect path="/privacidade" />} />
                          <Route path="/checkout" element={<Checkout />} />
                          <Route path="/proposta-compartilhada" element={<PropostaPublica />} />
                          <Route path="/login" element={<Login />} />
                          <Route
                            path="/cadastro"
                            element={CADASTRO_ABERTO ? <Signup /> : <Navigate to="/login" replace />}
                          />
                          <Route path="/auth/callback" element={<AuthCallback />} />
                          <Route path="/forgot-password" element={<ForgotPassword />} />
                          <Route path="/reset-password" element={<PasswordReset />} />
                          <Route path="/status" element={env.VITE_STATUS_URL ? <StatusExterna /> : <StatusPage />} />

                          {/* Fora do grupo PrivateRoute de propósito: checkout de compra de
                          tokens é full-bleed (mesmo tratamento visual do /checkout público,
                          SPEC 082), sem a sidebar do app. Guarda de autenticação própria
                          dentro do componente, mesmo padrão de /profile-setup. */}
                          <Route path="/comprar-tokens" element={<ComprarTokens />} />

                          {/* Tela de autorização do conector (SPEC 151): ChatGPT/Claude mandam o
                          usuário para cá pelo OAuth do Supabase Auth. Fora do PrivateRoute: sem
                          login ela guarda o pedido e manda para o login, e o PrivateRoute retoma. */}
                          <Route path="/oauth/autorizar" element={<AutorizarApp />} />

                          <Route element={<PrivateRoute />}>
                            <Route path="/inicio" element={<Inicio />} />
                            <Route path="/novidades" element={<Novidades />} />
                            <Route path="/ajuda" element={<Ajuda />} />
                            <Route path="/meus-chamados" element={<MeusChamados />} />
                            <Route path="/ajuda/:slug" element={<ArtigoAjuda />} />

                            {/* ===== Rotas aninhadas por módulo (ADR 0016) ===== */}

                            {/* Obras (reaberto — ADR 0011, spec 015): fase de execução do projeto. */}
                            <Route element={<FeatureRoute feature="obras" />}>
                              <Route path="/obras" element={<Obras />} />
                              {/* Sub-features do módulo Obras (spec 035): gate próprio,
                              herda o módulo ligado via parent em features.ts. */}
                              <Route element={<FeatureRoute feature="obras_clima" />}>
                                <Route path="/obras/clima" element={<ObraClima />} />
                              </Route>
                              {/* Estimativa paramétrica (SPEC 136): feature opt-in por empresa. */}
                              <Route element={<FeatureRoute feature="estimativa_obra" />}>
                                <Route path="/obras/estimativas" element={<EstimativasObra />} />
                                <Route path="/obras/estimativas/nova" element={<NovaEstimativaObra />} />
                                <Route path="/obras/estimativas/escopo/nova" element={<EstimativaEscopoObra />} />
                                <Route path="/obras/estimativas/escopo/:id" element={<EstimativaEscopoObra />} />
                                <Route path="/obras/estimativas/precos" element={<PrecosEstimativaObra />} />
                                <Route path="/obras/estimativas/:id" element={<EstimativaObraDetalhe />} />
                                <Route path="/obras/estimativas/:id/editar" element={<NovaEstimativaObra />} />
                              </Route>
                              <Route path="/obras/:id" element={<ObraDetalhe />} />
                            </Route>

                            {/* Gestão: /gestao abre a primeira aba; cada aba vive em /gestao/*. */}
                            <Route path="/gestao" element={<Navigate to="/gestao/tarefas" replace />} />
                            <Route element={<FeatureRoute feature="meu_trabalho" />}>
                              <Route path="/gestao/tarefas" element={<TarefasOuAgenda />} />
                              <Route path="/gestao/agenda" element={<Agenda />} />
                            </Route>
                            <Route element={<FeatureRoute feature="leads" />}>
                              <Route path="/gestao/leads" element={<Leads />} />
                              <Route path="/gestao/leads/:id" element={<Leads />} />
                            </Route>
                            <Route element={<FeatureRoute feature="clientes" />}>
                              <Route path="/gestao/clientes" element={<Clientes />} />
                              <Route path="/gestao/clientes/:id" element={<ClienteDetalhe />} />
                            </Route>
                            <Route element={<FeatureRoute feature="propostas" />}>
                              <Route path="/gestao/propostas" element={<Propostas />} />
                              <Route path="/gestao/propostas/nova" element={<PropostaPagina />} />
                              <Route path="/gestao/propostas/:id" element={<PropostaPagina />} />
                            </Route>
                            {/* Fornecedor é cadastro da empresa: serve a projeto e a obra. */}
                            <Route element={<FeatureRoute feature="obras_fornecedores" />}>
                              <Route path="/gestao/fornecedores" element={<Fornecedores />} />
                              <Route path="/gestao/fornecedores/:id" element={<FornecedorDetalhe />} />
                            </Route>
                            {/* Financeiro: gate de módulo da empresa + RLS. Desde o
                          ADR 0029 não há recorte por usuário. */}
                            <Route element={<FeatureRoute feature="financeiro" />}>
                              <Route path="/gestao/financeiro" element={<Financeiro />} />
                            </Route>
                            {/* Equipe (RH: cadastro; salário nunca sai daqui, é mascarado por
                          can_view_folha() em pessoas_safe independente de role): admin sempre
                          vê, coordenador só com concessão explícita (financeiro/equipe/metas). */}
                            <Route element={<FeatureRoute feature="pessoas" />}>
                              <Route path="/gestao/equipe" element={<Pessoas />} />
                            </Route>
                            <Route element={<FeatureRoute feature="metas" />}>
                              <Route path="/gestao/metas" element={<Metas />} />
                            </Route>
                            <Route element={<FeatureRoute feature="timesheet" />}>
                              <Route path="/gestao/timesheet" element={<Timesheet />} />
                            </Route>
                            {/* Projetos (coleção + lentes de recorte; a lente vem do pathname).
                          Estáticas antes de /projetos/:id para o segmento estático vencer. */}
                            <Route element={<FeatureRoute feature="projetos" />}>
                              <Route path="/projetos" element={<Projetos />} />
                              <Route path="/projetos/disciplinas" element={<Projetos />} />
                              <Route path="/projetos/cronograma" element={<Projetos />} />
                              <Route
                                path="/projetos/calendario"
                                element={<Navigate to="/projetos/cronograma" replace />}
                              />
                              <Route path="/projetos/fluxos" element={<FluxosPage />} />
                              <Route path="/projetos/fluxos/:fluxoId" element={<FluxoEditorPage />} />
                              <Route path="/projetos/:id" element={<ProjetoDetail />} />
                            </Route>
                            <Route element={<FeatureRoute feature="mapa" />}>
                              <Route path="/projetos/mapa" element={<Projetos />} />
                            </Route>

                            {/* Agentes (transversal, fora do switcher de módulo). */}
                            <Route element={<FeatureRoute feature="ai_chat" />}>
                              <Route path="/agentes" element={<Chat />} />
                            </Route>

                            {/* ===== Compat: rotas flat antigas → aninhadas. RedirectPrefix
                          preserva o sufixo (/:id) e a query. ===== */}
                            <Route path="/dashboard" element={<Navigate to="/inicio" replace />} />
                            <Route path="/chat" element={<Navigate to="/agentes" replace />} />
                            <Route
                              path="/meu-trabalho/*"
                              element={<RedirectPrefix from="/meu-trabalho" to="/gestao/tarefas" />}
                            />
                            <Route
                              path="/gestao/meu-trabalho/*"
                              element={<RedirectPrefix from="/gestao/meu-trabalho" to="/gestao/tarefas" />}
                            />
                            <Route path="/leads/*" element={<RedirectPrefix from="/leads" to="/gestao/leads" />} />
                            <Route
                              path="/clientes/*"
                              element={<RedirectPrefix from="/clientes" to="/gestao/clientes" />}
                            />
                            <Route
                              path="/financeiro/*"
                              element={<RedirectPrefix from="/financeiro" to="/gestao/financeiro" />}
                            />
                            <Route path="/equipe/*" element={<RedirectPrefix from="/equipe" to="/gestao/equipe" />} />
                            <Route path="/pessoas/*" element={<RedirectPrefix from="/pessoas" to="/gestao/equipe" />} />
                            <Route path="/metas/*" element={<RedirectPrefix from="/metas" to="/gestao/metas" />} />
                            <Route
                              path="/documentos/*"
                              element={<RedirectPrefix from="/documentos" to="/gestao/propostas" />}
                            />
                            <Route
                              path="/propostas/*"
                              element={<RedirectPrefix from="/propostas" to="/gestao/propostas" />}
                            />
                            <Route
                              path="/timesheet/*"
                              element={<RedirectPrefix from="/timesheet" to="/gestao/timesheet" />}
                            />
                            <Route
                              path="/fornecedores/*"
                              element={<RedirectPrefix from="/fornecedores" to="/gestao/fornecedores" />}
                            />
                            <Route
                              path="/obras/fornecedores/*"
                              element={<RedirectPrefix from="/obras/fornecedores" to="/gestao/fornecedores" />}
                            />
                            <Route path="/calendario/*" element={<Navigate to="/projetos/cronograma" replace />} />
                            <Route path="/disciplinas" element={<Navigate to="/projetos/disciplinas" replace />} />
                            <Route path="/cronograma" element={<Navigate to="/projetos/cronograma" replace />} />
                            <Route path="/mapa" element={<Navigate to="/projetos/mapa" replace />} />
                            <Route
                              path="/relatorios"
                              element={<Navigate to="/gestao/financeiro?tab=relatorios" replace />}
                            />

                            {/* Revisão IA virou aba dentro de Agentes; redireciona links antigos.
                          O gate de admin (ACH-ADM-01) agora vive na própria aba. */}
                            <Route path="/revisao-ia" element={<Navigate to="/agentes" replace />} />
                            <Route path="/company-setup" element={<CompanySetup />} />
                            <Route path="/profile-setup" element={<ProfileSetup />} />
                            <Route path="/profile" element={<SettingsRedirect section="conta" />} />
                            <Route path="/seguranca" element={<SettingsRedirect section="seguranca" />} />
                            <Route path="/company" element={<SettingsRedirect section="empresa" />} />
                            <Route path="/billing" element={<SettingsRedirect section="pagamento" />} />

                            <Route path="/mfa" element={<MfaChallengePage />} />
                            <Route path="/mfa/setup" element={<MfaSetupPage />} />
                            <Route path="/sem-acesso" element={<SemAcesso />} />

                            <Route element={<AdminRoute />}>
                              <Route path="/admin" element={<Admin />} />
                            </Route>

                            <Route element={<UltraAdminRoute />}>
                              <Route path="/ultra-admin" element={<UltraShell />}>
                                <Route index element={<UltraVisaoGeral />} />
                                <Route path="empresas" element={<UltraEmpresas />} />
                                <Route path="empresas/:id" element={<UltraEmpresaDetalhe />} />
                                <Route path="usuarios" element={<UltraUsuarios />} />
                                <Route path="testes" element={<UltraTestes />} />
                                <Route path="funcionalidades" element={<UltraFuncionalidades />} />
                                <Route path="feedback" element={<UltraFeedback />} />
                                <Route path="emails" element={<UltraEmails />} />
                                <Route path="comunicacao" element={<UltraComunicacao />} />
                                <Route path="releases" element={<UltraReleases />} />
                                <Route path="ajuda" element={<UltraAjudaLacunas />} />
                                <Route path="satisfacao" element={<UltraSatisfacao />} />
                                <Route path="dores" element={<UltraDoresMercado />} />
                                <Route path="reunioes" element={<UltraReunioes />} />
                                <Route path="reunioes/:id" element={<UltraReuniaoDetalhe />} />
                                <Route path="prospeccao" element={<UltraProspeccao />} />
                                <Route path="cerebro" element={<UltraCerebro />} />
                                <Route path="comunicados" element={<UltraComunicados />} />
                                <Route path="previas" element={<UltraPrevias />} />
                                <Route path="aparencia" element={<UltraAparencia />} />
                                <Route path="atividade" element={<UltraAtividade />} />
                                <Route path="incidentes" element={<UltraIncidentes />} />
                                <Route path="custos-ia" element={<UltraCustosIa />} />
                                <Route path="estimativa" element={<UltraEstimativa />} />
                                <Route path="lgpd" element={<UltraPedidosLgpd />} />
                                <Route path="time" element={<UltraTimeCentral />} />
                                <Route path="time/:agente" element={<UltraTimeAgente />} />
                                <Route path="*" element={<Navigate to="/ultra-admin" replace />} />
                              </Route>
                            </Route>
                          </Route>

                          <Route
                            path="/rentabilidade"
                            element={<Navigate to="/gestao/financeiro?tab=rentabilidade" replace />}
                          />

                          {rotasPortal}

                          {/* Cotação por link (SPEC 144): o fornecedor preenche preço e prazo, sem login */}
                          <Route path="/cotar/:token" element={<CotarPage />} />

                          {rotasCampo}

                          <Route path="*" element={<NotFound />} />
                        </Routes>
                      </Suspense>
                      <SettingsDialogSobDemanda />
                    </ValoresOcultosProvider>
                  </SettingsModalProvider>
                </ImpersonationProvider>
              </AuthProvider>
            )}
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

function PageTracker() {
  usePageTracking();
  return null;
}

export default App;
