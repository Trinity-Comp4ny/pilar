import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { PilarPage } from "@/components/PilarPage";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { useCreateFluxo, useFluxosDisciplinas, useUpdateFluxo } from "@/hooks/useFluxosDisciplinas";
import { usePermissions } from "@/hooks/usePermissions";
import { SincronizarProjetosDialog } from "@/pages/projetos/components/SincronizarProjetosDialog";
import { useProjetosData } from "@/pages/projetos/hooks/useProjetosData";
import type { FluxoDisciplinaTemplate, FluxoInsert } from "@/types/fluxoDisciplinas";
import { FluxoEditor } from "./FluxoEditor";

const LISTA = "/projetos/fluxos";

export default function FluxoEditorPage() {
  const { fluxoId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { data: fluxos = [], isLoading } = useFluxosDisciplinas();
  const { disciplinas, pessoas } = useProjetosData();
  const createFluxo = useCreateFluxo();
  const updateFluxo = useUpdateFluxo();
  // Depois de editar um fluxo que já existia, oferece atualizar os projetos que o seguem.
  const [sincronizar, setSincronizar] = useState<{
    id: string;
    nome: string;
    disciplinas: FluxoDisciplinaTemplate[];
  } | null>(null);

  const novo = fluxoId === "novo";
  const fluxo = fluxos.find((f) => f.id === fluxoId) ?? null;

  if (!can("projetos", "edit")) return <Navigate to={LISTA} replace />;
  if (!novo && !isLoading && !fluxo) return <Navigate to={LISTA} replace />;

  const salvar = async (payload: FluxoInsert) => {
    try {
      if (fluxo) {
        await updateFluxo.mutateAsync({ id: fluxo.id, ...payload });
        toast.success("Fluxo atualizado");
        setSincronizar({ id: fluxo.id, nome: payload.nome, disciplinas: payload.disciplinas });
        return;
      }
      await createFluxo.mutateAsync(payload);
      toast.success("Fluxo criado");
      navigate(LISTA);
    } catch {
      toast.error("Erro ao salvar fluxo");
    }
  };

  return (
    <PilarPage title={novo ? "Novo fluxo" : (fluxo?.nome ?? "Fluxo")} breadcrumbs={[{ label: "Fluxos", to: LISTA }]}>
      {!novo && !fluxo ? (
        <Esqueleto forma="formulario" label="Carregando fluxo" />
      ) : (
        <FluxoEditor
          key={fluxo?.id ?? "novo"}
          fluxo={fluxo}
          disciplinas={disciplinas}
          pessoas={pessoas}
          salvando={createFluxo.isPending || updateFluxo.isPending}
          onSalvar={(payload) => void salvar(payload)}
          onCancelar={() => navigate(LISTA)}
        />
      )}

      <SincronizarProjetosDialog
        fluxo={sincronizar}
        onOpenChange={(v) => {
          if (v) return;
          setSincronizar(null);
          navigate(LISTA);
        }}
      />
    </PilarPage>
  );
}
