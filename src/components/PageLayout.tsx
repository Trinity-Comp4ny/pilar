import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { useSidebar } from "@/components/ui/sidebar";
import { ModuleChipNav } from "@/components/ModuleChipNav";
import { PageSlotsContext } from "@/components/pageSlotsContext";
import { lembrarEndereco, lembrarRolagem, rolagemLembrada, vemDeVolta } from "@/lib/voltarAoLugar";
import { cn } from "@/lib/utils";
import { sidebarOffset } from "@/lib/shellLayout";
import { useDentroDoMain } from "@/components/mainLandmark";
import { direcaoDaRota, entradaDaTela, type Direcao } from "@/components/motion/direcao";
import { reduzMovimento } from "@/components/motion/useRouteEnter";
import { useRecolherAoRolar } from "@/hooks/useRecolherAoRolar";

interface PageLayoutProps {
  children: React.ReactNode;
  standalone?: boolean;
  header?: React.ReactNode;
  sidebar?: React.ReactNode;
  /** Abas de seção (`SectionTabs`), logo abaixo do header. Só renderiza com `header`. */
  tabs?: React.ReactNode;
  /** Toolbar de visão e filtros (`FilterBar`), abaixo das abas. Só renderiza com `header`. */
  toolbar?: React.ReactNode;
  className?: string;
  containerClassName?: string;
  /**
   * `compact`: tela de dados (quadro, Gantt, tabela, mapa). Topo de 16 px em vez de 24,
   * blocos a 16 px e o conteúdo ocupando a altura da tela, para a área principal rolar por
   * dentro (auditoria de espaço, 2026-11).
   */
  density?: "default" | "compact";
}

// Cada página monta o próprio PageLayout, então "troca de rota" = novo mount.
// O flag vive no módulo para não roubar o foco no primeiro carregamento do app.
let jaHouveNavegacao = false;
let caminhoAnterior = "";
let direcao: Direcao = "irma";

