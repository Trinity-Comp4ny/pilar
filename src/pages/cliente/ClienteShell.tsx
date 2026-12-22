import { useNavigate, NavLink } from "react-router-dom";
import { useEffect, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  LogOut,
  ArrowLeft,
  FolderKanban,
  DollarSign,
  FolderOpen,
  LayoutDashboard,
  ChevronDown,
  KeyRound,
  Building2,
  Smartphone,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { portalLogout, type ClienteAccount } from "@/hooks/useClienteAuth";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { TrocarSenhaForm } from "./TrocarSenhaForm";
import { useInstalarApp } from "@/hooks/useInstalarApp";
import { FaixaPrevia } from "./FaixaPrevia";
import { FaleComEscritorio } from "./FaleComEscritorio";

interface ClienteShellProps {
  account: ClienteAccount;
  children: React.ReactNode;
  projetoId?: string;
  projetoNome?: string;
  /** Sub-header de obra (sem abas): mostra "voltar" + nome da obra. */
  obraNome?: string;
  /** Obra aberta: habilita o botão "Falar com o escritório" dela. */
  obraId?: string;
}

const projetoNavItems = [
  { path: "", label: "Visão geral", icon: FolderKanban, end: true },
  { path: "/financeiro", label: "Financeiro", icon: DollarSign, end: false },
  { path: "/arquivos", label: "Arquivos", icon: FolderOpen, end: false },
];

export function ClienteShell({ account, children, projetoId, projetoNome, obraNome, obraId }: ClienteShellProps) {
  const navigate = useNavigate();
  const [isAdminSession, setIsAdminSession] = useState(false);
  const [senhaDialogOpen, setSenhaDialogOpen] = useState(false);
  const instalarApp = useInstalarApp("portal", "menu");

  // No portal quem rola é a página toda: sem isto, o detalhe abriria na altura em que a lista estava.
  const ehDetalhe = !!projetoId || !!obraNome;
  useLayoutEffect(() => {
    if (ehDetalhe) window.scrollTo(0, 0);
  }, [ehDetalhe]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setIsAdminSession(!!data.session);
    });
  }, []);

  const handleLogout = async () => {
    await portalLogout();
    navigate("/cliente/login");
  };

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      {account.previa && <FaixaPrevia cliente={account.nome} />}
      {/* Header: subtítulo "Portal do Cliente" e o texto de "Voltar ao
          painel" somem em mobile (achado da auditoria: "Portal do Cliente"
          quebrava em 2 linhas coladas no logo, e o botão de admin espremia o
          dropdown de conta contra a borda). */}
      <header className="bg-white border-b px-4 py-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <Logo variant="mark" size="sm" />
            <div className="min-w-0">
              <span className="text-lg font-semibold tracking-tight text-ink">Pilar</span>
              <span className="ml-2 hidden text-xs text-muted-foreground sm:inline">Portal do Cliente</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            {isAdminSession && !account.previa && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/gestao/clientes")}
                className="w-9 px-0 text-xs sm:w-auto sm:px-3"
                aria-label="Voltar ao painel"
              >
                <LayoutDashboard className="h-3.5 w-3.5 sm:mr-1" />
                <span className="hidden sm:inline">Voltar ao painel</span>
              </Button>
            )}
            {account.previa ? (
              <span className="max-w-56 truncate text-sm text-muted-foreground">{account.nome}</span>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-foreground gap-1.5 h-11 sm:h-9"
                  >
                    <span className="truncate max-w-32 sm:max-w-56">
                      <span className="sm:hidden">{account.nome.split(" ")[0]}</span>
                      <span className="hidden sm:inline">{account.nome}</span>
                    </span>
                    <ChevronDown className="h-4 w-4 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={() => setSenhaDialogOpen(true)}>
                    <KeyRound className="h-4 w-4 mr-2" />
                    Trocar senha
                  </DropdownMenuItem>
                  {instalarApp.disponivel && (
                    <DropdownMenuItem onClick={() => void instalarApp.instalar()}>
                      <Smartphone className="h-4 w-4 mr-2" />
                      Instalar app
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout}>
                    <LogOut className="h-4 w-4 mr-2" />
                    Sair
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      </header>

      {/* Sub-header do projeto (quando dentro de um projeto) */}
      {projetoId && (
        <div data-cabecalho className="relative z-10 bg-white">
          <div className="border-b px-4 sm:px-6 py-3">
            <div className="max-w-7xl mx-auto flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate("/cliente/dashboard")}
                className="text-muted-foreground hover:text-foreground -ml-2"
              >
                <ArrowLeft className="h-4 w-4 mr-1" />
                Projetos
              </Button>
              <div className="h-4 w-px bg-border shrink-0" />
              <div className="min-w-0 flex items-baseline gap-2">
                {projetoNome && (
                  <h1 className="text-sm font-medium truncate" aria-current="page">
                    {projetoNome}
                  </h1>
                )}
              </div>
            </div>
          </div>

          {/* Nav do projeto */}
          <nav className="border-b">
            <div className="max-w-7xl mx-auto flex gap-1 px-4 sm:px-6 overflow-x-auto">
              {projetoNavItems.map((item) => (
                <NavLink
                  key={item.path}
                  to={`/cliente/projeto/${projetoId}${item.path}`}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-4 py-3 text-sm border-b-2 transition-colors ${
                      isActive
                        ? "border-brand text-ink font-semibold"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`
                  }
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              ))}
            </div>
          </nav>
        </div>
      )}

      {/* Sub-header da obra (página dedicada, sem abas) */}
      {obraNome && !projetoId && (
        <div data-cabecalho className="relative z-10 bg-white border-b px-4 sm:px-6 py-3">
          <div className="max-w-7xl mx-auto flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/cliente/dashboard")}
              className="text-muted-foreground hover:text-foreground -ml-2"
            >
              <ArrowLeft className="h-4 w-4 mr-1" />
              Início
            </Button>
            <div className="h-4 w-px bg-border shrink-0" />
            <div className="min-w-0 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
              <h1 className="text-sm font-medium truncate" aria-current="page">
                {obraNome}
              </h1>
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">{children}</main>

      {/* Footer */}
      <footer className="border-t bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <p className="text-xs text-muted-foreground text-center">
            &copy; {new Date().getFullYear()} Pilar. Todos os direitos reservados.
          </p>
        </div>
      </footer>

      <Dialog open={senhaDialogOpen} onOpenChange={setSenhaDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Trocar senha</DialogTitle>
            <DialogDescription>Defina uma nova senha de acesso ao portal.</DialogDescription>
          </DialogHeader>
          <TrocarSenhaForm onSuccess={() => setSenhaDialogOpen(false)} onCancel={() => setSenhaDialogOpen(false)} />
        </DialogContent>
      </Dialog>
      {instalarApp.dialogo}
      {projetoId && <FaleComEscritorio projetoId={projetoId} titulo={projetoNome} />}
      {obraId && !projetoId && <FaleComEscritorio obraId={obraId} titulo={obraNome} />}
    </div>
  );
}
