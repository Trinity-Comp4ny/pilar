import {
  Eye,
  EyeOff,
  HelpCircle,
  LogOut,
  Megaphone,
  MessageSquare,
  Settings,
  Smartphone,
  ShieldCheck,
  Sparkles,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AvatarStack } from "@/components/AvatarStack";
import { NotificationInbox } from "@/components/NotificationInbox";
import { useAuth } from "@/contexts/AuthContext";
import { useSettingsModal } from "@/contexts/SettingsModalContext";
import { usePermissions } from "@/hooks/usePermissions";
import { usePendenciasAgentes } from "@/hooks/useEscopos";
import { useNovidades } from "@/hooks/useNovidades";
import { useValoresOcultos } from "@/contexts/ValoresOcultosContext";
import { useInstalarApp } from "@/hooks/useInstalarApp";
import { cn } from "@/lib/utils";

interface MoreSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function MoreSheetRow({
  icon: Icon,
  label,
  onClick,
  destructive,
  badge,
  dot,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  destructive?: boolean;
  /** Contador à direita (ex.: pendências dos agentes). */
  badge?: number;
  /** Ponto da marca: há algo novo para ver (ex.: Novidades). */
  dot?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        // Tamanho de lista do sistema no celular (17 px, alvo de ~52 px): o 14 px de antes
        // ficava menor que o resto do app e do iOS (feedback do dono, 12/11).
        "flex min-h-[52px] w-full items-center gap-4 rounded-2xl px-3 py-3 text-left text-[17px] transition-colors hover:bg-muted active:bg-muted",
        destructive ? "text-destructive" : "text-ink"
      )}
    >
      <Icon size={22} strokeWidth={1.8} className="shrink-0" />
      <span className="flex-1 tracking-tight">{label}</span>
      {badge ? (
        <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-danger px-1.5 text-xs font-bold leading-none text-white">
          {badge}
        </span>
      ) : dot ? (
        <span aria-label="Há novidades" className="h-3 w-3 rounded-full bg-brand" />
      ) : null}
    </button>
  );
}

/**
 * "Menu" da bottom bar mobile (spec 097 / ADR 0040): o que hoje é o dropdown do
 * avatar na sidebar desktop (`AppSidebar.tsx`), num bottom sheet, mais a caixa de
 * Agentes (SPEC 134: saiu da barra). Nunca uma tela de módulo — cada pilar
 * (Gestão/Projetos/Obra) já tem slot próprio na barra.
 *
 * `NotificationInbox` é self-contained (ícone + popover próprio), então fica no
 * cabeçalho do sheet em vez de virar uma linha de lista — passa `side="bottom"`
 * porque o default (`"right"`) é pensado pro sino da sidebar desktop, que tem
 * espaço sobrando à direita; aqui o sino já nasce colado na borda direita de
 * uma tela de largura total, então abrir "pra direita" cortava o popover.
 * `ImpersonationPicker` fica de fora por ora: depende de `DropdownMenuSub`
 * (contexto Radix do dropdown desktop) e é ferramenta interna de suporte
 * (só ultra_admin, uso raro) — não crítica pro fluxo mobile do dia a dia.
 */
