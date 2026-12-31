import { NavLink } from "react-router-dom";
import { IconHome } from "@tabler/icons-react";
import { ChevronsUpDown, Zap, PanelLeftClose, PanelLeftOpen, Megaphone } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { Logo } from "@/components/Logo";
import { AvatarStack } from "@/components/AvatarStack";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IndicadorDeslizante } from "@/components/motion/IndicadorDeslizante";
import { TooltipProvider } from "@/components/ui/tooltip";
import { iconePainel, itemPainel, TITULO_GRUPO } from "@/components/menu/estilos";
import { PainelDaPaginaContext } from "@/components/menu/painelDaPaginaContext";
import { ContadorAviso, ItemTrilho, PontoAviso } from "@/components/menu/ItemTrilho";
import { cn } from "@/lib/utils";
import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useSettingsModal } from "@/contexts/SettingsModalContext";
import { usePermissions } from "@/hooks/usePermissions";
import { NotificationInbox } from "@/components/NotificationInbox";
import { CommandPaletteHint } from "@/components/CommandPaletteHint";
import { useMcpFinanceiroCount } from "@/hooks/useMcpFinanceiroCount";
import { usePendenciasAgentes } from "@/hooks/useEscopos";
import { useModuleNav } from "@/hooks/useModuleNav";
import { MODULES, type ModuleId, type ModuleMenuItem } from "@/lib/modules";
import { PANEL_WIDTH, RAIL_WIDTH, telaEstreitaParaPainel } from "@/lib/shellLayout";
import { ULTRA_ADMIN_BASE, ULTRA_GRUPOS, ULTRA_SECOES, isUltraAdminPath, ultraSecaoAtiva } from "@/lib/ultraAdminNav";
import { usePendenciasObras } from "@/hooks/usePendenciasObras";
import { ContadorPendencias } from "@/components/ContadorPendencias";
import { useFeedbackNovosCount } from "@/hooks/useFeedbackNovosCount";
import { useNovidades } from "@/hooks/useNovidades";

// Shell dos 3 pilares (spec 001-shell-3-pilares): o menu vem do mapa central de
// módulos. Desktop em duas colunas: trilho fixo à esquerda (só ícones: Início, módulos,
// Agentes e sino), sempre visível, e painel recolhível (⌘B) com busca, itens do módulo
// ativo, cartão que a pessoa escolhe e conta. Recolhido, busca e conta descem para o trilho.
// Verde cheio marca o módulo; verde suave, a página dentro dele (ADR 0068). O trilho é apresentação; autorização continua em usePermissions.
// Em mobile (< 768px), esta sidebar não renderiza mais nada: a navegação vira
// `<BottomNav />` + `<ModuleChipNav />` (spec 097 / ADR 0040), montados direto no
// shell (`Layout.tsx`/`PageLayout.tsx`). `useModuleNav` é o hook compartilhado
// entre a sidebar desktop e os dois componentes mobile.
type MenuItem = ModuleMenuItem;

// Formulário e anotador de print pesados só são usados ao abrir Feedback.

// O menu do Início traz as consultas do Hoje: fora do carregamento inicial.
const PainelInicio = lazy(() => import("@/components/menu/PainelInicio").then((m) => ({ default: m.PainelInicio })));

// Menu da conta: baixa quando o ponteiro ou o foco chega no botão, antes de o menu abrir.
const carregarMenuConta = () => import("@/components/menu/MenuConta");
const MenuConta = lazy(() => carregarMenuConta().then((m) => ({ default: m.MenuConta })));

const BOTAO_PAINEL =
  "grid h-8 w-8 shrink-0 place-items-center rounded-control text-muted-foreground transition-colors hover:bg-black/5 hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

// O cartão traz as consultas de caixa, painel e créditos: fora do carregamento inicial.
const CartaoMenu = lazy(() => import("@/components/menu/CartaoMenu").then((m) => ({ default: m.CartaoMenu })));

