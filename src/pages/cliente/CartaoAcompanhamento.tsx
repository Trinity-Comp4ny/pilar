import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { decolar } from "@/components/motion/cardVoador";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDate } from "@/lib/format";

interface Props {
  /** Id do projeto ou da obra: o nome voa daqui até o título da página que abre. */
  id: string;
  to: string;
  tipo: "projeto" | "obra";
  nome: string;
  status: string;
  avanco: number;
  previsao: string | null;
}

const ROTULO = {
  projeto: { avanco: "Etapas concluídas", previsao: "Conclusão prevista" },
  obra: { avanco: "Tarefas concluídas", previsao: "Entrega prevista" },
};

/** O projeto ou a obra em uma olhada: quanto andou e quando termina. O cartão inteiro é o link. */
export function CartaoAcompanhamento({ id, to, tipo, nome, status, avanco, previsao }: Props) {
  const rotulo = ROTULO[tipo];
  return (
    <Link
      to={to}
      state={{ nome }}
      onClick={() => decolar(id)}
      data-card
      className="block space-y-4 rounded-xl border border-border bg-card p-5 transition-colors hover:border-ink/20"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-ink" data-voa={id}>
            {nome}
          </h3>
          <StatusBadge domain={tipo} status={status} className="mt-1 text-xs" />
        </div>
        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </div>
      <span className="flex items-end justify-between gap-3">
        <span>
          <span className="block text-3xl font-semibold tabular-nums leading-none text-ink">{avanco}%</span>
          <span className="mt-1.5 block text-xs text-muted-foreground">{rotulo.avanco}</span>
        </span>
        <span className="text-right">
          <span className="block text-sm font-medium tabular-nums text-ink">
            {previsao ? formatDate(previsao) : "A definir"}
          </span>
          <span className="mt-1.5 block text-xs text-muted-foreground">{rotulo.previsao}</span>
        </span>
      </span>
      <span
        className="block h-2 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={avanco}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={rotulo.avanco}
      >
        <span className="block h-2 rounded-full bg-brand" style={{ width: `${avanco}%` }} />
      </span>
    </Link>
  );
}
