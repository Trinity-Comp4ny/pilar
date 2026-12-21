import { Link, NavLink, useNavigate } from "react-router-dom";
import { IconHome } from "@tabler/icons-react";
import {
  ChevronsUpDown,
  ShieldCheck,
  Zap,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Inbox,
  MessageSquare,
  Megaphone,
  HelpCircle,
  Eye,
  EyeOff,
} from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { Logo } from "@/components/Logo";
import { AvatarStack } from "@/components/AvatarStack";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IndicadorDeslizante } from "@/components/motion/IndicadorDeslizante";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ContadorAviso, ItemTrilho, PontoAviso } from "@/components/menu/ItemTrilho";
import { cn } from "@/lib/utils";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useSettingsModal } from "@/contexts/SettingsModalContext";
import { usePermissions } from "@/hooks/usePermissions";
import { useValoresOcultos } from "@/contexts/ValoresOcultosContext";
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
const FeedbackDialog = lazy(() => import("@/components/FeedbackDialog").then((m) => ({ default: m.FeedbackDialog })));

// Só admin vê "Ver como...": baixa quando o ponteiro ou o foco chega na conta, antes de o menu abrir.
const carregarVerComo = () => import("@/components/ImpersonationPicker");
const ImpersonationPicker = lazy(() => carregarVerComo().then((m) => ({ default: m.ImpersonationPicker })));

/** Linha do painel (item de módulo ou seção do portal ultra). */
const itemPainel = (ativo: boolean) =>
  cn(
    "group flex min-h-9 items-center gap-2.5 rounded-control px-2.5 text-sm transition-[background-color,color,scale] duration-200 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
    ativo ? "bg-brand-soft font-medium text-ink" : "text-ink-soft hover:bg-black/5 hover:text-ink"
  );
const iconePainel = (ativo: boolean) =>
  cn("h-[18px] w-[18px] shrink-0", ativo ? "text-ink" : "text-muted-foreground group-hover:text-ink");
const TITULO_GRUPO = "px-2.5 pb-1 pt-2 text-[13px] text-muted-foreground";
const BOTAO_PAINEL =
  "grid h-8 w-8 shrink-0 place-items-center rounded-control text-muted-foreground transition-colors hover:bg-black/5 hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

// O cartão traz as consultas de caixa, painel e créditos: fora do carregamento inicial.
const CartaoMenu = lazy(() => import("@/components/menu/CartaoMenu").then((m) => ({ default: m.CartaoMenu })));

