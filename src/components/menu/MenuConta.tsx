import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, HelpCircle, Inbox, LogOut, Megaphone, MessageSquare, Settings, ShieldCheck } from "lucide-react";
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { ImpersonationPicker } from "@/components/ImpersonationPicker";
import { useAuth } from "@/contexts/AuthContext";
import { useSettingsModal } from "@/contexts/SettingsModalContext";
import { useValoresOcultos } from "@/contexts/ValoresOcultosContext";
import { usePermissions } from "@/hooks/usePermissions";

type Props = {
  userName: string;
  userEmail: string | null;
  temNovidade: boolean;
  /** Aberto a partir do painel (sobe) ou do trilho (abre para o lado). */
  noPainel: boolean;
  onFeedback: () => void;
};

/**
 * Conteúdo do menu da conta. Fica fora do carregamento inicial: o `AppSidebar` baixa quando o
 * ponteiro ou o foco chega no botão da conta, antes de o menu abrir.
 */
export function MenuConta({ userName, userEmail, temNovidade, noPainel, onFeedback }: Props) {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { openSettings } = useSettingsModal();
  const { ocultos, toggle } = useValoresOcultos();
  const { isAdmin, isUltraAdmin } = usePermissions();

  const sair = async () => {
    await signOut();
    navigate("/login");
  };

  return (
    <DropdownMenuContent
      align={noPainel ? "start" : "end"}
      side={noPainel ? "top" : "right"}
      sideOffset={noPainel ? 6 : 12}
      className="min-w-[240px]"
    >
      {/* Cabeçalho clicável: nome + email abrem as configurações; engrenagem à direita reforça a ação. */}
      <DropdownMenuItem onClick={() => openSettings("conta")} className="cursor-pointer gap-3 py-2.5">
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
          {temNovidade && <span aria-label="Há novidades" className="h-2 w-2 rounded-full bg-brand" />}
          <Megaphone size={16} className="text-muted-foreground" />
        </span>
      </DropdownMenuItem>
      <DropdownMenuItem asChild className="justify-between">
        <Link to="/meus-chamados">
          Meus chamados
          <Inbox size={16} className="text-muted-foreground" />
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem onClick={onFeedback} className="justify-between">
        Feedback
        <MessageSquare size={16} className="text-muted-foreground" />
      </DropdownMenuItem>
      <DropdownMenuItem onClick={toggle} onSelect={(e) => e.preventDefault()} className="justify-between">
        {ocultos ? "Mostrar valores financeiros" : "Ocultar valores financeiros"}
        {ocultos ? (
          <EyeOff size={16} className="text-muted-foreground" />
        ) : (
          <Eye size={16} className="text-muted-foreground" />
        )}
      </DropdownMenuItem>
      {isAdmin && !isUltraAdmin && (
        <DropdownMenuItem onClick={() => navigate("/admin")} className="justify-between">
          Portal Admin
          <ShieldCheck size={16} className="text-muted-foreground" />
        </DropdownMenuItem>
      )}
      <ImpersonationPicker />
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => void sair()} className="justify-between text-destructive focus:text-destructive">
        Log out
        <LogOut size={16} />
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}
