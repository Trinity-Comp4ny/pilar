import { Fragment, type ReactNode } from "react";
import { ListChecks, User, Users } from "lucide-react";
import { duracaoEfetiva, responsaveisEfetivos } from "@/lib/fluxoCascata";
import { colunas } from "./colunas";
import type { FluxoDisciplinaForm } from "./FluxoEditor";

/** Ligação entre duas etapas: desce no celular, segue para o lado no computador. */
function Ligacao() {
  return (
    <div aria-hidden className="flex shrink-0 items-center justify-center md:w-8">
      <svg className="h-8 w-3 md:hidden" viewBox="0 0 12 32">
        <path d="M6 0V26" className="fluxo-traco fill-none stroke-brand" strokeWidth="2" />
        <path d="M2 24l4 6 4-6" className="fill-none stroke-brand" strokeWidth="2" />
      </svg>
      <svg className="hidden h-3 w-8 md:block" viewBox="0 0 32 12">
        <path d="M0 6H26" className="fluxo-traco fill-none stroke-brand" strokeWidth="2" />
        <path d="M24 2l6 4-6 4" className="fill-none stroke-brand" strokeWidth="2" />
      </svg>
    </div>
  );
}

function quemFaz(d: FluxoDisciplinaForm) {
  if (d.tipo_execucao === "terceirizada") return "Serviço terceirizado";
  return responsaveisEfetivos(d).nomes.join(", ");
}

interface Props {
  disciplinas: FluxoDisciplinaForm[];
  onAbrir: (key: string) => void;
  /** Controle de adicionar, no fim do desenho. */
  fim: ReactNode;
}

/** O fluxo desenhado: cada caixa mostra quem faz e quanto dura, e tocar nela abre a edição. */
export function DesenhoDoFluxo({ disciplinas, onAbrir, fim }: Props) {
  return (
    <div className="flex flex-col items-stretch md:min-h-full md:min-w-full md:flex-row md:items-center md:justify-center">
      {disciplinas.length === 0 && (
        <p className="pb-3 text-center text-sm text-muted-foreground md:pb-0 md:pr-4">
          Adicione a primeira disciplina para desenhar o fluxo
        </p>
      )}
      {colunas(disciplinas).map((ordem, i) => (
        <Fragment key={ordem}>
          {i > 0 && <Ligacao />}
          <section
            aria-label={`Etapa ${i + 1}`}
            className="animate-fade-up space-y-2 md:min-w-48 md:max-w-64 md:flex-1"
            style={{ animationDelay: `${i * 90}ms` }}
          >
            <p className="text-center text-xs font-semibold text-muted-foreground">Etapa {i + 1}</p>
            {disciplinas
              .filter((d) => d.ordem === ordem)
              .map((d) => {
                const dias = duracaoEfetiva(d);
                const nomes = quemFaz(d);
                const tarefas = d.checklist_padrao?.length ?? 0;
                return (
                  <button
                    key={d._key}
                    type="button"
                    onClick={() => onAbrir(d._key)}
                    className="block w-full rounded-xl border bg-card p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">{d.nome}</span>
                      <span className="shrink-0 rounded-tag bg-muted px-2 py-0.5 text-xs font-medium tabular-nums">
                        {dias ? `${dias} dias` : "sem prazo"}
                      </span>
                    </span>
                    <span className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                      {nomes ? <Users className="h-3.5 w-3.5 shrink-0" /> : <User className="h-3.5 w-3.5 shrink-0" />}
                      <span className="truncate">{nomes || "Sem responsável"}</span>
                      {tarefas > 0 && (
                        <span className="ml-auto flex shrink-0 items-center gap-1">
                          <ListChecks className="h-3.5 w-3.5" />
                          {tarefas}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
          </section>
        </Fragment>
      ))}
      {disciplinas.length > 0 && <Ligacao />}
      <div className="md:min-w-48 md:max-w-64 md:flex-1">{fim}</div>
    </div>
  );
}