export function AppSidebar() {
  const { state, isMobile, toggleSidebar, setOpen } = useSidebar();
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();
  const { openSettings, isOpen: isSettingsOpen } = useSettingsModal();
  // Contador de pendências de agente no item "Agentes" (spec 084) — sem isso, o trabalho
  // dos agentes proativos (ex. guardião de margem) fica invisível pra quem não abre /agentes.
  const { data: pendenciasAgentes } = usePendenciasAgentes();
  const numPendenciasAgentes = (pendenciasAgentes?.length ?? 0) + useMcpFinanceiroCount();
  const { ocultos: valoresOcultos, toggle: toggleValoresOcultos } = useValoresOcultos();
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
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const isUserRouteActive = currentPath.startsWith("/admin") || isSettingsOpen;

  const userName = profile
    ? [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim() || user?.email || "Usuário"
    : (user?.user_metadata as { nome?: string } | null | undefined)?.nome || user?.email || "Usuário";

  const userEmail = user?.email ?? null;
  const collapsed = state === "collapsed";
  const { isAdmin, isUltraAdmin } = usePermissions();
  // Portal ultra admin (SPEC 117): item próprio no trilho e, dentro dele, o
  // painel troca os itens do módulo pelas seções do portal.
  const onUltra = isUltraAdmin && isUltraAdminPath(currentPath);
  const ultraAtiva = onUltra ? ultraSecaoAtiva(currentPath) : null;
  const { data: feedbackNovos = 0 } = useFeedbackNovosCount(isUltraAdmin);
  const { pendentes: novidades } = useNovidades();
  const { data: pendenciasObras } = usePendenciasObras();

  // No topo do painel vai o módulo aberto: diz de quem são os itens logo abaixo.
  const tituloPainel = onUltra ? "Portal ultra" : MODULES[activeModule].label;

  // Painel flutuante: recolhido numa tela estreita, escolher um módulo abre o painel por cima
  // do conteúdo, sem empurrar a página nem mudar a escolha salva. Fecha ao escolher um link
  // (do painel ou do trilho), ao clicar fora ou com Esc. Escolher o módulo também navega para
  // a 1ª tela dele, então fechar "ao mudar de rota" sumiria com o painel na hora. Em tela larga,
  // abrir o painel segue fixando (empurra o conteúdo).
  const [flutuante, setFlutuante] = useState(false);
  const raizRef = useRef<HTMLDivElement>(null);
  const painelVisivel = !collapsed || flutuante;

  useEffect(() => {
    if (!flutuante) return;
    const fora = (e: MouseEvent) => {
      if (raizRef.current && !raizRef.current.contains(e.target as Node)) setFlutuante(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setFlutuante(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [flutuante]);

  // Trocar de módulo pelo trilho mostra o painel: quem clica quer ver os itens dele.
  const handleSelectModule = (id: ModuleId) => {
    if (collapsed) {
      if (telaEstreitaParaPainel()) setFlutuante(true);
      else setOpen(true);
    }
    selectModule(id);
  };

  // Fixar o painel flutuante: vira painel aberto de verdade (empurra o conteúdo, fica salvo).
  const fixarPainel = () => {
    setFlutuante(false);
    setOpen(true);
  };

  const handleLogout = async () => {
    await signOut();
    navigate("/login");
  };

  const handleProfile = () => {
    openSettings("conta");
  };

  const handleAdmin = () => {
    navigate("/admin");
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
    <DropdownMenu open={isUserMenuOpen} onOpenChange={setIsUserMenuOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={novidades.temDestaque ? "Menu do usuário, há novidades na Pilar" : "Menu do usuário"}
          title={userName}
          onPointerEnter={() => void carregarVerComo()}
          onFocus={() => void carregarVerComo()}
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
      <DropdownMenuContent
        align={painelVisivel ? "start" : "end"}
        side={painelVisivel ? "top" : "right"}
        sideOffset={painelVisivel ? 6 : 12}
        className="min-w-[240px]"
      >
        {/* Cabeçalho clicável: nome + email abrem as configurações; engrenagem à direita reforça a ação. */}
        <DropdownMenuItem onClick={handleProfile} className="cursor-pointer gap-3 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-tight text-ink">{userName}</p>
            {userEmail && <p className="truncate text-xs leading-tight text-muted-foreground">{userEmail}</p>}
          </div>
          <Settings size={16} className="shrink-0 text-muted-foreground" />
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate("/ajuda")} className="justify-between">
          Central de ajuda
          <HelpCircle size={16} className="text-muted-foreground" />
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate("/novidades")} className="justify-between">
          Novidades
          <span className="flex items-center gap-2">
            {novidades.temDestaque && <span aria-label="Há novidades" className="h-2 w-2 rounded-full bg-brand" />}
            <Megaphone size={16} className="text-muted-foreground" />
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="justify-between">
          <Link to="/meus-chamados">
            Meus chamados
            <Inbox size={16} className="text-muted-foreground" />
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setFeedbackOpen(true)} className="justify-between">
          Feedback
          <MessageSquare size={16} className="text-muted-foreground" />
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={toggleValoresOcultos}
          onSelect={(e) => e.preventDefault()}
          className="justify-between"
        >
          {valoresOcultos ? "Mostrar valores financeiros" : "Ocultar valores financeiros"}
          {valoresOcultos ? (
            <EyeOff size={16} className="text-muted-foreground" />
          ) : (
            <Eye size={16} className="text-muted-foreground" />
          )}
        </DropdownMenuItem>
        {isAdmin && !isUltraAdmin && (
          <DropdownMenuItem onClick={handleAdmin} className="justify-between">
            Portal Admin
            <ShieldCheck size={16} className="text-muted-foreground" />
          </DropdownMenuItem>
        )}
        <Suspense fallback={null}>
          <ImpersonationPicker />
        </Suspense>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout} className="justify-between text-destructive focus:text-destructive">
          Log out
          <LogOut size={16} />
        </DropdownMenuItem>
      </DropdownMenuContent>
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
      {feedbackOpen && (
        <Suspense fallback={null}>
          <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
        </Suspense>
      )}
    </div>
  );
}
