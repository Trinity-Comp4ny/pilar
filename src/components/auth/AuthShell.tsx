import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { PilarEntrada } from "@/components/auth/PilarEntrada";
import { PainelPilar } from "@/components/auth/PainelPilar";
import { MarcaProduto } from "@/components/auth/MarcaProduto";
import type { ProdutoConvidado } from "@/components/auth/produtos";
import { MARKETING_URL } from "@/lib/marketingSite";
import { cn } from "@/lib/utils";

interface AuthShellProps {
  /** Frase do painel do pilar (só no desktop). */
  titulo: string;
  texto: string;
  /** Eventos que aparecem e somem em volta do pilar. */
  avisos?: string[];
  /** Pilar Campo ou Portal do Cliente: troca a marca do topo pelo ícone do produto. */
  produto?: ProdutoConvidado;
  /** Passo do cadastro; sem valor o pilar aparece completo. */
  passo?: 1 | 2 | 3;
  /** No celular, mostra o pilar acima do formulário (telas de login). */
  pilarNoCelular?: boolean;
  children: ReactNode;
}

const linkRodape = "hover:text-ink transition-colors";

// Páginas do site, com endereço completo: os subdomínios do Campo e do portal não têm essas rotas.
const RODAPE_CONVIDADO = [
  { rotulo: "Termos de Uso", href: `${MARKETING_URL}/termos` },
  { rotulo: "Privacidade", href: `${MARKETING_URL}/privacidade` },
];

/** Casco de todas as telas de entrada: formulário à esquerda, o pilar à direita. */
export function AuthShell({ titulo, texto, avisos, produto, passo, pilarNoCelular, children }: AuthShellProps) {
  return (
    <div className="min-h-dvh w-full bg-surface-card lg:grid lg:grid-cols-2">
      <div className="flex min-h-dvh flex-col">
        {pilarNoCelular && (
          <div className="flex justify-center overflow-hidden bg-paper px-6 pb-2 pt-4 lg:hidden">
            <PilarEntrada passo={passo} className="h-36 w-auto" />
          </div>
        )}
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-6 py-6 sm:px-0 lg:py-8">
          <header className={cn(pilarNoCelular && !produto && "hidden lg:block")}>
            {produto ? (
              <MarcaProduto produto={produto} />
            ) : (
              <Link to="/" aria-label="Pilar, página inicial" className="inline-flex">
                <Logo size="xs" />
              </Link>
            )}
          </header>

          <main className="flex flex-1 flex-col justify-center py-6">{children}</main>

          <footer className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <span>© {new Date().getFullYear()} Pilar</span>
            {produto ? (
              RODAPE_CONVIDADO.map(({ rotulo, href }) => (
                <a key={rotulo} href={href} target="_blank" rel="noopener noreferrer" className={linkRodape}>
                  {rotulo}
                </a>
              ))
            ) : (
              <>
                <Link to="/termos" className={linkRodape}>
                  Termos de Uso
                </Link>
                <Link to="/privacidade" className={linkRodape}>
                  Privacidade
                </Link>
                <Link to="/status" className={linkRodape}>
                  Status do sistema
                </Link>
              </>
            )}
          </footer>
        </div>
      </div>

      <PainelPilar titulo={titulo} texto={texto} passo={passo} avisos={avisos} />
    </div>
  );
}
