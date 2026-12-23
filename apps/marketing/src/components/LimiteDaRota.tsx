import { Component, type ReactNode } from "react";

type Props = { rota: string; fallback: ReactNode; children: ReactNode };
type Estado = { rota: string; falhou: boolean };

/** Erro numa página não derruba o site: cabeçalho e rodapé ficam, e o miolo mostra o fallback. */
export class LimiteDaRota extends Component<Props, Estado> {
  state: Estado = { rota: this.props.rota, falhou: false };

  // Trocar de rota limpa o erro. Sem `key`: remontar o Suspense piscaria a cada navegação.
  static getDerivedStateFromProps({ rota }: Props, estado: Estado): Estado | null {
    return rota === estado.rota ? null : { rota, falhou: false };
  }

  static getDerivedStateFromError() {
    return { falhou: true };
  }

  componentDidCatch(erro: unknown) {
    // Erro capturado aqui não chega mais ao window, que é onde o monitoring escuta.
    window.reportError?.(erro);
  }

  render() {
    return this.state.falhou ? this.props.fallback : this.props.children;
  }
}

export function AvisoPaginaNaoAbriu() {
  return (
    <section className="pt-24 pb-24 md:pt-32 md:pb-32">
      <div className="container mx-auto px-6 md:px-10">
        <div role="alert" className="max-w-xl mx-auto text-center">
          <h1 className="text-[clamp(28px,4vw,40px)] font-medium tracking-[-0.03em] text-ink leading-[1.1] mb-4">
            Esta página não abriu
          </h1>
          <p className="text-base text-ink-soft font-light leading-relaxed mb-10">
            Pode ser a conexão ou uma atualização do site. Recarregue para tentar de novo.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-3 rounded-control bg-brand text-ink text-[14px] font-medium hover:opacity-90 transition-opacity"
            >
              Recarregar a página
            </button>
            <a
              href="/"
              className="text-[13.5px] text-ink/70 hover:text-ink transition-colors underline decoration-ink/25 underline-offset-4"
            >
              Ir para a página inicial
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
