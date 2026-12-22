import { useEffect, useRef, type ReactNode } from "react";
import {
  Bell,
  Building2,
  CreditCard,
  Gauge,
  LayoutGrid,
  Lock,
  Palette,
  Plug,
  ShieldCheck,
  Tags,
  User,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useSettingsModal, type SettingsSection } from "@/contexts/SettingsModalContext";
import { ContaPanel } from "./panels/ContaPanel";
import { SegurancaPanel } from "./panels/SegurancaPanel";
import { EmpresaPanel, type SecaoEmpresa } from "./panels/EmpresaPanel";
import { UsoPanel } from "./panels/UsoPanel";
import { PagamentoPanel } from "./panels/PagamentoPanel";
import { PrivacidadePanel } from "./panels/PrivacidadePanel";
import { NotificacoesPanel } from "./panels/NotificacoesPanel";
import { CadastrosPanel } from "./panels/CadastrosPanel";
import { IntegracoesPanel } from "./panels/IntegracoesPanel";
import { lerRetornoDoDrive } from "@/lib/googleDrive";
import { usePermissions } from "@/hooks/usePermissions";

type SectionDef = {
  id: SettingsSection;
  label: string;
  icon: typeof User;
  painel: ReactNode;
  soAdmin?: boolean;
  /** Só para quem vê o financeiro. */
  soFinanceiro?: boolean;
};

const empresa = (secao: SecaoEmpresa) => <EmpresaPanel secao={secao} />;

const GRUPOS: { titulo: string; secoes: SectionDef[] }[] = [
  {
    titulo: "Conta",
    secoes: [
      { id: "conta", label: "Meu perfil", icon: User, painel: <ContaPanel /> },
      { id: "seguranca", label: "Segurança", icon: ShieldCheck, painel: <SegurancaPanel /> },
      { id: "notificacoes", label: "Notificações", icon: Bell, painel: <NotificacoesPanel /> },
    ],
  },
  {
    titulo: "Empresa",
    secoes: [
      { id: "empresa", label: "Dados da empresa", icon: Building2, painel: empresa("dados") },
      { id: "usuarios", label: "Usuários e acessos", icon: Users, painel: empresa("usuarios") },
      { id: "modulos", label: "Módulos", icon: LayoutGrid, painel: empresa("modulos"), soAdmin: true },
      { id: "personalizacao", label: "Personalização", icon: Palette, painel: empresa("visual") },
      { id: "cadastros", label: "Cadastros", icon: Tags, painel: <CadastrosPanel />, soFinanceiro: true },
    ],
  },
  {
    titulo: "Plataforma",
    secoes: [
      { id: "integracoes", label: "Integrações", icon: Plug, painel: <IntegracoesPanel /> },
      { id: "uso", label: "Uso e créditos de IA", icon: Gauge, painel: <UsoPanel /> },
      { id: "pagamento", label: "Plano e pagamento", icon: CreditCard, painel: <PagamentoPanel /> },
      { id: "privacidade", label: "Privacidade e dados", icon: Lock, painel: <PrivacidadePanel /> },
    ],
  },
];

