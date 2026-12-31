import type { KanbanColumnActions } from "@/components/kanban/KanbanColumnMenu";
import { corDaEtapaLead } from "@/pages/leads/lib/etapas";
import type { useEtapasDoFunil } from "@/pages/leads/hooks/useEtapasDoFunil";
import type { LeadEtapa } from "@/pages/leads/hooks/useLeadEtapas";

/** Menu da coluna do funil, o mesmo no computador e no celular. */
export function acoesDaEtapa(
  etapa: LeadEtapa,
  idx: number,
  total: number,
  gestao: ReturnType<typeof useEtapasDoFunil>
): KanbanColumnActions {
  return {
    primeira: idx === 0,
    ultima: idx >= total - 1,
    onEditar: () =>
      gestao.setEditandoEtapa({ id: etapa.id, nome: etapa.nome, cor: corDaEtapaLead(etapa.cor, etapa.bucket) }),
    onMover: (dir) => gestao.reordenarEtapa(etapa.id, dir),
    onExcluir: () => gestao.pedirExcluirEtapa(etapa),
  };
}

/** Lead novo só nasce em coluna aberta: Ganho e Perdido pedem conversão ou motivo. */
export const aceitaLeadNovo = (etapa: Pick<LeadEtapa, "bucket">) =>
  etapa.bucket !== "Ganho" && etapa.bucket !== "Perdido";
