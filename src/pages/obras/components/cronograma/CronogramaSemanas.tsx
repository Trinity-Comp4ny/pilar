import { Check, Flag } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { cn } from "@/lib/utils";
import type { ObraFrenteRow } from "@/pages/obras/hooks/useObraFrentes";
import type { ObraTarefa } from "@/pages/obras/hooks/useObraTarefas";
import type { NoArvore } from "@/pages/obras/lib/obraArvore";
import { semanasDoCronograma, type ItemSemana } from "@/pages/obras/lib/semanasCronograma";

const diaMes = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O Gantt no celular: linha do tempo vertical, com o que termina em cada semana. Só leitura. */
export function CronogramaSemanas({
  fases,
  soltas,
  onIrParaLista,
}: {
  fases: NoArvore<ObraFrenteRow, ObraTarefa>[];
  soltas: ObraTarefa[];
  onIrParaLista: () => void;
}) {
  const { grupos, anteriores, semData } = semanasDoCronograma(fases, soltas);
  if (grupos.length === 0) {
    return (
      <EmptyState
        title={anteriores > 0 ? "Nada pela frente" : "Nenhum item tem data ainda"}
        description={
          anteriores > 0
            ? "Tudo o que tinha data já foi concluído."
            : "Ponha o prazo dos serviços e das tarefas na lista para ver as semanas aqui."
        }
        action={{ label: "Ir para a lista", onClick: onIrParaLista }}
      />
    );
  }
  const rodape = [
    anteriores > 0 && plural(anteriores, "concluído antes desta semana", "concluídos antes desta semana"),
    semData > 0 && `${semData} sem data`,
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      {grupos.map((g) => (
        <section key={g.chave} aria-label={g.titulo}>
          <h3
            className={cn(
              "mb-2 flex items-baseline gap-2 text-sm font-semibold",
              g.chave === "atrasado" ? "text-danger-strong" : "text-ink"
            )}
          >
            {g.titulo}
            <span className="text-xs font-normal tabular-nums text-muted-foreground">{g.itens.length}</span>
          </h3>
          <ol className="ml-2 border-l border-border">
            {g.itens.map((i) => (
              <Item key={i.chave} item={i} />
            ))}
          </ol>
        </section>
      ))}
      {rodape.length > 0 && <p className="text-xs text-muted-foreground">{rodape.join(" · ")}</p>}
    </div>
  );
}

function Item({ item }: { item: ItemSemana }) {
  return (
    <li className="relative flex items-start gap-3 py-2 pl-5">
      <span
        aria-hidden
        className={cn(
          "absolute -left-2 top-2.5 grid size-4 place-items-center rounded-full border bg-card",
          item.concluido ? "border-brand bg-brand" : item.atrasado ? "border-danger-strong" : "border-border"
        )}
      >
        {item.concluido ? <Check className="size-3 text-ink" /> : item.marco ? <Flag className="size-2.5" /> : null}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "text-sm text-ink",
            item.marco && "font-semibold",
            item.concluido && "text-muted-foreground line-through"
          )}
        >
          {item.titulo}
          {item.concluido && <span className="sr-only"> (concluído)</span>}
        </p>
        {item.local && <p className="truncate text-xs text-muted-foreground">{item.local}</p>}
      </div>
      <span
        className={cn("shrink-0 text-xs tabular-nums", item.atrasado ? "text-danger-strong" : "text-muted-foreground")}
      >
        {diaMes(item.data)}
      </span>
    </li>
  );
}
