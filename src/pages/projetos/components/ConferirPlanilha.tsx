import { StatusBadge } from "@/components/StatusBadge";
import { Checkbox } from "@/components/ui/checkbox";
import { formatCurrency, formatDate } from "@/lib/format";
import type { ProjetoLido } from "../lib/importarProjetos";

interface Props {
  projetos: ProjetoLido[];
  marcados: Set<string>;
  onAlternar: (ids: string[], marcar: boolean) => void;
  veValor: boolean;
}

/** Os projetos lidos da planilha, um por linha, com o que ficou em dúvida logo abaixo do nome. */
export function ConferirPlanilha({ projetos, marcados, onAlternar, veValor }: Props) {
  const todos = projetos.length > 0 && projetos.every((p) => marcados.has(p.id));
  return (
    <div className="rounded-lg border border-border">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-border px-4 text-sm font-medium">
        <Checkbox
          checked={todos}
          onCheckedChange={(v) =>
            onAlternar(
              projetos.map((p) => p.id),
              v === true
            )
          }
        />
        Marcar todos
      </label>
      <ul className="max-h-[45vh] divide-y divide-border overflow-y-auto">
        {projetos.map((p) => {
          const detalhes = [
            p.cliente,
            p.previsao && `Prazo ${formatDate(p.previsao)}`,
            veValor && p.valor ? formatCurrency(p.valor) : null,
            p.disciplinas.length > 0 && p.disciplinas.join(", "),
          ].filter(Boolean);
          return (
            <li key={p.id}>
              <label className="flex cursor-pointer items-start gap-3 px-4 py-2.5 text-sm">
                <Checkbox
                  className="mt-0.5"
                  checked={marcados.has(p.id)}
                  onCheckedChange={(v) => onAlternar([p.id], v === true)}
                  aria-label={p.nome}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-medium text-ink">{p.nome}</span>
                    <StatusBadge domain="projeto" status={p.status} />
                  </span>
                  {detalhes.length > 0 && <span className="block text-ink-soft">{detalhes.join(" · ")}</span>}
                  {p.repetido && <span className="block text-xs text-warning-strong">Já existe um com este nome.</span>}
                  {p.avisos.map((a) => (
                    <span key={a} className="block text-xs text-warning-strong">
                      {a}
                    </span>
                  ))}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