export function PageLayout({
  children,
  header,
  sidebar,
  tabs,
  toolbar,
  className,
  containerClassName,
  standalone,
  density = "default",
}: PageLayoutProps) {
  const compacta = density === "compact";
  const { state, isMobile } = useSidebar();
  const mainRef = useRef<HTMLElement>(null);
  const conteudoRef = useRef<HTMLDivElement>(null);
  // Celular: a linha de atalhos do módulo recolhe ao rolar para baixo e volta ao subir.
  const atalhosRecolhidos = useRecolherAoRolar(mainRef, isMobile && !standalone);
  // Dentro do Layout já existe um <main id="main-content">; aqui vira div (mesmo foco e
  // estilo). Fora dele (tela standalone), continua sendo o <main> da página.
  const Conteudo = useDentroDoMain() ? "div" : "main";
  const anuncioRef = useRef<HTMLParagraphElement>(null);
  // Alvos dos portais PageTabs/PageToolbar (filhos que montam a própria toolbar).
  const [tabsEl, setTabsEl] = useState<HTMLDivElement | null>(null);
  const [toolbarEl, setToolbarEl] = useState<HTMLDivElement | null>(null);
  const slots = useMemo(() => ({ tabsEl, toolbarEl, dentroDoLayout: true }), [tabsEl, toolbarEl]);

  // Spec 002, req. 8: em troca de rota o shell não
  // remonta, então move o foco para o conteúdo novo e anuncia a página para
  // leitores de tela (senão a navegação passa em silêncio). Atualiza o DOM
  // diretamente (aria-live é sistema externo; evita setState em effect).
  useEffect(() => {
    // Mesmo endereço (a tela trocou de "carregando" para "pronta"): mantém a direção.
    const { pathname } = window.location;
    if (pathname !== caminhoAnterior) direcao = direcaoDaRota(caminhoAnterior, pathname);
    caminhoAnterior = pathname;
    if (!jaHouveNavegacao) {
      jaHouveNavegacao = true;
      return;
    }
    // Página nova: entrar num item desliza da direita, voltar da esquerda, telas irmãs sobem. No wrapper de dentro, nunca no painel
    // fixo (ver useRouteEnter): header e sidebar ficam parados.
    if (!reduzMovimento()) {
      conteudoRef.current?.animate?.(entradaDaTela(direcao), {
        duration: 280,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
    }
    mainRef.current?.focus({ preventScroll: true });
    if (anuncioRef.current) anuncioRef.current.textContent = document.title;
  }, []);

  const { pathname, search, state: estadoDaRota } = useLocation();
  const tipoDeNavegacao = useNavigationType();
  const voltou = tipoDeNavegacao === "POP" || vemDeVolta(estadoDaRota);
  useEffect(() => lembrarEndereco(pathname, search), [pathname, search]);

  // Rolagem: guarda a de cada tela e repõe ao voltar, assim que a lista tiver altura para isso.
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const alvo = voltou ? rolagemLembrada(pathname) : 0;
    const limite = performance.now() + 1500;
    let quadro = 0;
    const repor = () => {
      if (el.scrollHeight - el.clientHeight >= alvo) el.scrollTop = alvo;
      else if (performance.now() < limite) quadro = requestAnimationFrame(repor);
    };
    if (alvo > 0) repor();
    const parar = () => cancelAnimationFrame(quadro);
    const guardar = () => lembrarRolagem(pathname, el.scrollTop);
    el.addEventListener("scroll", guardar, { passive: true });
    // Quem já começou a mexer manda: não puxa a tela debaixo do dedo.
    const gestos = ["wheel", "touchstart", "keydown"] as const;
    gestos.forEach((g) => el.addEventListener(g, parar, { passive: true }));
    return () => {
      parar();
      el.removeEventListener("scroll", guardar);
      gestos.forEach((g) => el.removeEventListener(g, parar));
    };
    // Só ao trocar de tela: filtro e aba mudam a URL sem mexer na rolagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <PageSlotsContext.Provider value={slots}>
      <div
        className="fixed right-0 bottom-0 bg-background z-40 overflow-hidden flex flex-col transition-[left] duration-300 ease-in-out"
        // `--faixas-h`: altura das faixas de aviso fixas no topo (Layout). Sem elas, 0.
        style={{ left: standalone ? 0 : sidebarOffset(state, isMobile), top: standalone ? 0 : "var(--faixas-h, 0px)" }}
      >
        {header && (
          <div data-cabecalho className="sticky top-0 z-20 w-full bg-background border-b">
            {header}
            {/* Chip-nav do módulo ativo (spec 097 / ADR 0040): só existe em mobile e
              dentro de um dos 3 pilares; ModuleChipNav se auto-oculta no resto. */}
            {!standalone && (
              <div
                data-atalhos-modulo
                className={cn(
                  "grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
                  atalhosRecolhidos ? "grid-rows-[0fr]" : "grid-rows-[1fr]"
                )}
              >
                <div className="min-h-0 overflow-hidden">
                  <ModuleChipNav />
                </div>
              </div>
            )}
            {/* Ordem fixa (SPEC 124 / ADR 0059): header, chips mobile, abas de seção, toolbar. */}
            <div ref={setTabsEl}>{tabs}</div>
            <div ref={setToolbarEl}>{toolbar}</div>
          </div>
        )}

        <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
          {sidebar}
          <Conteudo
            ref={mainRef as React.Ref<HTMLDivElement>}
            tabIndex={-1}
            className={cn(
              // No celular a tela não anda de lado nem "solta" no puxão; o que é largo (tabela,
              // quadro) rola dentro do próprio contêiner.
              "flex-1 overflow-y-auto w-full bg-background outline-hidden max-md:overflow-x-hidden max-md:overscroll-none",
              // Recuo lateral = o do header (24 px), para o conteúdo alinhar com o título. Eram
              // 32 a 48 px, desalinhados do título e com um vão acima do 1º bloco (auditoria
              // de espaço, 2026-11).
              compacta ? "p-4 md:px-6 md:py-4" : "p-4 md:px-6 md:pt-6",
              // BottomNav (spec 097) é fixa por cima do conteúdo em mobile; sem este
              // espaço reservado, o fim do scroll ficava escondido atrás dela.
              "pb-[calc(6.5rem+env(safe-area-inset-bottom))]",
              compacta ? "md:pb-4" : "md:pb-8",
              className
            )}
          >
            <div
              ref={conteudoRef}
              className={cn("w-full mx-auto", compacta ? "space-y-4" : "space-y-6", containerClassName)}
            >
              {children}
            </div>
          </Conteudo>
        </div>

        <p ref={anuncioRef} aria-live="polite" className="sr-only" />
      </div>
    </PageSlotsContext.Provider>
  );
}
