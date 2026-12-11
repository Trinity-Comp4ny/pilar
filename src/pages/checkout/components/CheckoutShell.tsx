import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/Logo";

interface CheckoutShellProps {
  /** Rota do link "Voltar": /planos no checkout público, /inicio no de tokens. */
  backTo: string;
  backLabel?: string;
  /** Destino do clique na logo: "/" (site público) ou "/inicio" (app autenticado). */
  logoTo: string;
  children: ReactNode;
}

// Casco dos dois checkouts da Pilar: o de assinatura (público, /checkout) e o de
// compra de tokens (autenticado, /comprar-tokens), para parecerem o mesmo produto.
// Mesmo fundo e mesmo topo das telas de entrada.
export function CheckoutShell({ backTo, backLabel = "Voltar", logoTo, children }: CheckoutShellProps) {
  return (
    <div className="min-h-dvh bg-surface-card text-ink-soft">
      <header className="border-b border-border">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-6 py-4">
          <Link to={logoTo} aria-label="Pilar, página inicial" className="inline-flex">
            <Logo size="xs" />
          </Link>
          <p className="text-sm text-muted-foreground">
            <span className="hidden sm:inline">Dúvida? </span>
            <a
              href="mailto:suporte@pilarsoft.com.br"
              className="font-medium text-ink underline-offset-4 hover:underline"
            >
              Falar com a gente
            </a>
          </p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 py-8">
        <Link
          to={backTo}
          className="group mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-ink"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          {backLabel}
        </Link>
        {children}
      </main>
    </div>
  );
}
