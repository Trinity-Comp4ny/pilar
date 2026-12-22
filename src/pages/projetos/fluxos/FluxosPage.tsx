import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Copy, GitBranch, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { PilarPage } from "@/components/PilarPage";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { AbasDeFluxo } from "@/components/fluxo/AbasDeFluxo";
import { EmptyState } from "@/components/EmptyState";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCreateFluxo, useDeleteFluxo, useFluxosDisciplinas } from "@/hooks/useFluxosDisciplinas";
import { usePermissions } from "@/hooks/usePermissions";
import type { FluxoDisciplinas } from "@/types/fluxoDisciplinas";
import { colunas, prazoPrevisto } from "./colunas";
import { useProjetosPorFluxo } from "./useProjetosPorFluxo";

const plural = (n: number, palavra: string) => `${n} ${palavra}${n === 1 ? "" : "s"}`;

export default function FluxosPage() {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const podeEditar = can("projetos", "edit");
  const { data: fluxos = [], isLoading, isError, refetch } = useFluxosDisciplinas();
  const { data: usos } = useProjetosPorFluxo();
  const createFluxo = useCreateFluxo();
  const deleteFluxo = useDeleteFluxo();
  const [aExcluir, setAExcluir] = useState<FluxoDisciplinas | null>(null);

  const novo = () => navigate("/projetos/fluxos/novo");

  const duplicar = async (fluxo: FluxoDisciplinas) => {
    try {
      await createFluxo.mutateAsync({
        nome: `${fluxo.nome} (cópia)`,
        descricao: fluxo.descricao ?? undefined,
        disciplinas: fluxo.disciplinas,
      });
      toast.success("Fluxo duplicado");
    } catch {
      toast.error("Erro ao duplicar fluxo");
    }
  };

  const excluir = async () => {
    if (!aExcluir) return;
    try {
      await deleteFluxo.mutateAsync(aExcluir.id);
      toast.success("Fluxo excluído");
    } catch {
      toast.error("Erro ao excluir fluxo");
    }
    setAExcluir(null);
  };

  const corpo = () => {
    if (isLoading) return <Esqueleto forma="cards" linhas={3} label="Carregando fluxos" />;
    if (isError) {
      return (
        <EmptyState
          icon={GitBranch}
          title="Não foi possível carregar os fluxos"
          description="Confira a conexão e tente de novo."
          action={{ label: "Tentar de novo", onClick: () => void refetch() }}
        />
      );
    }
    if (fluxos.length === 0) {
      return (
        <EmptyState
          icon={GitBranch}
          title="Nenhum fluxo criado ainda"
          description="Defina uma vez a ordem das disciplinas e reutilize em cada novo projeto."
          action={podeEditar ? { label: "Novo fluxo", onClick: novo, variant: "brand" } : undefined}
        />
      );
    }
    return (
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {fluxos.map((fluxo) => {
          const etapas = colunas(fluxo.disciplinas);
          const prazo = prazoPrevisto(fluxo.disciplinas);
          const projetos = usos?.[fluxo.id];
          return (
            <li key={fluxo.id} className="relative rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <GitBranch className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  {podeEditar ? (
                    <button
                      type="button"
                      className="block max-w-full truncate text-left text-sm font-semibold after:absolute after:inset-0"
                      onClick={() => navigate(`/projetos/fluxos/${fluxo.id}`)}
                    >
                      {fluxo.nome}
                    </button>
                  ) : (
                    <p className="truncate text-sm font-semibold">{fluxo.nome}</p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {plural(fluxo.disciplinas.length, "disciplina")} · {plural(etapas.length, "etapa")}
                  </p>
                </div>
                {podeEditar && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="relative h-8 w-8 shrink-0">
                        <MoreHorizontal className="h-4 w-4" />
                        <span className="sr-only">Ações do fluxo {fluxo.nome}</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => navigate(`/projetos/fluxos/${fluxo.id}`)}>
                        <Pencil className="mr-2 h-4 w-4" /> Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => void duplicar(fluxo)}>
                        <Copy className="mr-2 h-4 w-4" /> Duplicar
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-danger-strong" onClick={() => setAExcluir(fluxo)}>
                        <Trash2 className="mr-2 h-4 w-4" /> Excluir
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
              <p className="mt-3 line-clamp-2 min-h-8 text-xs text-muted-foreground">
                {etapas
                  .map((ordem) =>
                    fluxo.disciplinas
                      .filter((d) => d.ordem === ordem)
                      .map((d) => d.nome)
                      .join(", ")
                  )
                  .join(" → ")}
              </p>
              <dl className="mt-3 flex items-center justify-between gap-2 border-t pt-3 text-xs">
                <div className="flex gap-1.5">
                  <dt className="text-muted-foreground">Previsto</dt>
                  <dd className="font-semibold">{prazo ? `${prazo} dias úteis` : "sem prazo"}</dd>
                </div>
                {projetos !== undefined || usos ? (
                  <div>
                    <dt className="sr-only">Uso</dt>
                    <dd className="text-muted-foreground">usado em {plural(projetos ?? 0, "projeto")}</dd>
                  </div>
                ) : null}
              </dl>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <PilarPage
      title="Fluxos"
      tabs={<AbasDeFluxo atual="projeto" />}
      primaryAction={{ label: "Novo fluxo", onClick: novo, icon: Plus, feature: "projetos", dataTour: "onb-fluxos" }}
    >
      {corpo()}

      <ConfirmDialog
        open={!!aExcluir}
        onOpenChange={(v) => !v && setAExcluir(null)}
        onConfirm={excluir}
        title="Excluir fluxo?"
        description="Esta ação não pode ser desfeita. Os projetos que já o usam continuam como estão."
        confirmText="Excluir"
      />
    </PilarPage>
  );
}