export function MoreSheet({ open, onOpenChange }: MoreSheetProps) {
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();
  const { openSettings } = useSettingsModal();
  const { isAdmin, isUltraAdmin } = usePermissions();
  const { ocultos: valoresOcultos, toggle: toggleValoresOcultos } = useValoresOcultos();
  // Abre em 80% da tela; arrastando a alça para cima, ocupa quase tudo.
  const [expandido, setExpandido] = useState(false);
  const { data: pendenciasAgentes } = usePendenciasAgentes();
  const { pendentes: novidades } = useNovidades();
  const instalarApp = useInstalarApp("escritorio", "menu");

  const userName = profile
    ? [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim() || user?.email || "Usuário"
    : (user?.user_metadata as { nome?: string } | null | undefined)?.nome || user?.email || "Usuário";
  const userEmail = user?.email ?? null;

  const closeAnd = (fn: () => void) => () => {
    onOpenChange(false);
    fn();
  };

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(aberto) => {
          if (!aberto) setExpandido(false);
          onOpenChange(aberto);
        }}
      >
        {/* Sobe mais que antes: folga embaixo acima da barra do iOS e cantos iguais aos dos
            painéis de baixo (`DialogContent` no celular). */}
        <SheetContent
          side="bottom"
          semFechar
          expandido={expandido}
          onExpandir={setExpandido}
          className={cn(
            "overflow-y-auto overscroll-contain rounded-t-[26px] px-3 pt-8 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] transition-[height] duration-300 ease-out motion-reduce:transition-none",
            expandido ? "h-[94dvh]" : "h-[80dvh]"
          )}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={closeAnd(() => openSettings("conta"))}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-muted"
            >
              {/* R33: aba de perfil com avatar + bolinha — o avatar do Menu
                  espelha o da sidebar desktop: há novidades para ver. */}
              <span className="relative shrink-0">
                <AvatarStack pessoas={[{ nome: userName, avatarUrl: profile?.avatar_url }]} size="md" />
                {novidades.temDestaque && (
                  // Decorativa: a linha "Novidades" abaixo é quem anuncia ao leitor de tela.
                  <span
                    aria-hidden="true"
                    data-testid="avatar-novidades"
                    className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-white"
                  />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[17px] font-semibold leading-snug text-ink">{userName}</p>
                {userEmail && <p className="truncate text-sm leading-snug text-muted-foreground">{userEmail}</p>}
              </div>
            </button>
            <button
              type="button"
              onClick={closeAnd(() => openSettings("conta"))}
              aria-label="Configurações"
              className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-ink-soft hover:bg-muted active:bg-muted"
            >
              <Settings size={26} strokeWidth={1.7} />
            </button>
            <NotificationInbox side="bottom" align="end" grande />
          </div>

          <div className="my-2 border-t" />

          <MoreSheetRow
            icon={Sparkles}
            label="Agentes"
            badge={pendenciasAgentes?.length ?? 0}
            onClick={closeAnd(() => navigate("/agentes"))}
          />
          <MoreSheetRow icon={HelpCircle} label="Ajuda" onClick={closeAnd(() => navigate("/ajuda"))} />
          <MoreSheetRow
            icon={Megaphone}
            label="Novidades"
            dot={novidades.temDestaque}
            onClick={closeAnd(() => navigate("/novidades"))}
          />
          <MoreSheetRow icon={MessageSquare} label="Feedback" onClick={closeAnd(() => navigate("/meus-chamados"))} />
          {instalarApp.disponivel && (
            <MoreSheetRow
              icon={Smartphone}
              label="Instalar app"
              onClick={closeAnd(() => void instalarApp.instalar())}
            />
          )}
          <MoreSheetRow
            icon={valoresOcultos ? Eye : EyeOff}
            label={valoresOcultos ? "Mostrar valores financeiros" : "Ocultar valores financeiros"}
            onClick={toggleValoresOcultos}
          />
          {isAdmin && !isUltraAdmin && (
            <MoreSheetRow icon={ShieldCheck} label="Portal Admin" onClick={closeAnd(() => navigate("/admin"))} />
          )}
          {isUltraAdmin && (
            <MoreSheetRow icon={Zap} label="Portal Ultra" onClick={closeAnd(() => navigate("/ultra-admin"))} />
          )}

          <div className="my-2 border-t" />

          <MoreSheetRow
            icon={LogOut}
            label="Sair"
            destructive
            onClick={closeAnd(() => {
              void signOut().then(() => navigate("/login"));
            })}
          />
        </SheetContent>
      </Sheet>
      {instalarApp.dialogo}
    </>
  );
}