export function AppSidebar() {
  const { state, isMobile, toggleSidebar, setOpen } = useSidebar();
  const { user, profile } = useAuth();
  const { isOpen: isSettingsOpen } = useSettingsModal();
  // Contador de pendências de agente no item "Agentes" (spec 084) — sem isso, o trabalho
  // dos agentes proativos (ex. guardião de margem) fica invisível pra quem não abre /agentes.
  const { data: pendenciasAgentes } = usePendenciasAgentes();
  const numPendenciasAgentes = (pendenciasAgentes?.length ?? 0) + useMcpFinanceiroCount();
  const {
    currentPath,
    currentView,
    routeModule,
    activeModule,
    moduleGroups,
    empresaItems,
    visibleModules,
    selectModule,
  } = useModuleNav();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  // Fica montado depois da 1ª abertura, para o menu também sair com a animação dele.
  const [contaMontada, setContaMontada] = useState(false);
  const abrirConta = (aberto: boolean) => {
    setIsUserMenuOpen(aberto);
    if (aberto) setContaMontada(true);
  };

  const isUserRouteActive = currentPath.startsWith("/admin") || isSettingsOpen;

  const userName = profile
    ? [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim() || user?.email || "Usuário"
    : (user?.user_metadata as { nome?: string } | null | undefined)?.nome || user?.email || "Usuário";

  const userEmail = user?.email ?? null;
  const collapsed = state === "collapsed";
  const { isUltraAdmin } = usePermissions();
  // Portal ultra admin (SPEC 117): item próprio no trilho e, dentro dele, o
  // painel troca os itens do módulo pelas seções do portal.
  const onUltra = isUltraAdmin && isUltraAdminPath(currentPath);
  const ultraAtiva = onUltra ? ultraSecaoAtiva(currentPath) : null;
  const { data: feedbackNovos = 0 } = useFeedbackNovosCount(isUltraAdmin);
  const { pendentes: novidades } = useNovidades();
  const { data: pendenciasObras } = usePendenciasObras();

  // No topo do painel vai o módulo aberto: diz de quem são os itens logo abaixo.
  // No Início o painel é dele, e não o do último módulo aberto.
  const noInicio = currentPath === "/inicio";
  // Em Agentes o painel é o histórico de conversas, que a própria página põe ali.
  const emAgentes = currentPath.startsWith("/agentes");
  const tituloPainel = onUltra
    ? "Portal ultra"
    : noInicio
      ? "Início"
      : emAgentes
        ? "Agentes"
        : MODULES[activeModule].label;

  // Painel flutuante: recolhido numa tela estreita, escolher um módulo abre o painel por cima
  // do conteúdo, sem empurrar a página nem mudar a escolha salva. Fecha ao escolher um link
  // (do painel ou do trilho), ao clicar fora ou com Esc. Escolher o módulo também navega para
  // a 1ª tela dele, então fechar "ao mudar de rota" sumiria com o painel na hora. Em tela larga,
  // abrir o painel segue fixando (empurra o conteúdo).
  const [flutuante, setFlutuante] = useState(false);
  // Página com menu próprio (ex.: projeto aberto) ocupa o lugar dos itens do módulo.
  const { ocupado: ocupadoPelaPagina, setEl: setPainelDaPagina } = useContext(PainelDaPaginaContext);
  const raizRef = useRef<HTMLDivElement>(null);
  const painelVisivel = !collapsed || flutuante;

  useEffect(() => {
    if (!flutuante) return;
    const fora = (e: MouseEvent) => {
      const alvo = e.target as Element;
      // Menu e confirmação abertos a partir do painel vivem fora dele na página, mas são dele.
      if (alvo.closest?.("[role=menu],[role$=dialog]")) return;
      if (raizRef.current && !raizRef.current.contains(alvo)) setFlutuante(false);
    };
    // Esc já usado por um menu ou campo do painel não fecha o painel junto.
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && setFlutuante(false);
    // Conteúdo que a página põe no painel (portal) avisa por atributo quando a escolha encerra o menu.
    const escolheu = (e: MouseEvent) => (e.target as Element).closest?.("[data-fecha-painel]") && setFlutuante(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    document.addEventListener("click", escolheu);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
      document.removeEventListener("click", escolheu);
    };
  }, [flutuante]);

  // Trocar de módulo pelo trilho mostra o painel: quem clica quer ver os itens dele.
  const mostrarPainel = () => {
    if (!collapsed) return;
    if (telaEstreitaParaPainel()) setFlutuante(true);
    else setOpen(true);
  };
  const handleSelectModule = (id: ModuleId) => {
    mostrarPainel();
    selectModule(id);
  };

  // Fixar o painel flutuante: vira painel aberto de verdade (empurra o conteúdo, fica salvo).
  const fixarPainel = () => {
    setFlutuante(false);
    setOpen(true);
  };

  // Rota filha (ex.: /gestao/clientes/:id) mantém o item do pai marcado. O item mais
  // específico que casa vence, para /projetos não engolir /projetos/disciplinas.
  const casaRota = (itemPath: string) => currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
  const isItemActive = (itemPath: string, itemView: string | null) => {
    if (!casaRota(itemPath)) return false;
    if (currentPath === itemPath && currentView !== itemView) return false;
    const maisEspecifico = moduleGroups.some(({ entries }) =>
      entries.some(({ item: outro }) => {
        const outroPath = outro.url.split("?")[0];
        return outroPath.length > itemPath.length && casaRota(outroPath);
      })
    );
    return !maisEspecifico;
  };

  const renderItem = (item: MenuItem, navProps: { disabled: boolean; title: string }) => {
    const [itemPath, itemQuery] = item.url.split("?");
    const itemView = itemQuery ? new URLSearchParams(itemQuery).get("view") : null;
    const isActive = isItemActive(itemPath, itemView);
    const Icon = item.icon;

    if (navProps.disabled) {
      return (
        <span
          key={item.title}
          className="flex min-h-9 cursor-not-allowed items-center gap-2.5 rounded-control px-2.5 text-sm opacity-40"
          title={navProps.title || item.title}
          aria-disabled
        >
          <Icon className="h-[18px] w-[18px] shrink-0" />
          <span className="truncate">{item.title}</span>
        </span>
      );
    }

    return (
      <NavLink
        key={item.title}
        to={item.url}
        end={false}
        data-ativo={isActive}
        title={item.title}
        className={itemPainel(isActive)}
      >
        <Icon className={iconePainel(isActive)} />
        <span className="flex-1 truncate">{item.title}</span>
        {itemPath === "/obras" && <ContadorPendencias total={pendenciasObras?.total ?? 0} />}
        {item.badge === "novo" && (
          <span className="rounded-tag bg-brand px-1.5 py-1 text-xs font-medium leading-none text-ink">Novo</span>
        )}
        {item.badge === "em breve" && (
          <span className="rounded-tag bg-black/5 px-1.5 py-1 text-xs leading-none text-muted-foreground">
            Em breve
          </span>
        )}
      </NavLink>
    );
  };

  const conta = (
    <DropdownMenu open={isUserMenuOpen} onOpenChange={abrirConta}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={novidades.temDestaque ? "Menu do usuário, há novidades na Pilar" : "Menu do usuário"}
          title={userName}
          onPointerEnter={() => void carregarMenuConta()}
          onFocus={() => void carregarMenuConta()}
          className={cn(
            "relative flex shrink-0 items-center rounded-control transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
            painelVisivel ? "w-full gap-2.5 px-2 py-1.5 text-left" : "h-10 w-10 justify-center",
            isUserRouteActive || isUserMenuOpen ? "bg-black/5" : "hover:bg-black/5"
          )}
        >
          <AvatarStack pessoas={[{ nome: userName, avatarUrl: profile?.avatar_url }]} size="xs" />
          {painelVisivel && (
            <>
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{userName}</span>
              {novidades.temDestaque && <span className="h-2 w-2 shrink-0 rounded-full bg-ink" />}
              <ChevronsUpDown size={16} className="shrink-0 text-muted-foreground" aria-hidden />
            </>
          )}
          {!painelVisivel && novidades.temDestaque && <PontoAviso />}
        </button>
      </DropdownMenuTrigger>
      <Suspense fallback={null}>
        {contaMontada && (
          <MenuConta
            userName={userName}
            userEmail={userEmail}
            temNovidade={novidades.temDestaque}
            noPainel={painelVisivel}
          />
        )}
      </Suspense>
    </DropdownMenu>
  );

  const rail = (
    <TooltipProvider delayDuration={300}>
      <div
        className="flex h-full flex-col items-center gap-3 border-r border-black/5 bg-surface-rail py-3"
        style={{ width: RAIL_WIDTH }}
      >
        {/* Com o painel recolhido, a marca dá lugar ao botão que o abre. */}
        {painelVisivel ? (
          <span className="grid h-10 w-10 shrink-0 place-items-center">
            <Logo size="xs" variant="mark" />
          </span>
        ) : (
          <ItemTrilho icon={PanelLeftOpen} rotulo="Expandir menu" ativo={false} onClick={toggleSidebar} />
        )}

        <nav
          aria-label="Módulos"
          className="relative isolate flex w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto pt-0.5 scrollbar-none"
        >
          <IndicadorDeslizante className="rounded-control bg-brand" />
          <ItemTrilho icon={IconHome} rotulo="Início" to="/inicio" ativo={currentPath === "/inicio"} />

          {visibleModules.map((id) => {
            const m = MODULES[id];
            return (
              <ItemTrilho
                key={id}
                icon={m.icon}
                rotulo={m.emBreve ? `${m.label} (em breve)` : m.label}
                nome={m.label}
                ativo={routeModule === id}
                onClick={() => handleSelectModule(id)}
              />
            );
          })}

          {/* Transversais (Agentes): contador de pendências no ícone (spec 084) */}
          {empresaItems.map(({ item }) => {
            const pendencias = item.url === "/agentes" ? numPendenciasAgentes : 0;
            return (
              <ItemTrilho
                key={item.title}
                icon={item.icon}
                rotulo={item.title}
                nome={pendencias > 0 ? `${item.title}, ${pendencias} pendências` : undefined}
                to={item.url}
                // Agentes tem painel próprio (as conversas): abre junto, como nos módulos.
                onClick={item.url === "/agentes" ? mostrarPainel : undefined}
                ativo={currentPath.startsWith(item.url)}
                aviso={pendencias > 0 && <ContadorAviso total={pendencias} />}
              />
            );
          })}

          {isUltraAdmin && (
            <ItemTrilho
              icon={Zap}
              rotulo="Portal ultra admin"
              nome={feedbackNovos > 0 ? `Portal ultra admin, ${feedbackNovos} feedbacks novos` : undefined}
              to={ULTRA_ADMIN_BASE}
              ativo={onUltra}
              onClick={() => collapsed && setOpen(true)}
              aviso={feedbackNovos > 0 && !onUltra && <PontoAviso />}
            />
          )}
        </nav>

        <div className="flex shrink-0 flex-col items-center gap-1.5">
          {/* Há release publicada que a pessoa ainda não viu: atalho direto para Novidades. */}
          {novidades.temDestaque && (
            <ItemTrilho
              icon={Megaphone}
              rotulo="Temos novidades"
              nome="Temos novidades na Pilar"
              to="/novidades"
              ativo={currentPath.startsWith("/novidades")}
              aviso={<PontoAviso />}
            />
          )}
          {!painelVisivel && <CommandPaletteHint variante="trilho" />}
          <NotificationInbox />
          {!painelVisivel && conta}
        </div>
      </div>
    </TooltipProvider>
  );

  const panel = (
    <div className="flex h-full flex-col gap-2 px-3 pb-3 pt-3" style={{ width: PANEL_WIDTH }}>
      <div className="flex h-10 shrink-0 items-center justify-between pl-2.5">
        <p className="truncate text-base font-medium tracking-tight text-ink" title={tituloPainel}>
          {tituloPainel}
        </p>
        <button
          type="button"
          onClick={flutuante ? fixarPainel : toggleSidebar}
          aria-label={flutuante ? "Fixar menu aberto" : "Recolher menu"}
          title={flutuante ? "Fixar menu aberto" : "Recolher menu"}
          className={BOTAO_PAINEL}
        >
          {flutuante ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>
      <CommandPaletteHint />

      {onUltra ? (
        <nav
          aria-label="Menu do portal ultra admin"
          className="relative isolate -mx-1 flex-1 overflow-y-auto px-1 scrollbar-none"
        >
          <IndicadorDeslizante className="rounded-control bg-brand-soft" />
          {ULTRA_GRUPOS.map((group) => {
            const secoes = ULTRA_SECOES.filter((s) => s.group === group);
            return (
              <div key={group} className="space-y-px pb-2">
                {/* Grupo de um item só (Time) dispensa o título: o item já se chama assim. */}
                {secoes.length > 1 && <p className={TITULO_GRUPO}>{group}</p>}
                {secoes.map((secao) => {
                  const Icon = secao.icon;
                  const isActive = ultraAtiva === secao.id;
                  const contador = secao.id === "feedback" ? feedbackNovos : 0;
                  return (
                    <NavLink
                      key={secao.id}
                      to={secao.url}
                      end={secao.id === "visao-geral"}
                      aria-current={isActive ? "page" : undefined}
                      data-ativo={isActive}
                      title={secao.title}
                      className={itemPainel(isActive)}
                    >
                      <Icon className={iconePainel(isActive)} />
                      <span className="flex-1 truncate">{secao.title}</span>
                      {contador > 0 && (
                        <span className="text-[13px] text-muted-foreground tabular-nums">{contador}</span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>
      ) : noInicio ? (
        <Suspense fallback={<div className="flex-1" />}>
          <PainelInicio />
        </Suspense>
      ) : ocupadoPelaPagina || emAgentes ? (
        <div ref={setPainelDaPagina} className="-mx-1 flex-1 overflow-y-auto px-1 scrollbar-none" />
      ) : (
        /* Itens do módulo ativo, agrupados por seção (Empresa/Comercial) */
        <nav
          aria-label={`Menu de ${MODULES[activeModule].label}`}
          className="relative isolate -mx-1 flex-1 overflow-y-auto px-1 scrollbar-none"
        >
          <IndicadorDeslizante className="rounded-control bg-brand-soft" />
          {moduleGroups.map((group, i) => (
            <div key={group.label ?? `grupo-${i}`} className="space-y-px pb-2">
              {group.label && <p className={TITULO_GRUPO}>{group.label}</p>}
              {group.entries.map(({ item, nav }) => renderItem(item, nav))}
            </div>
          ))}
        </nav>
      )}

      {!onUltra && (
        <Suspense fallback={null}>
          <CartaoMenu />
        </Suspense>
      )}
      {conta}
    </div>
  );

  // Mobile não tem mais drawer: navegação é <BottomNav /> + <ModuleChipNav />
  // (spec 097 / ADR 0040), montados em Layout.tsx e PageLayout.tsx.
  if (isMobile) return null;

  return (
    <div
      ref={raizRef}
      className={cn("fixed left-0 top-0 z-50 flex h-dvh", !flutuante && "border-r border-black/5 bg-surface-sidebar")}
      onClick={(e) => flutuante && (e.target as HTMLElement).closest("a") && setFlutuante(false)}
    >
      {rail}
      {painelVisivel && (
        <div
          className={cn(
            "animate-in fade-in-0 slide-in-from-left-4 duration-300 ease-out-expo",
            // Aberto por cima do conteúdo é vidro; fixo, é parte da página.
            flutuante && "glass rounded-r-2xl"
          )}
        >
          {panel}
        </div>
      )}
    </div>
  );
}