// Configurações numa página só: menu em três grupos à esquerda, seção aberta à direita. É um
// diálogo em tela cheia, não uma rota, porque também abre nas telas de bloqueio (teste vencido,
// assinatura suspensa), que ficam fora do Layout.
// Montado uma vez perto da raiz autenticada; qualquer ponto abre a aba certa via
// useSettingsModal().openSettings(secao).
export function SettingsDialog() {
  const { isOpen, section, openSettings, closeSettings } = useSettingsModal();
  const queryClient = useQueryClient();

  // Volta do consentimento do Google Drive (SPEC 163): avisa e tira o ?drive= da URL.
  useEffect(() => {
    const retorno = lerRetornoDoDrive();
    if (!retorno) return;
    queryClient.invalidateQueries({ queryKey: ["google-drive-status"] });
    queryClient.invalidateQueries({ queryKey: ["google-drive-projeto"] });
    if (retorno === "conectado")
      toast.success("Google Drive conectado", { description: "A pasta de cada projeto aparece na aba Arquivos." });
    else if (retorno === "negado") toast.info("Conexão com o Google Drive cancelada");
    else toast.error("Não foi possível conectar o Google Drive", { description: "Tente de novo em Configurações." });
  }, [queryClient]);

  // Volta do consentimento do Google Agenda (SPEC 164).
  useEffect(() => {
    const retorno = lerRetornoDoDrive("agenda");
    if (!retorno) return;
    queryClient.invalidateQueries({ queryKey: ["google-agenda-status"] });
    queryClient.invalidateQueries({ queryKey: ["google-agenda-eventos"] });
    queryClient.invalidateQueries({ queryKey: ["google-agenda-calendarios"] });
    if (retorno === "conectado")
      toast.success("Google Agenda conectado", {
        description: "Suas reuniões aparecem na Agenda e a Pilar avisa 30 minutos antes.",
      });
    else if (retorno === "negado") toast.info("Conexão com o Google Agenda cancelada");
    else toast.error("Não foi possível conectar o Google Agenda", { description: "Tente de novo em Configurações." });
  }, [queryClient]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const retorno = url.searchParams.get("autodesk");
    if (retorno !== "conectado" && retorno !== "erro") return;
    url.searchParams.delete("autodesk");
    window.history.replaceState(window.history.state, "", url);
    queryClient.invalidateQueries({ queryKey: ["autodesk"] });
    if (retorno === "conectado") toast.success("Autodesk conectada");
    else toast.error("A conexão com a Autodesk não foi concluída");
  }, [queryClient]);

  const { isAdmin, can } = usePermissions();
  const grupos = GRUPOS.map((g) => ({
    ...g,
    secoes: g.secoes.filter((s) => (!s.soAdmin || isAdmin) && (!s.soFinanceiro || can("financeiro"))),
  }));
  const active = grupos.flatMap((g) => g.secoes).find((s) => s.id === section) ?? GRUPOS[0].secoes[0];

  // Celular: o menu é uma faixa que rola; a seção aberta por um atalho precisa aparecer nela.
  const ativoRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const quadro = requestAnimationFrame(() =>
      ativoRef.current?.scrollIntoView?.({ block: "nearest", inline: "center" })
    );
    return () => cancelAnimationFrame(quadro);
  }, [isOpen, active.id]);

  return (
    <Dialog open={isOpen} onOpenChange={(next) => !next && closeSettings()}>
      <DialogContent
        className="z-60 flex gap-0 overflow-hidden bg-background p-0 max-md:h-[92dvh] md:h-dvh md:max-h-none md:w-screen md:max-w-none md:rounded-none md:border-0"
        // Abre com o foco no próprio diálogo: focar o 1º item do menu ("Conta") deixava um anel
        // nele mesmo com outra seção aberta, parecendo dois itens selecionados.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        <div className="flex min-h-0 w-full flex-col md:flex-row">
          {/* Rail de seções */}
          <nav
            aria-label="Seções de configurações"
            className="shrink-0 border-b border-border bg-sidebar p-3 md:w-64 md:overflow-y-auto md:border-b-0 md:border-r md:px-3 md:py-5"
          >
            <DialogTitle className="px-3 pb-2 text-base font-semibold text-ink md:pb-4">Configurações</DialogTitle>
            <div className="flex gap-1 overflow-x-auto scrollbar-none md:flex-col md:gap-5 [&::-webkit-scrollbar]:hidden">
              {grupos.map((g) => (
                <div key={g.titulo} role="group" aria-label={g.titulo} className="flex shrink-0 gap-1 md:flex-col">
                  <p aria-hidden className="px-3 pb-1 text-xs text-muted-foreground max-md:hidden">
                    {g.titulo}
                  </p>
                  {g.secoes.map(({ id, label, icon: Icon }) => {
                    const isActive = id === active.id;
                    return (
                      <button
                        key={id}
                        ref={isActive ? ativoRef : undefined}
                        type="button"
                        onClick={() => openSettings(id)}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-control px-3 py-2 text-sm transition-colors",
                          isActive ? "bg-brand-soft font-medium text-ink" : "text-ink-soft hover:bg-muted"
                        )}
                      >
                        <Icon size={16} strokeWidth={1.7} className="shrink-0" aria-hidden />
                        {label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </nav>

          {/* Painel ativo */}
          <div className="flex min-h-0 flex-1 flex-col">
            <header className="shrink-0 border-b border-black/5 px-4 py-3 pr-12 sm:px-6 sm:py-4 md:px-10">
              <h2 className="text-lg font-semibold text-ink">{active.label}</h2>
            </header>
            {/* Celular: os cards dos painéis (p-6 do shadcn) perdem metade da margem lateral, senão o
                formulário fica espremido dentro de card dentro de painel (feedback do dono, 12/11). */}
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 max-sm:[&_.p-6]:px-4 sm:px-6 sm:py-5 md:px-10 md:py-8">
              {isOpen && <div className="max-w-4xl">{active.painel}</div>}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
