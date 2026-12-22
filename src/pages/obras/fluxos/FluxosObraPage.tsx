import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Copy, GitBranch, Pencil, Plus, Trash2 } from "lucide-react";
import { PilarPage } from "@/components/PilarPage";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { RowActions } from "@/components/data/RowActions";
import { AbasDeFluxo } from "@/components/fluxo/AbasDeFluxo";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { usePermissions } from "@/hooks/usePermissions";
import {
  useExcluirFluxoObra,
  useFluxosObra,
  useSalvarFluxoObra,
  type FluxoObra,
} from "@/pages/obras/hooks/useFluxosObra";
import { duracaoTotalDias, planoDoFluxo } from "@/pages/obras/lib/fluxoObra";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function contarServicos(f: FluxoObra) {
  return f.estrutura.reduce((a, fase) => a + fase.etapas.reduce((b, e) => b + e.servicos.length, 0), 0);
}

/** Modelos de cronograma de obra, com duração e prestador padrão. */
export default function FluxosObraPage() {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const podeEditar = can("obras", "edit");
  const { data: fluxos = [], isLoading, isError, refetch } = useFluxosObra();
  const salvar = useSalvarFluxoObra();
  const excluir = useExcluirFluxoObra();
  const [aExcluir, setAExcluir] = useState<FluxoObra | null>(null);
  const novo = () => navigate("/obras/fluxos/novo");

  const duplicar = async (f: FluxoObra) => {
    try {
      await salvar.mutateAsync({ nome: `${f.nome} (cópia)`, descricao: f.descricao, estrutura: f.estrutura });
      toast.success("Fluxo duplicado");
    } catch {
      toast.error("Não foi possível duplicar", { description: "Tente de novo." });
    }
  };

  const confirmarExclusao = async () => {
    if (!aExcluir) return;
    try {
      await excluir.mutateAsync(aExcluir.id);
      toast.success("Fluxo excluído");
      setAExcluir(null);
    } catch {
      toast.error("Não foi possível excluir", { description: "Tente de novo." });
    }
  };

  const corpo = () => {
    if (isLoading) return <Esqueleto forma="cards" linhas={3} label="Carregando fluxos" />;
    if (isError)
      return (
        <EmptyState
          icon={GitBranch}
          title="Não foi possível carregar os fluxos"
          description="Confira a conexão e tente de novo."
          action={{ label: "Tentar de novo", onClick: () => void refetch() }}
        />
      );
    if (fluxos.length === 0)
      return (
        <EmptyState
          icon={GitBranch}
          title="Nenhum fluxo de obra ainda"
          description='Monte um modelo de cronograma aqui ou, numa obra pronta, use "Salvar como fluxo" no cronograma.'
          action={podeEditar ? { label: "Novo fluxo", onClick: novo, variant: "brand" } : undefined}
        />
      );
    return (
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {fluxos.map((f) => {
          const abrir = () => navigate(`/obras/fluxos/${f.id}`);
          return (
            <li key={f.id} className="relative rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  {podeEditar ? (
                    <button
                      type="button"
                      className="block max-w-full truncate text-left text-sm font-semibold after:absolute after:inset-0"
                      onClick={abrir}
                    >
                      {f.nome}
                    </button>
                  ) : (
                    <p className="truncate text-sm font-semibold">{f.nome}</p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {plural(f.estrutura.length, "fase", "fases")} · {plural(contarServicos(f), "serviço", "serviços")}
                  </p>
                </div>
                {podeEditar && (
                  <div className="relative">
                    <RowActions
                      label={f.nome}
                      actions={[
                        { label: "Editar", icon: Pencil, onClick: abrir },
                        { label: "Duplicar", icon: Copy, onClick: () => void duplicar(f) },
                        { label: "Excluir", icon: Trash2, onClick: () => setAExcluir(f), destructive: true },
                      ]}
                    />
                  </div>
                )}
              </div>
              <p className="mt-3 line-clamp-2 min-h-8 text-xs text-muted-foreground">
                {f.estrutura.map((fase) => fase.nome).join(" → ")}
              </p>
              <dl className="mt-3 flex gap-1.5 border-t pt-3 text-xs">
                <dt className="text-muted-foreground">Previsto</dt>
                <dd className="font-semibold">
                  {plural(duracaoTotalDias(planoDoFluxo(f.estrutura, "2026-01-01")), "dia", "dias")}
                </dd>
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
      tabs={<AbasDeFluxo atual="obra" />}
      primaryAction={{ label: "Novo fluxo", onClick: novo, icon: Plus, feature: "obras" }}
    >
      {corpo()}
      <ConfirmDialog
        open={!!aExcluir}
        onOpenChange={(v) => !v && setAExcluir(null)}
        onConfirm={() => void confirmarExclusao()}
        title="Excluir fluxo?"
        itemName={aExcluir?.nome}
        description="As obras que já usaram esse fluxo não mudam."
        variant="destructive"
        confirmText="Excluir"
        loading={excluir.isPending}
      />
    </PilarPage>
  );
}
